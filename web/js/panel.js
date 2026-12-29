const MODELLER = {
    BARDAK: { ad: "Bardak waffle", foto: "img/bardak.webp" },
    KASE: { ad: "Kase waffle", foto: "img/kase.webp" },
    CUBUK: { ad: "Çubuk waffle", foto: "img/cubuk.webp" }
};

const $ = (id) => document.getElementById(id);
const tarihBicimi = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit"
});
const tarihYaz = (t) => tarihBicimi.format(new Date(t));

let aktifKart = null;

/* ---------- Yardımcılar ---------- */

function el(etiket, ozellikler = {}, ...cocuklar) {
    const dugum = Object.assign(document.createElement(etiket), ozellikler);
    dugum.append(...cocuklar);
    return dugum;
}

let bildirimSayaci;
function bildir(mesaj, hataMi = false) {
    const kutu = $("bildirim");
    kutu.textContent = mesaj;
    kutu.classList.toggle("hata", hataMi);
    kutu.hidden = false;
    clearTimeout(bildirimSayaci);
    bildirimSayaci = setTimeout(() => { kutu.hidden = true; }, hataMi ? 6000 : 3000);
}

// Aynı anda tek işlem: çift tıklama iki kayıt oluşturmaz.
let mesgul = false;
async function calistir(is) {
    if (mesgul) return;
    mesgul = true;
    $("bildirim").hidden = true;
    document.body.classList.add("mesgul");
    try {
        await is();
    } catch (err) {
        bildir(err.message, true);
    } finally {
        mesgul = false;
        document.body.classList.remove("mesgul");
    }
}

// Pencereyi açar, seçilen düğmenin değerini döndürür. Vazgeçilirse "" döner.
// Pencere dokunulan düğmenin olduğu yerden büyür ve oraya kapanır.
function pencereAc(pencere) {
    const kaynak = document.activeElement.getBoundingClientRect();
    pencere.returnValue = "";
    pencere.showModal();
    pencere.style.transformOrigin =
        `${kaynak.x + kaynak.width / 2 - (innerWidth - pencere.offsetWidth) / 2}px ` +
        `${kaynak.y + kaynak.height / 2 - (innerHeight - pencere.offsetHeight) / 2}px`;
    return new Promise((coz) => {
        pencere.addEventListener("close", () => coz(pencere.returnValue), { once: true });
    });
}

function modelSor(baslik) {
    $("modelBaslik").textContent = baslik;
    return pencereAc($("modelPencere"));
}

async function onayla(baslik, metin, dugme) {
    $("onayBaslik").textContent = baslik;
    $("onayMetin").textContent = metin;
    $("onayDugme").textContent = dugme;
    return await pencereAc($("onayPencere")) === "evet";
}

/* ---------- Menü ---------- */

function sekmeAc(ad) {
    for (const s of ["kampanya", "musteriler"]) {
        $(s).hidden = s !== ad;
        $(`menu-${s}`).setAttribute("aria-current", s === ad ? "page" : "false");
    }
    if (ad === "musteriler") $("listeArama").ara();
    else $("kartArama").focus();
}

/* ---------- Arama ---------- */

// Yazarken arar. Yavaş gelen eski yanıt, yeni aramanın sonucunu ezmez.
function aramaKur(girdi, goster) {
    let sayac;
    let sira = 0;
    girdi.ara = async () => {
        clearTimeout(sayac);
        const benim = ++sira;
        try {
            const sonuclar = await API.ara(girdi.value);
            if (benim === sira) goster(sonuclar);
        } catch (err) {
            if (benim === sira) bildir(err.message, true);
        }
    };
    girdi.temizle = () => {
        clearTimeout(sayac);
        sira++;
        girdi.value = "";
    };
    girdi.addEventListener("input", () => {
        clearTimeout(sayac);
        sayac = setTimeout(girdi.ara, 250);
    });
}

function musteriSatiri(m, ...dugmeler) {
    return el("li", { className: "musteri" },
        el("span", { className: "musteri-id", textContent: m.id }),
        el("div", { className: "musteri-bilgi" },
            el("strong", { textContent: `${m.ad} ${m.soyad}` }),
            el("span", { textContent: `0${m.telefon} · ${m.dolu} / 6 kutu` })),
        ...dugmeler);
}

function kartDugmesi(m) {
    const dugme = el("button", { type: "button", className: "btn", textContent: "Kartı aç" });
    dugme.addEventListener("click", () => calistir(() => kartAc(m.id)));
    return dugme;
}

function silDugmesi(m) {
    const dugme = el("button", { type: "button", className: "btn btn-sil", textContent: "Sil" });
    dugme.addEventListener("click", async () => {
        const evet = await onayla("Müşteri silinsin mi?",
            `${m.ad} ${m.soyad} (ID ${m.id}) kartıyla birlikte kalıcı olarak silinir.`, "Müşteriyi sil");
        if (!evet) return;
        calistir(async () => {
            await API.musteriSil(m.id);
            if (aktifKart?.id === m.id) kartKapat();
            bildir(`${m.ad} ${m.soyad} silindi.`);
            await $("listeArama").ara();
        });
    });
    return dugme;
}

function listeYaz(liste, sonuclar, bosMesaj, dugmeler) {
    liste.replaceChildren(...(sonuclar.length
        ? sonuclar.map((m) => musteriSatiri(m, ...dugmeler.map((d) => d(m))))
        : [el("li", { className: "bos", textContent: bosMesaj })]));
}

/* ---------- Kart ---------- */

async function kartAc(id) {
    const kart = await API.kart(id);
    sekmeAc("kampanya");
    $("kartArama").temizle();
    $("kartSonuc").replaceChildren();
    kartCiz(kart);
}

function kartKapat() {
    aktifKart = null;
    $("kart").hidden = true;
}

async function kartYenile() {
    kartCiz(await API.kart(aktifKart.id));
}

function kutuCiz(no, waffle, yeniDolan) {
    const numara = el("span", { className: "kutu-no", textContent: no });
    if (!waffle) {
        const bos = el("button", { type: "button", className: "kutu" },
            numara, el("span", { textContent: "Waffle ekle" }));
        bos.addEventListener("click", () => kutuDoldur(no));
        return el("li", {}, bos);
    }
    const model = MODELLER[waffle.tur];
    const sil = el("button", { type: "button", className: "btn btn-sil", textContent: "Sil" });
    sil.setAttribute("aria-label", `${no}. kutuyu sil`);
    sil.addEventListener("click", () => kutuSil(no, waffle));
    return el("li", { className: yeniDolan ? "yeni-dolan" : "" },
        el("img", { src: model.foto, alt: "" }),
        numara,
        el("div", { className: "kutu-bilgi" },
            el("strong", { textContent: model.ad }),
            el("time", { dateTime: waffle.eklenme_tarihi, textContent: tarihYaz(waffle.eklenme_tarihi) }),
            sil));
}

function kartCiz(kart) {
    const onceki = aktifKart?.id === kart.id ? aktifKart.waffleler.map((w) => w.id) : null;
    aktifKart = kart;
    const dolu = kart.waffleler.length;
    $("kartAd").textContent = `${kart.ad} ${kart.soyad}`;
    $("kartId").textContent = kart.id;
    $("kartGecmis").textContent = kart.bedavalar.length
        ? `Bugüne kadar ${kart.bedavalar.length} bedava waffle aldı.`
        : "";
    $("kutular").replaceChildren(...[1, 2, 3, 4, 5, 6].map((no) => {
        const waffle = kart.waffleler.find((w) => w.kutu === no);
        return kutuCiz(no, waffle, waffle && onceki && !onceki.includes(waffle.id));
    }));
    $("bedavaCubuk").replaceChildren(...[1, 2, 3, 4, 5, 6].map((n) =>
        el("span", { className: n <= dolu ? "dolu" : "" })));

    const hak = dolu === 6;
    $("bedava").classList.toggle("hak", hak);
    $("bedavaMetin").textContent = hak
        ? "6 kutu doldu, 7. waffle bedava!"
        : `Bedava waffle için ${6 - dolu} kutu kaldı.`;
    $("bedavaDugme").hidden = !hak;
    $("kart").hidden = false;
}

async function kutuDoldur(no) {
    const tur = await modelSor(`${no}. kutu için waffle seçin`);
    if (!tur) return;
    calistir(async () => {
        try {
            await API.waffleEkle(aktifKart.id, no, tur);
        } finally {
            await kartYenile();
        }
    });
}

async function kutuSil(no, waffle) {
    const evet = await onayla(`${no}. kutu silinsin mi?`,
        `${MODELLER[waffle.tur].ad}, ${tarihYaz(waffle.eklenme_tarihi)}`, "Kutuyu sil");
    if (!evet) return;
    calistir(async () => {
        await API.waffleSil(waffle.id);
        await kartYenile();
    });
}

/* ---------- Başlangıç ---------- */

function baslat() {
    for (const [tur, model] of Object.entries(MODELLER)) {
        $("modeller").append(el("button", { value: tur, className: "model" },
            el("img", { src: model.foto, alt: "" }),
            el("span", { textContent: model.ad })));
    }

    $("menu-kampanya").addEventListener("click", () => sekmeAc("kampanya"));
    $("menu-musteriler").addEventListener("click", () => sekmeAc("musteriler"));
    $("cikis").addEventListener("click", async () => {
        await API.cikis();
        location.replace("index.html");
    });

    aramaKur($("kartArama"), (sonuclar) => {
        if (!$("kartArama").value.trim()) return $("kartSonuc").replaceChildren();
        listeYaz($("kartSonuc"), sonuclar, "Eşleşen müşteri yok.", [kartDugmesi]);
    });
    aramaKur($("listeArama"), (sonuclar) =>
        listeYaz($("liste"), sonuclar,
            $("listeArama").value.trim() ? "Eşleşen müşteri yok." : "Henüz müşteri eklenmedi.",
            [kartDugmesi, silDugmesi]));

    // Enter: ID birebir tutuyorsa ya da tek sonuç varsa kartı doğrudan açar.
    $("aramaForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const sorgu = $("kartArama").value.trim();
        if (!sorgu) return;
        calistir(async () => {
            const sonuclar = await API.ara(sorgu);
            const secilen = sonuclar.find((m) => String(m.id) === sorgu)
                || (sonuclar.length === 1 ? sonuclar[0] : null);
            if (secilen) await kartAc(secilen.id);
            else listeYaz($("kartSonuc"), sonuclar, "Eşleşen müşteri yok.", [kartDugmesi]);
        });
    });

    $("bedavaDugme").addEventListener("click", async () => {
        const tur = await modelSor("Bedava verilecek waffle'ı seçin");
        if (!tur) return;
        calistir(async () => {
            try {
                await API.bedavaVer(aktifKart.id, tur);
                bildir(`Bedava ${MODELLER[tur].ad.toLocaleLowerCase("tr")} verildi, kart sıfırlandı.`);
            } finally {
                await kartYenile();
            }
        });
    });

    $("ekleForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const form = e.target;
        // 0532 123 45 67, +90 532... ve 532... yazımlarının hepsi kabul edilir.
        const telefon = form.telefon.value.replace(/\D/g, "").replace(/^(90|0)(?=5\d{9}$)/, "");
        if (!/^5\d{9}$/.test(telefon)) return bildir("Telefon 05xx xxx xx xx biçiminde olmalı.", true);
        calistir(async () => {
            const m = await API.musteriEkle(form.ad.value.trim(), form.soyad.value.trim(), telefon);
            form.reset();
            $("yeniId").textContent = m.id;
            $("yeniAd").textContent = `${m.ad} ${m.soyad}`;
            $("yeniKart").replaceChildren(kartDugmesi(m));
            $("yeni").hidden = false;
            $("listeArama").temizle();
            await $("listeArama").ara();
        });
    });

    // Vazgeç düğmesi ve pencerenin dışına tıklama kapatır.
    for (const pencere of document.querySelectorAll("dialog")) {
        pencere.addEventListener("click", (e) => {
            if (e.target === pencere) pencere.close("");
        });
    }

    db.auth.onAuthStateChange((olay) => {
        if (olay === "SIGNED_OUT") location.replace("index.html");
    });

    document.body.hidden = false;
    sekmeAc("kampanya");
}

if (ayarEksik) location.replace("index.html");
else API.oturum().then((oturum) => oturum ? baslat() : location.replace("index.html"));
