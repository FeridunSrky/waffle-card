# Waffle Kart

Kafe için "6 waffle alana 7. bedava" kampanya paneli.

- `web/`: kasiyer ekranı (düz HTML, CSS ve JavaScript). Netlify bu klasörü olduğu gibi yayınlar, derleme adımı yoktur.
- `supabase/migrations/`: veritabanı tabloları, erişim kuralları ve fonksiyonlar.
- `src/`, `pom.xml`, `Dockerfile`: eski Java sürümü. Yeni sürüm bunları kullanmaz.

## Kasiyer hesabı eklemek

1. Supabase panelinde **Authentication > Users > Add user > Create new user** açılır.
2. E-posta olarak `kullaniciadi@waffle.invalid` (örneğin `kasa@waffle.invalid`) ve güçlü bir şifre yazılır, **Auto Confirm User** işaretlenir. Kasiyer giriş ekranında yalnızca `kasa` yazar. Gerçek bir e-posta da kullanılabilir; o zaman girişte e-postanın tamamı yazılır.
3. **SQL Editor** içinde hesaba yetki verilir:

   ```sql
   insert into public.kasiyerler
   select id from auth.users where email = 'kasa@waffle.invalid';
   ```

Şifre koda veya bu depoya yazılmaz. `web/js/config.js` içindeki "publishable" anahtar gizli değildir; verileri erişim kuralları korur.

## Waffle fotoğraflarını değiştirmek

Fotoğraflar `web/img/` klasörüne konur ve `web/js/panel.js` dosyasının başındaki `MODELLER` listesinde dosya adları güncellenir.

Şimdiki fotoğraflar Pixabay'den: [bardak](https://pixabay.com/photos/sundae-strawberry-waffle-ice-cream-3998097/), [kase](https://pixabay.com/photos/waffles-strawberries-pastries-cakes-8046388/), [çubuk](https://pixabay.com/photos/ice-cold-food-tasty-sweet-bakery-7565996/).
