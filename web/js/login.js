const hata = document.getElementById("hata");
const form = document.getElementById("girisForm");

function hataGoster(mesaj) {
    hata.textContent = mesaj;
    hata.hidden = false;
}

if (ayarEksik) {
    hataGoster("Supabase ayarları henüz girilmedi (js/config.js).");
    form.querySelector("button").disabled = true;
} else {
    API.oturum().then((oturum) => {
        if (oturum) location.replace("panel.html");
    });
}

form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hata.hidden = true;
    const dugme = form.querySelector("button");
    dugme.disabled = true;
    try {
        await API.giris(form.kullaniciAdi.value.trim(), form.sifre.value);
        location.replace("panel.html");
    } catch (err) {
        hataGoster(err.message);
        dugme.disabled = false;
    }
});
