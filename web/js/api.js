const ayarEksik = !AYAR.supabaseUrl || !AYAR.supabaseAnahtar;
const db = ayarEksik ? null : supabase.createClient(AYAR.supabaseUrl, AYAR.supabaseAnahtar);

const HATALAR = {
    "23503": "Bu müşteri silinmiş.",
    "42501": "Bu hesabın yetkisi yok.",
    PGRST301: "Oturum süresi doldu. Çıkış yapıp tekrar girin."
};

// Supabase yanıtını açar; hata varsa kasiyerin anlayacağı bir mesajla fırlatır.
async function sonuc(istek, ozelHatalar = {}) {
    const { data, error } = await istek;
    if (!error) return data;
    console.error(error);
    if (error.code === "P0001") throw new Error(error.message);
    throw new Error(ozelHatalar[error.code] || HATALAR[error.code]
        || "İşlem yapılamadı. İnternet bağlantısını kontrol edip tekrar deneyin.");
}

const API = {
    async oturum() {
        const { data } = await db.auth.getSession();
        return data.session;
    },

    async giris(kullaniciAdi, sifre) {
        const ad = kullaniciAdi.toLowerCase();
        const { error } = await db.auth.signInWithPassword({
            email: ad.includes("@") ? ad : ad + AYAR.hesapUzantisi,
            password: sifre
        });
        if (!error) return;
        if (error.code === "invalid_credentials") throw new Error("Kullanıcı adı veya şifre hatalı.");
        if (error.status === 429) throw new Error("Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.");
        throw new Error("Giriş yapılamadı. İnternet bağlantısını kontrol edin.");
    },

    cikis() {
        return db.auth.signOut({ scope: "local" });
    },

    ara(sorgu) {
        return sonuc(db.rpc("musteri_ara", { sorgu }));
    },

    async kart(id) {
        const kart = await sonuc(db.from("musteriler")
            .select("id, ad, soyad, telefon, waffleler(id, kutu, tur, eklenme_tarihi), bedavalar(verilme_tarihi)")
            .eq("id", id)
            .maybeSingle());
        if (!kart) throw new Error("Müşteri bulunamadı.");
        return kart;
    },

    musteriEkle(ad, soyad, telefon) {
        return sonuc(
            db.from("musteriler").insert({ ad, soyad, telefon }).select("id, ad, soyad").single(),
            { "23505": "Bu telefon numarası zaten kayıtlı." });
    },

    musteriSil(id) {
        return sonuc(db.from("musteriler").delete().eq("id", id));
    },

    waffleEkle(musteriId, kutu, tur) {
        return sonuc(
            db.from("waffleler").insert({ musteri_id: musteriId, kutu, tur }),
            { "23505": "Bu kutu az önce dolduruldu." });
    },

    waffleSil(id) {
        return sonuc(db.from("waffleler").delete().eq("id", id));
    },

    bedavaVer(musteriId, tur) {
        return sonuc(db.rpc("bedava_ver", { p_musteri_id: musteriId, p_tur: tur }));
    }
};
