-- Waffle Kart: tablolar, erişim kuralları ve fonksiyonlar.
-- Supabase > SQL Editor içinde bir kez çalıştırılır.

-- Panele girebilen hesaplar. Supabase'de oluşturulan bir hesap buraya
-- eklenmedikçe hiçbir müşteri verisini göremez.
create table public.kasiyerler (
    user_id uuid primary key references auth.users (id) on delete cascade
);

-- Türkçe harf ve büyük/küçük harf farkını yok sayar: "Işıl" = "isil".
create function public.tr_sade(metin text)
returns text
language sql
immutable
set search_path = ''
as $$
    select lower(translate(metin,
        'İIıŞşĞğÜüÖöÇçÂâÎîÛû',
        'iiissgguuooccaaiiuu'));
$$;

create table public.musteriler (
    id bigint generated always as identity (start with 1000) primary key,
    ad text not null check (ad = btrim(ad) and char_length(ad) between 1 and 60),
    soyad text not null check (soyad = btrim(soyad) and char_length(soyad) between 1 and 60),
    telefon text not null unique check (telefon ~ '^5[0-9]{9}$'),
    kayit_tarihi timestamptz not null default now(),
    arama text generated always as (public.tr_sade(ad || ' ' || soyad)) stored
);

-- Her satır, karttaki dolu bir kutudur.
create table public.waffleler (
    id bigint generated always as identity primary key,
    musteri_id bigint not null references public.musteriler (id) on delete cascade,
    kutu smallint not null check (kutu between 1 and 6),
    tur text not null check (tur in ('BARDAK', 'KASE', 'CUBUK')),
    eklenme_tarihi timestamptz not null default now(),
    unique (musteri_id, kutu)
);

-- Verilen bedava waffle'lar. "kart" o anda dolu olan 6 kutunun kopyasıdır.
create table public.bedavalar (
    id bigint generated always as identity primary key,
    musteri_id bigint not null references public.musteriler (id) on delete cascade,
    tur text not null check (tur in ('BARDAK', 'KASE', 'CUBUK')),
    verilme_tarihi timestamptz not null default now(),
    kart jsonb not null
);
create index on public.bedavalar (musteri_id);

-- Erişim: ziyaretçi (anon) hiçbir şeye erişemez, giriş yapan hesap yalnızca
-- kasiyerler tablosundaysa erişir. Tarihleri ve ID'leri tarayıcı belirleyemez.
revoke all on public.kasiyerler, public.musteriler, public.waffleler, public.bedavalar
    from anon, authenticated;

grant select on public.kasiyerler, public.bedavalar to authenticated;
grant select, delete on public.musteriler, public.waffleler to authenticated;
grant insert (ad, soyad, telefon) on public.musteriler to authenticated;
grant insert (musteri_id, kutu, tur) on public.waffleler to authenticated;

alter table public.kasiyerler enable row level security;
alter table public.musteriler enable row level security;
alter table public.waffleler enable row level security;
alter table public.bedavalar enable row level security;

create policy "kendi kaydini gorur" on public.kasiyerler
    for select to authenticated
    using (user_id = (select auth.uid()));

create policy "kasiyer" on public.musteriler
    for all to authenticated
    using (exists (select 1 from public.kasiyerler where user_id = (select auth.uid())))
    with check (exists (select 1 from public.kasiyerler where user_id = (select auth.uid())));

create policy "kasiyer" on public.waffleler
    for all to authenticated
    using (exists (select 1 from public.kasiyerler where user_id = (select auth.uid())))
    with check (exists (select 1 from public.kasiyerler where user_id = (select auth.uid())));

create policy "kasiyer gorur" on public.bedavalar
    for select to authenticated
    using (exists (select 1 from public.kasiyerler where user_id = (select auth.uid())));

-- ID, isim veya telefonla arama. Boş arama son eklenen müşterileri getirir.
create function public.musteri_ara(sorgu text)
returns table (id bigint, ad text, soyad text, telefon text, kayit_tarihi timestamptz, dolu int)
language sql
stable
security invoker
set search_path = ''
as $$
    with s as (
        select btrim(coalesce(sorgu, '')) as ham,
               regexp_replace(coalesce(sorgu, ''), '[^0-9]', '', 'g') as rakam
    )
    select m.id, m.ad, m.soyad, m.telefon, m.kayit_tarihi,
           (select count(*)::int from public.waffleler w where w.musteri_id = m.id)
    from public.musteriler m, s
    where case
        when s.ham = '' then true
        when s.ham ~ '^[0-9 ()+-]+$' then
            s.rakam <> '' and (
                m.id::text = s.rakam
                or (char_length(s.rakam) >= 4
                    and position(regexp_replace(s.rakam, '^(90|0)', '') in m.telefon) > 0))
        else not exists (
            select 1
            from regexp_split_to_table(public.tr_sade(s.ham), '\s+') as kelime
            where position(kelime in m.arama) = 0)
    end
    order by (m.id::text = s.rakam) desc, m.id desc
    limit 50;
$$;

-- 6 kutu doluysa 7. waffle'ı kaydeder ve kartı sıfırlar. Hepsi tek işlemdir;
-- iki kasa aynı anda basarsa yalnızca biri geçer.
create function public.bedava_ver(p_musteri_id bigint, p_tur text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_kart jsonb;
begin
    if not exists (select 1 from public.kasiyerler where user_id = auth.uid()) then
        raise exception 'Yetkiniz yok' using errcode = '42501';
    end if;

    perform 1 from public.musteriler where id = p_musteri_id for update;

    select jsonb_agg(jsonb_build_object(
               'kutu', kutu, 'tur', tur, 'eklenme_tarihi', eklenme_tarihi) order by kutu)
    into v_kart
    from public.waffleler
    where musteri_id = p_musteri_id;

    if coalesce(jsonb_array_length(v_kart), 0) <> 6 then
        raise exception 'Bedava waffle için 6 kutu dolu olmalı' using errcode = 'P0001';
    end if;

    insert into public.bedavalar (musteri_id, tur, kart) values (p_musteri_id, p_tur, v_kart);
    delete from public.waffleler where musteri_id = p_musteri_id;
end;
$$;

revoke execute on function public.musteri_ara(text), public.bedava_ver(bigint, text), public.tr_sade(text)
    from public, anon;
grant execute on function public.musteri_ara(text), public.bedava_ver(bigint, text), public.tr_sade(text)
    to authenticated;
