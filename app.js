'use strict';

/* ---------- Sabitler ---------- */
const ANAHTAR = 'is-takip-v1';
const ONCEKI = 'is-takip-onceki';
const DURUMLAR = {
  bekliyor: 'Onay bekliyor',
  onay: 'Onaylandı',
  devam: 'Yapılıyor',
  bitti: 'Bitti',
  iptal: 'İptal',
};
const FILTRELER = {
  hepsi: 'Hepsi',
  bekliyor: 'Onay bekliyor',
  acik: 'Onaylı, bitmedi',
  gecikti: 'Geciken',
  para: 'Para bekleyen',
  bitti: 'Bitti',
  iptal: 'İptal',
};

/* ---------- Küçük yardımcılar ---------- */
const $ = (s, k = document) => k.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const sade = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

function bugun() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function tarih(iso) {
  if (!iso) return '';
  const [y, a, g] = iso.split('-').map(Number);
  const secenek = { day: 'numeric', month: 'long' };
  if (y !== new Date().getFullYear()) secenek.year = 'numeric';
  return new Date(y, a - 1, g).toLocaleDateString('tr-TR', secenek);
}

/* Para, yuvarlama hatası olmasın diye kuruş olarak (tam sayı) saklanır. */
function paraYaz(kurus) {
  const kesir = kurus % 100 ? 2 : 0;
  return (kurus / 100).toLocaleString('tr-TR', { minimumFractionDigits: kesir, maximumFractionDigits: kesir }) + ' TL';
}
function paraKutu(kurus) {
  return kurus == null ? '' : paraYaz(kurus).replace(' TL', '');
}
/* "12.500", "12500", "12.500,50", "12500.5" -> kuruş. Boş: null. Anlaşılmayan: NaN. */
function paraOku(metin) {
  let s = String(metin ?? '').replace(/\s|₺|tl/gi, '');
  if (!s) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
  const k = Math.round(Number(s) * 100);
  return k <= 1e13 ? k : NaN;
}
/* "10", "%10", "7,5" -> sayı. Boş: null. Anlaşılmayan: NaN. */
function yuzdeOku(metin) {
  const s = String(metin ?? '').replace(/[\s%]/g, '').replace(',', '.');
  if (!s) return null;
  return /^\d{1,3}(\.\d{1,2})?$/.test(s) && Number(s) <= 100 ? Number(s) : NaN;
}
const yuzdeYaz = (y) => (y == null ? '' : y.toLocaleString('tr-TR', { maximumFractionDigits: 2 }));
const gunFarki = (iso) => Math.round((new Date(bugun()) - new Date(iso)) / 864e5);
function gunSonra(n) {
  const d = new Date(bugun());
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function telefonUluslararasi(tel) {
  let r = String(tel ?? '').replace(/\D/g, '');
  if (r.startsWith('00')) r = r.slice(2);
  else if (r.startsWith('0')) r = '90' + r.slice(1);
  else if (r.length === 10) r = '90' + r;
  return r.length >= 11 && r.length <= 15 ? r : '';
}

/* ---------- Veri ---------- */
const bosVeri = () => ({ surum: 1, isler: [], firmalar: [], sonYedek: null, ilkKayit: null });
let kayitBozuk = false;
let veri = yukle();

function yukle() {
  let ham = null;
  try {
    ham = localStorage.getItem(ANAHTAR);
    return ham ? temizle(JSON.parse(ham)) : bosVeri();
  } catch (e) {
    // Okunamayan kaydın üstüne yazmadan önce bir kopyasını sakla.
    kayitBozuk = true;
    try { if (ham) localStorage.setItem(ANAHTAR + '-bozuk-' + Date.now(), ham); } catch (_) { /* yer yok */ }
    return bosVeri();
  }
}
function kaydet() {
  if (!veri.ilkKayit && veri.isler.length) veri.ilkKayit = bugun();
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(veri));
    return true;
  } catch (e) {
    bildir('Kaydedilemedi! Telefonda yer kalmamış olabilir.');
    return false;
  }
}

/* Yedekten gelen dosyaya güvenme: sadece beklenen alanları, beklenen türde al. */
function temizle(v) {
  if (!v || typeof v !== 'object' || !Array.isArray(v.isler) || !Array.isArray(v.firmalar)) throw new Error('biçim');
  const yazi = (x, n = 300) => (typeof x === 'string' ? x.slice(0, n) : '');
  const gun = (x) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : '');
  const kurus = (x) => (Number.isSafeInteger(x) && x >= 0 ? x : null);
  const kimlik = (x) => (typeof x === 'string' && /^[a-z0-9]{1,40}$/.test(x) ? x : yeniId());
  const hareketler = (l) => (Array.isArray(l) ? l : [])
    .map((h) => ({ id: kimlik(h?.id), tutar: kurus(h?.tutar), tarih: gun(h?.tarih) || bugun(), not: yazi(h?.not) }))
    .filter((h) => h.tutar);
  const firmalar = v.firmalar.filter((f) => f && yazi(f.ad))
    .map((f) => ({ id: kimlik(f.id), ad: yazi(f.ad), tel: yazi(f.tel, 40) }));
  const var_ = new Set(firmalar.map((f) => f.id));
  // Eski sürümde bu alan yoktu; son durum değişikliği geçmişten bulunur.
  const durumGunu = (i) => gun(i.durumGunu)
    || gun((Array.isArray(i.gecmis) ? i.gecmis : []).filter((g) => yazi(g?.ne).startsWith('Durum: ')).at(-1)?.tarih)
    || gun(i.verildi) || bugun();
  const isler = v.isler.filter((i) => i && yazi(i.ad)).map((i) => ({
    id: kimlik(i.id), ad: yazi(i.ad), yer: yazi(i.yer),
    firma: var_.has(i.firma) ? i.firma : '', // işi yapan
    sahip: var_.has(i.sahip) ? i.sahip : '', // iş sahibi
    odeyen: i.odeyen === 'sahip' ? 'sahip' : 'firma', // payı hangisi verecek
    isTutari: kurus(i.isTutari),
    yuzde: typeof i.yuzde === 'number' && i.yuzde >= 0 && i.yuzde <= 100 ? i.yuzde : null,
    durumGunu: durumGunu(i), sozGunu: gun(i.sozGunu), ertele: gun(i.ertele),
    durum: Object.hasOwn(DURUMLAR, i.durum) ? i.durum : 'bekliyor',
    verildi: gun(i.verildi) || bugun(), termin: gun(i.termin),
    alacak: kurus(i.alacak), borc: kurus(i.borc),
    gelen: hareketler(i.gelen), giden: hareketler(i.giden),
    not: yazi(i.not, 5000),
    gecmis: (Array.isArray(i.gecmis) ? i.gecmis : []).map((g) => ({ tarih: gun(g?.tarih), ne: yazi(g?.ne) })).filter((g) => g.tarih && g.ne),
  }));
  return { surum: 1, isler, firmalar, sonYedek: gun(v.sonYedek) || null, ilkKayit: gun(v.ilkKayit) || null };
}

const isBul = (id) => veri.isler.find((i) => i.id === id);
const firmaBul = (id) => veri.firmalar.find((f) => f.id === id);
const topla = (l) => l.reduce((t, h) => t + h.tutar, 0);
const kalan = (i) => (i.alacak == null ? 0 : Math.max(0, i.alacak - topla(i.gelen)));
const borcKalan = (i) => (i.borc == null ? 0 : Math.max(0, i.borc - topla(i.giden)));
const onayli = (i) => ['onay', 'devam', 'bitti'].includes(i.durum);
const paraBekliyor = (i) => onayli(i) && kalan(i) > 0;
const gecikti = (i) => !!i.termin && i.termin < bugun() && !['bitti', 'iptal'].includes(i.durum);
const gecmiseYaz = (i, ne) => i.gecmis.push({ tarih: bugun(), ne });

const odeyenBul = (i) => firmaBul(i[i.odeyen]);

/* Bugün aranması gereken biri varsa nedeni ve kimi arayacağı. En acil neden seçilir. */
const SABIR = 3; // gün
function ilgi(i) {
  if (i.durum === 'iptal' || (i.ertele && i.ertele > bugun())) return null;
  const gunluk = (n, bugunse, gecince) => (n === 0 ? bugunse : gecince(n));
  if (paraBekliyor(i) && i.sozGunu && i.sozGunu <= bugun()) {
    const n = gunFarki(i.sozGunu);
    return { sira: 0, n, kisi: odeyenBul(i), ne: gunluk(n, `${paraYaz(kalan(i))} bugün gelecekti`, (x) => `${paraYaz(kalan(i))} ${x} gün önce gelecekti`), mesaj: 'işi için ödemeyi ne zaman yapabilirsiniz?' };
  }
  if (gecikti(i)) return { sira: 1, n: gunFarki(i.termin), kisi: firmaBul(i.firma), ne: `${gunFarki(i.termin)} gün önce bitecekti`, mesaj: 'işi ne durumda?' };
  const n = gunFarki(i.durumGunu);
  if (n < SABIR) return null;
  if (i.durum === 'bitti' && paraBekliyor(i) && !i.sozGunu) return { sira: 2, n, kisi: odeyenBul(i), ne: `Biteli ${n} gün oldu, ${paraYaz(kalan(i))} gelmedi`, mesaj: 'işi için ödemeyi ne zaman yapabilirsiniz?' };
  if (i.durum === 'bekliyor') return { sira: 3, n, kisi: firmaBul(i.sahip), ne: `${n} gündür onay bekliyor`, mesaj: 'işi için karar verdiniz mi?' };
  return null;
}
const ilgilenilecek = () => veri.isler.map((i) => ({ i, g: ilgi(i) })).filter((x) => x.g)
  .sort((a, b) => a.g.sira - b.g.sira || b.g.n - a.g.n);

const FILTRE_KURALI = {
  hepsi: (i) => i.durum !== 'iptal',
  bekliyor: (i) => i.durum === 'bekliyor',
  acik: (i) => i.durum === 'onay' || i.durum === 'devam',
  gecikti,
  para: paraBekliyor,
  bitti: (i) => i.durum === 'bitti',
  iptal: (i) => i.durum === 'iptal',
};

/* ---------- Ekran durumu ---------- */
let filtre = 'hepsi';
let arama = '';
let ilgiHepsi = false;

function bildir(metin) {
  const t = $('#toast');
  t.textContent = metin;
  t.classList.add('acik');
  clearTimeout(bildir.z);
  bildir.z = setTimeout(() => t.classList.remove('acik'), 3200);
}

function sor({ baslik, metin, evet, tehlikeli }) {
  return new Promise((coz) => {
    const d = $('#sor');
    d.innerHTML = `<h2>${esc(baslik)}</h2><p>${esc(metin)}</p>
      <div class="yan"><button class="dgm" value="hayir">Vazgeç</button>
      <button class="dgm ${tehlikeli ? 'sil dolu' : 'ana'}" value="evet">${esc(evet)}</button></div>`;
    // 'close' olayı bazı tarayıcılarda geç geliyor; yanıtı dokunulduğu anda ver.
    d.onclick = (e) => { const b = e.target.closest('button'); if (b) { d.close(); coz(b.value === 'evet'); } };
    d.oncancel = () => coz(false);
    d.showModal();
  });
}

/* ---------- Parçalar ---------- */
const GERI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const ustGeri = (baslik, hedef) => `<header class="ust geri-var"><a class="geri" href="${hedef}" aria-label="Geri">${GERI}</a><h1>${esc(baslik)}</h1></header>`;

function paraDurumu(i) {
  if (i.alacak == null) return topla(i.gelen) ? `<span class="para p-geldi">${paraYaz(topla(i.gelen))} geldi</span>` : '<span class="para p-yok">Pay yazılmadı</span>';
  if (kalan(i) === 0) return '<span class="para p-geldi">Parası geldi</span>';
  if (i.durum === 'iptal') return '';
  if (!onayli(i)) return `<span class="para">${paraYaz(i.alacak)}</span>`;
  return `<span class="para">${paraYaz(kalan(i))} bekliyor</span>`;
}
function isKarti(i) {
  const f = firmaBul(i.firma);
  const sh = firmaBul(i.sahip);
  return `<li><a class="kart" href="#/is/${i.id}">
    <div class="ad">${esc(i.ad)}</div>
    ${i.yer ? `<div class="alt">${esc(i.yer)}</div>` : ''}
    ${sh ? `<div class="alt">İş sahibi: <b>${esc(sh.ad)}</b></div>` : ''}
    ${f ? `<div class="alt">Yapan: <b>${esc(f.ad)}</b></div>` : ''}
    ${gecikti(i) ? `<div class="gecikti">${tarih(i.termin)} tarihinde bitecekti</div>` : ''}
    <div class="son"><span class="durum d-${i.durum}">${DURUMLAR[i.durum]}</span>${paraDurumu(i)}</div>
  </a></li>`;
}
const sirala = (l) => [...l].sort((a, b) => (gecikti(b) - gecikti(a)) || b.verildi.localeCompare(a.verildi) || b.id.localeCompare(a.id));

function yedekGerekli() {
  if (veri.isler.length < 3) return false;
  const son = veri.sonYedek || veri.ilkKayit;
  return !son || (new Date(bugun()) - new Date(son)) / 864e5 >= 14;
}

/* ---------- Ekranlar ---------- */
function ilgiListesi() {
  const l = ilgilenilecek();
  if (!l.length) return '';
  const gorunen = ilgiHepsi ? l : l.slice(0, 3);
  return `<section class="ilgi"><h2>Bugün ilgilen</h2><ul class="liste">${gorunen.map(({ i, g }) => {
    const wa = telefonUluslararasi(g.kisi?.tel);
    return `<li class="kutu"><a class="ilgi-is" href="#/is/${i.id}"><span class="ad">${esc(i.ad)}</span><span class="neden">${esc(g.ne)}</span>${g.kisi ? `<span class="alt">Aranacak: <b>${esc(g.kisi.ad)}</b></span>` : ''}</a>
      <div class="yan">${g.kisi?.tel ? `<a class="dgm" href="${telBag(g.kisi)}">Ara</a>` : ''}
      ${wa ? `<a class="dgm" target="_blank" rel="noopener" href="${waBag(g.kisi, `Merhaba, ${isAdi(i)} ${g.mesaj}`)}">WhatsApp</a>` : ''}
      <button class="dgm" data-is="ertele" data-id="${i.id}">3 gün sonra hatırlat</button></div></li>`;
  }).join('')}</ul>${l.length > 3 ? `<button class="dgm tam" style="margin-top:10px" data-is="ilgi-hepsi">${ilgiHepsi ? 'Daha az göster' : `Hepsini göster (${l.length})`}</button>` : ''}</section>`;
}

function ekranIsler() {
  const bekleyen = veri.isler.filter(paraBekliyor);
  const borc = veri.isler.filter(onayli).reduce((t, i) => t + borcKalan(i), 0);
  return `<header class="ust"><h1>İşler</h1>
    <div class="toplam"><span>Gelecek para</span><strong>${paraYaz(bekleyen.reduce((t, i) => t + kalan(i), 0))}</strong>
    ${bekleyen.length ? `<small>${bekleyen.length} işten bekleniyor</small>` : ''}
    ${borc ? `<small>Senin ödeyeceğin: ${paraYaz(borc)}</small>` : ''}</div></header>
  <main>
    ${kayitBozuk ? '<div class="uyari"><b>Eski kayıtlar okunamadı.</b> Bir kopyası telefonda saklandı. Yedeğin varsa Yedek sayfasından geri yükle.</div>' : ''}
    ${yedekGerekli() ? '<div class="uyari">Kayıtlar sadece bu telefonda duruyor. Telefon kaybolursa gitmesin diye yedek al.<br><a class="dgm" href="#/yedek">Yedek al</a></div>' : ''}
    ${ilgiListesi()}
    ${veri.isler.length ? `${ilgilenilecek().length ? '<h2>Bütün işler</h2>' : ''}<input class="ara" id="ara" type="search" placeholder="İş, kişi veya şantiye ara" aria-label="Ara" value="${esc(arama)}" autocomplete="off">
    <div class="filtreler" id="filtreler"></div><div id="sonuc"></div>` : `<div class="bos"><p><strong>Henüz iş yok</strong>İlk işi yaz: ne işi, iş sahibi kim, kim yapacak, senin payın ne kadar.</p><a class="dgm ana" href="#/yeni">İlk işi ekle</a></div>`}
  </main>`;
}
function islerSonuc() {
  if (!$('#sonuc')) return;
  const sayi = (k) => veri.isler.filter(FILTRE_KURALI[k]).length;
  if (filtre !== 'hepsi' && !sayi(filtre)) filtre = 'hepsi';
  $('#filtreler').innerHTML = Object.entries(FILTRELER).filter(([k]) => k === 'hepsi' || sayi(k))
    .map(([k, ad]) => `<button class="filtre" data-is="filtre" data-k="${k}" aria-pressed="${k === filtre}">${ad} <b>${sayi(k)}</b></button>`).join('');
  const ar = sade(arama);
  // Arama yapılırken filtre dışında kalan iş "yok" sanılmasın diye bütün işlerde aranır.
  const l = ar
    ? veri.isler.filter((i) => ar.split(' ').every((k) => sade([i.ad, i.yer, firmaBul(i.firma)?.ad, firmaBul(i.sahip)?.ad, i.not].join(' ')).includes(k)))
    : veri.isler.filter(FILTRE_KURALI[filtre]);
  $('#filtreler').hidden = !!ar;
  $('#filtreler').style.display = ar ? 'none' : '';
  $('#sonuc').style.marginTop = ar ? '16px' : '';
  $('#sonuc').innerHTML = l.length ? `<ul class="liste">${sirala(l).map((i) => isKarti(i)).join('')}</ul>`
    : `<div class="bos"><p>${ar ? 'Bu aramaya uyan iş yok.' : 'Burada iş yok.'}</p></div>`;
}

function hareketKutusu(i, tur) {
  const gelen = tur === 'gelen';
  const toplam = gelen ? i.alacak : i.borc;
  const liste = i[tur];
  const kal = gelen ? kalan(i) : borcKalan(i);
  const odenen = topla(liste);
  const fazla = toplam != null && odenen > toplam ? odenen - toplam : 0;
  return `<div class="kutu">
    ${toplam == null ? `<p class="kalan-ad">${gelen ? 'Payın ne kadar, yazılmadı.' : ''}</p>`
    : kal === 0 ? `<p class="kalan p-geldi">${gelen ? 'Parası geldi' : 'Ödendi'}</p>`
    : `<p class="kalan-ad">${gelen ? 'Gelecek para' : 'Ödenecek para'}</p><p class="kalan">${paraYaz(kal)}</p>`}
    ${toplam != null ? `<div class="satir"><span>Anlaşılan</span><span>${paraYaz(toplam)}</span></div>` : ''}
    ${odenen && toplam != null ? `<div class="satir"><span>${gelen ? 'Gelen' : 'Ödenen'}</span><span>${paraYaz(odenen)}</span></div>` : ''}
    ${gelen && odeyenBul(i) ? `<div class="satir"><span>Kim verecek</span><span>${esc(odeyenBul(i).ad)}</span></div>` : ''}
    ${gelen && i.isTutari != null ? `<div class="satir"><span>İşin tutarı</span><span>${paraYaz(i.isTutari)}${i.yuzde != null ? `, payın %${yuzdeYaz(i.yuzde)}` : ''}</span></div>` : ''}
    ${fazla ? `<div class="satir"><span>Fazla</span><span>${paraYaz(fazla)}</span></div>` : ''}
    ${liste.length ? `<ul class="hareket">${liste.map((h) => `<li><div><b>${paraYaz(h.tutar)}</b><small>${tarih(h.tarih)}${h.not ? ', ' + esc(h.not) : ''}</small></div>
      <button class="kucuk" data-is="hareket-sil" data-tur="${tur}" data-h="${h.id}" aria-label="${paraYaz(h.tutar)} kaydını sil">Sil</button></li>`).join('')}</ul>` : ''}
    ${gelen && kal ? `<div class="alan" style="margin:14px 0 0"><label for="soz">Ne zaman verecek?</label><input id="soz" type="date" value="${esc(i.sozGunu)}" data-soz><small>O gün gelince ana ekranda hatırlatır</small></div>` : ''}
    <div class="yan" style="margin-top:12px">
      ${kal ? `<button class="dgm ana" data-is="hepsi" data-tur="${tur}">${gelen ? 'Hepsi geldi' : 'Hepsini ödedim'}</button>` : ''}
      <a class="dgm" href="#/para/${i.id}/${tur}">${gelen ? (kal ? 'Bir kısmı geldi' : 'Gelen para ekle') : (kal ? 'Bir kısmını ödedim' : 'Ödeme ekle')}</a>
    </div></div>`;
}

const telBag = (f) => `tel:${esc(f.tel.replace(/[^\d+]/g, ''))}`;
const waBag = (f, m) => esc(`https://wa.me/${telefonUluslararasi(f.tel)}${m ? `?text=${encodeURIComponent(m)}` : ''}`);
const isAdi = (i) => `"${i.ad}"${i.yer ? ` (${i.yer})` : ''}`;

/* Mesajlara pay ve tutar bilerek yazılmaz: karşı taraf görmesin. */
function iletisim(f, i) {
  if (!f.tel) return `<a class="dgm tam" href="#/firma-duzenle/${f.id}">Telefon ekle</a>`;
  const wa = telefonUluslararasi(f.tel);
  const bag = (ad, m) => `<a class="dgm" target="_blank" rel="noopener" href="${waBag(f, m)}">${ad}</a>`;
  let mesajlar = '';
  if (wa && !i) mesajlar = bag('WhatsApp', '');
  else if (wa && f.id === i.firma) {
    const isMetni = ['Merhaba, iş bilgisi:', `İş: ${i.ad}`, i.yer && `Yer: ${i.yer}`, i.termin && `Bitmesi gereken tarih: ${tarih(i.termin)}`].filter(Boolean).join('\n');
    mesajlar = bag('Durumu sor', `Merhaba, ${isAdi(i)} işi ne durumda?`) + bag('İşi gönder', isMetni);
  } else if (wa) mesajlar = i.durum === 'bekliyor' ? bag('Onayı sor', `Merhaba, ${isAdi(i)} işi için karar verdiniz mi?`) : bag('WhatsApp', '');
  return `<div class="yan uc"><a class="dgm" href="${telBag(f)}">Ara</a>${mesajlar}</div>`;
}
const taraf = (rol, f, i) => `<div class="kutu"><span class="kalan-ad">${rol}</span>
  ${f ? `<a class="kisi" href="#/firma/${f.id}">${esc(f.ad)}</a>${iletisim(f, i)}` : `<p class="kisi">Yazılmadı</p><a class="dgm tam" href="#/duzenle/${i.id}">Ekle</a>`}</div>`;

function ekranIs(id) {
  const i = isBul(id);
  if (!i) return bulunamadi();
  const f = firmaBul(i.firma);
  const satir = (a, d) => (d ? `<div class="satir"><span>${a}</span><span>${d}</span></div>` : '');
  return `${ustGeri(i.ad, '#/')}<main>
    <div class="kutu">
      ${satir('Şantiye / yer', esc(i.yer))}
      ${satir('Başladığı gün', tarih(i.verildi))}
      ${satir('Bitecek', i.termin ? `<span class="${gecikti(i) ? 'gecikti' : ''}">${tarih(i.termin)}${gecikti(i) ? ', gecikti' : ''}</span>` : '')}
    </div>
    ${taraf('İş sahibi', firmaBul(i.sahip), i)}
    ${taraf('İşi yapan', f, i)}
    <h2>İş ne durumda?</h2>
    <div class="durumlar">${Object.entries(DURUMLAR).map(([k, ad]) => `<button class="d-${k}" data-is="durum" data-k="${k}" aria-pressed="${k === i.durum}">${ad}</button>`).join('')}</div>
    <h2>Benim payım</h2>${hareketKutusu(i, 'gelen')}
    ${i.borc != null || i.giden.length ? `<h2>Firmaya ödeyeceğim</h2>${hareketKutusu(i, 'giden')}` : ''}
    ${i.not ? `<h2>Not</h2><div class="kutu not">${esc(i.not)}</div>` : ''}
    ${i.gecmis.length ? `<h2>Neler oldu</h2><div class="kutu"><ul class="gecmis">${[...i.gecmis].reverse().map((g) => `<li><time datetime="${g.tarih}">${tarih(g.tarih)}</time><span>${esc(g.ne)}</span></li>`).join('')}</ul></div>` : ''}
    <div class="yan" style="margin-top:26px"><a class="dgm" href="#/duzenle/${i.id}">Bilgileri düzelt</a><button class="dgm sil" data-is="is-sil">İşi sil</button></div>
  </main>`;
}

const kisiAlani = (ad, etiket, f, ornek) => `${alan(ad, etiket, `<input id="${ad}" name="${ad}" maxlength="300" autocomplete="off" value="${esc(f?.ad)}" data-oneri="${ad}">`, `<div class="oneri" data-hedef="${ad}"></div><small>${ornek}</small>`)}
    <div id="${ad}-telalan">${alan(`${ad}Tel`, 'Telefonu', `<input id="${ad}Tel" name="${ad}Tel" type="tel" maxlength="40" autocomplete="off" value="${esc(f?.tel)}">`)}</div>`;
const alan = (ad, etiket, girdi, ek = '') => `<div class="alan"><label for="${ad}">${etiket}</label>${girdi}${ek}</div>`;

function ekranForm(id, firmaId) {
  const i = id ? isBul(id) : null;
  if (id && !i) return bulunamadi();
  // Kişi sayfasından gelindiyse o kişiyi, daha önce hangi taraftaysa oraya yaz.
  const sahipti = !i && !veri.isler.some((x) => x.firma === firmaId) && veri.isler.some((x) => x.sahip === firmaId);
  const f = firmaBul(i ? i.firma : sahipti ? '' : firmaId);
  const sh = firmaBul(i ? i.sahip : sahipti ? firmaId : '');
  const odeyen = i ? i.odeyen : veri.isler.at(-1)?.odeyen || 'firma';
  const secenek = (k, ad) => `<label><input type="radio" name="odeyen" value="${k}" ${k === odeyen ? 'checked' : ''}><span>${ad}</span></label>`;
  return `${ustGeri(i ? 'Bilgileri düzelt' : 'Yeni iş', i ? `#/is/${i.id}` : f || sh ? `#/firma/${(f || sh).id}` : '#/')}<main>
  <form id="form" data-form="is" data-id="${i ? i.id : ''}" novalidate>
    ${alan('ad', 'Ne işi?', `<input id="ad" name="ad" maxlength="300" autocomplete="off" value="${esc(i?.ad)}">`, '<small>Örnek: B blok alçıpan</small>')}
    ${alan('yer', 'İş nerede?', `<input id="yer" name="yer" maxlength="300" autocomplete="off" value="${esc(i?.yer)}" data-oneri="yer">`, '<div class="oneri" data-hedef="yer"></div><small>Şantiye, ev, dükkan</small>')}
    ${kisiAlani('sahip', 'İş sahibi kim?', sh, 'İşi yaptıracak kişi ya da firma')}
    ${kisiAlani('firma', 'İşi kim yapacak?', f, 'Usta ya da firma')}
    ${alan('alacak', 'Benim payım (TL)', `<input id="alacak" name="alacak" inputmode="decimal" autocomplete="off" value="${paraKutu(i?.alacak)}" data-para>`, '<small>Belli değilse boş bırak</small>')}
    <details class="ek" ${i && (i.isTutari != null || i.yuzde != null) ? 'open' : ''}><summary>Payı yüzdeyle hesapla</summary>
      ${alan('isTutari', 'İşin toplam tutarı (TL)', `<input id="isTutari" name="isTutari" inputmode="decimal" autocomplete="off" value="${paraKutu(i?.isTutari)}" data-para data-hesap>`)}
      ${alan('yuzde', 'Yüzde kaçı senin?', `<input id="yuzde" name="yuzde" inputmode="decimal" autocomplete="off" value="${yuzdeYaz(i?.yuzde)}" data-hesap>`, '<small>Örnek: 10</small>')}
    </details>
    <fieldset class="alan secim"><legend class="etiket">Payını kim verecek?</legend><div>${secenek('firma', 'İşi yapan')}${secenek('sahip', 'İş sahibi')}</div></fieldset>
    ${alan('termin', 'Ne zaman bitecek?', `<input id="termin" name="termin" type="date" value="${esc(i?.termin)}">`, '<small>Belli değilse boş bırak</small>')}
    <details class="ek" ${i && (i.borc != null || i.not) ? 'open' : ''}><summary>Not ve başlangıç günü</summary>
      ${alan('not', 'Not', `<textarea id="not" name="not" maxlength="5000">${esc(i?.not)}</textarea>`)}
      ${i?.borc != null ? alan('borc', 'Firmaya ödeyeceğim para (TL)', `<input id="borc" name="borc" inputmode="decimal" autocomplete="off" value="${paraKutu(i.borc)}" data-para>`) : ''}
      ${alan('verildi', 'Başladığı gün', `<input id="verildi" name="verildi" type="date" value="${esc(i?.verildi || bugun())}">`)}
    </details>
    <button class="dgm ana tam">${i ? 'Kaydet' : 'İşi kaydet'}</button>
  </form></main>`;
}

function ekranPara(id, tur) {
  const i = isBul(id);
  if (!i || !['gelen', 'giden'].includes(tur)) return bulunamadi();
  return `${ustGeri(tur === 'gelen' ? 'Gelen para' : 'Firmaya ödeme', `#/is/${i.id}`)}<main>
  <form id="form" data-form="para" data-id="${i.id}" data-tur="${tur}" novalidate>
    <p style="margin-bottom:18px">${esc(i.ad)}</p>
    ${alan('tutar', 'Ne kadar? (TL)', '<input id="tutar" name="tutar" inputmode="decimal" autocomplete="off" data-para>')}
    ${alan('tarih', 'Hangi gün?', `<input id="tarih" name="tarih" type="date" value="${bugun()}">`)}
    ${alan('not', 'Not', '<input id="not" name="not" maxlength="300" autocomplete="off">', '<small>Örnek: elden, havale, çek</small>')}
    <button class="dgm ana tam">Kaydet</button>
  </form></main>`;
}

const kisiIsleri = (f) => veri.isler.filter((i) => i.firma === f.id || i.sahip === f.id);
const kisiBorcu = (f) => veri.isler.filter((i) => paraBekliyor(i) && i[i.odeyen] === f.id).reduce((t, i) => t + kalan(i), 0);

function ekranFirmalar() {
  const l = [...veri.firmalar].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  return `<header class="ust"><h1>Kişiler ve firmalar</h1></header><main>
    ${l.length ? `<ul class="liste">${l.map((f) => {
      const verdi = veri.isler.filter((i) => i.sahip === f.id).length;
      const yapti = veri.isler.filter((i) => i.firma === f.id).length;
      const para = kisiBorcu(f);
      const ozet = [verdi && `İş sahibi, ${verdi} iş`, yapti && `İşi yapan, ${yapti} iş`].filter(Boolean).join('<br>') || 'Henüz işi yok';
      return `<li><a class="kart" href="#/firma/${f.id}"><div class="ad">${esc(f.ad)}</div>
        <div class="alt">${ozet}</div>
        ${para ? `<div class="son"><span class="para">Sana ${paraYaz(para)} verecek</span></div>` : ''}</a></li>`;
    }).join('')}</ul>` : '<div class="bos"><p><strong>Henüz kimse yok</strong>Yeni iş eklerken yazdığın iş sahipleri ve ustalar burada kendiliğinden çıkar.</p></div>'}
  </main>`;
}

function ekranFirma(id) {
  const f = firmaBul(id);
  if (!f) return bulunamadi();
  const borc = veri.isler.filter((i) => i.firma === id && onayli(i)).reduce((t, i) => t + borcKalan(i), 0);
  const bolum = (baslik, l) => (l.length ? `<h2>${baslik}</h2><ul class="liste">${sirala(l).map((i) => isKarti(i)).join('')}</ul>` : '');
  return `${ustGeri(f.ad, '#/firmalar')}<main>
    ${iletisim(f)}
    <div class="kutu" style="margin-top:12px"><div class="satir"><span>Sana verecek</span><span>${paraYaz(kisiBorcu(f))}</span></div>
    ${borc ? `<div class="satir"><span>Senin ödeyeceğin</span><span>${paraYaz(borc)}</span></div>` : ''}</div>
    ${bolum('Sahibi olduğu işler', veri.isler.filter((i) => i.sahip === id))}
    ${bolum('Yaptığı işler', veri.isler.filter((i) => i.firma === id))}
    <div class="yan" style="margin-top:20px"><a class="dgm ana" href="#/yeni/${f.id}">Bu kişiyle yeni iş ekle</a><a class="dgm" href="#/firma-duzenle/${f.id}">Adı, telefonu düzelt</a>
    ${kisiIsleri(f).length ? '' : '<button class="dgm sil" data-is="firma-sil">Bu kişiyi sil</button>'}</div>
  </main>`;
}

function ekranFirmaForm(id) {
  const f = firmaBul(id);
  if (!f) return bulunamadi();
  return `${ustGeri('Kişi bilgisi', `#/firma/${f.id}`)}<main><form id="form" data-form="firma" data-id="${f.id}" novalidate>
    ${alan('ad', 'Adı', `<input id="ad" name="ad" maxlength="300" autocomplete="off" value="${esc(f.ad)}">`)}
    ${alan('tel', 'Telefonu', `<input id="tel" name="tel" type="tel" maxlength="40" autocomplete="off" value="${esc(f.tel)}">`)}
    <button class="dgm ana tam">Kaydet</button></form></main>`;
}

function ekranYedek() {
  return `<header class="ust"><h1>Yedek</h1></header><main>
    <div class="kutu"><p>Kayıtlar internete gitmez, sadece bu cihazda durur. Ara sıra yedek alıp WhatsApp'tan ailenden birine gönder.</p>
      <p style="margin:10px 0 14px"><b>Son yedek:</b> ${veri.sonYedek ? tarih(veri.sonYedek) : 'hiç alınmadı'}</p>
      <button class="dgm ana tam" data-is="yedek-al" ${veri.isler.length || veri.firmalar.length ? '' : 'disabled'}>Yedek al</button></div>
    <h2>Yedekten geri yükle</h2>
    <div class="kutu"><p style="margin-bottom:14px">Yeni telefona geçince yedek dosyasını buradan seç.</p>
      <button class="dgm tam" data-is="yedek-sec">Yedek dosyasını seç</button>
      <input type="file" id="dosya" accept=".json,application/json" hidden></div>
    ${localStorage.getItem(ONCEKI) ? `<div class="kutu"><p style="margin-bottom:14px">Yanlış yedeği mi yükledin? Yüklemeden önceki kayıtlar duruyor.</p><button class="dgm tam" data-is="geri-al">Önceki kayıtlara dön</button></div>` : ''}
    <h2>Excel listesi</h2>
    <div class="kutu"><p style="margin-bottom:14px">Bütün işleri Excel'de açılan bir liste olarak al.</p>
      <button class="dgm tam" data-is="excel" ${veri.isler.length ? '' : 'disabled'}>Listeyi al</button></div>
  </main>`;
}
const bulunamadi = () => `${ustGeri('Bulunamadı', '#/')}<main><div class="bos"><p>Bu kayıt silinmiş olabilir.</p><a class="dgm" href="#/">İşlere dön</a></div></main>`;

/* ---------- Yönlendirme ---------- */
function yol() { return (location.hash.replace(/^#\/?/, '') || '').split('/'); }
function ciz(basaDon = true) {
  const [s, a, b] = yol();
  const ekranlar = {
    '': ekranIsler, is: () => ekranIs(a), yeni: () => ekranForm(null, a), duzenle: () => ekranForm(a),
    para: () => ekranPara(a, b), firmalar: ekranFirmalar, firma: () => ekranFirma(a),
    'firma-duzenle': () => ekranFirmaForm(a), yedek: ekranYedek,
  };
  $('#app').innerHTML = (Object.hasOwn(ekranlar, s) ? ekranlar[s] : bulunamadi)();
  const form = !!$('#form');
  $('#nav').hidden = form;
  const sekme = s === 'firma' ? 'firmalar' : s === 'is' ? '' : s;
  $('#nav').innerHTML = `<div>${[['', 'İşler'], ['firmalar', 'Kişiler'], ['yeni', '+ Yeni iş'], ['yedek', 'Yedek']]
    .map(([k, ad]) => `<a href="#/${k}" ${k === 'yeni' ? 'class="yeni"' : ''} ${k === sekme ? 'aria-current="page"' : ''}>${ad}</a>`).join('')}</div>`;
  islerSonuc();
  if (form) { oneriler('sahip'); oneriler('firma'); oneriler('yer'); telAlani(); }
  if (basaDon) scrollTo(0, 0);
}
/* Telefonun geri tuşu, kaydedilmiş forma ya da silinmiş işe dönmesin. */
let oncekiAdres = '';
function git(hedef) {
  if (oncekiAdres === hedef) { oncekiAdres = ''; history.back(); return; }
  history.replaceState(null, '', hedef);
  ciz();
}

/* ---------- Form önerileri ---------- */
function oneriler(ad) {
  const kutu = $(`[data-hedef="${ad}"]`);
  if (!kutu) return;
  const yazilan = sade($('#' + ad).value);
  const adlar = [];
  for (const i of [...veri.isler].reverse()) {
    const d = ad === 'yer' ? i.yer : firmaBul(i[ad])?.ad;
    if (d && !adlar.some((x) => sade(x) === sade(d))) adlar.push(d);
  }
  // Yazmaya başlayınca, daha önce öbür tarafta geçmiş kişiler de önerilir.
  if (ad !== 'yer' && yazilan) veri.firmalar.forEach((f) => { if (!adlar.includes(f.ad)) adlar.push(f.ad); });
  const uygun = adlar.some((x) => sade(x) === yazilan) ? [] : adlar.filter((x) => sade(x).includes(yazilan)).slice(0, 5);
  kutu.innerHTML = uygun.map((x) => `<button type="button" data-is="oneri" data-alan="${ad}">${esc(x)}</button>`).join('');
}
const firmaAdla = (ad) => veri.firmalar.find((f) => sade(f.ad) === sade(ad));
/* Kayıtlı ve telefonu olan firma seçilince telefon sorma; adı boşken de sorma. */
function telAlani() {
  for (const k of ['sahip', 'firma']) {
    if (!$(`#${k}-telalan`)) continue;
    const ad = $('#' + k).value;
    $(`#${k}-telalan`).hidden = !sade(ad) || !!firmaAdla(ad)?.tel;
  }
}
function payHesapla() {
  const t = paraOku($('#isTutari').value);
  const y = yuzdeOku($('#yuzde').value);
  if (!t || !y) return;
  $('#alacak').value = paraKutu(Math.round(t * y / 100));
  hataSil($('#alacak'));
}

function hataGoster(ad, metin) {
  const g = $('#' + ad);
  g.closest('details')?.setAttribute('open', '');
  g.setAttribute('aria-invalid', 'true');
  let h = g.parentElement.querySelector('.hata');
  if (!h) { h = document.createElement('small'); h.className = 'hata'; h.id = ad + '-hata'; g.after(h); g.setAttribute('aria-describedby', h.id); }
  h.textContent = metin;
  g.focus();
  return false;
}
function hataSil(g) {
  g.removeAttribute('aria-invalid');
  g.removeAttribute('aria-describedby');
  g.parentElement.querySelector('.hata')?.remove();
}

/* ---------- Kaydetme ---------- */
const FORMLAR = {
  is(d, id) {
    const ad = d.ad.trim();
    const alacak = paraOku(d.alacak);
    const borc = paraOku(d.borc);
    const isTutari = paraOku(d.isTutari);
    const yuzde = yuzdeOku(d.yuzde);
    const PARA_HATA = 'Tutar anlaşılmadı. Örnek: 12.500';
    if (!ad) return hataGoster('ad', 'Ne işi olduğunu yaz.');
    if (Number.isNaN(alacak)) return hataGoster('alacak', PARA_HATA);
    if (Number.isNaN(isTutari)) return hataGoster('isTutari', PARA_HATA);
    if (Number.isNaN(yuzde)) return hataGoster('yuzde', 'Yüzde anlaşılmadı. Örnek: 10');
    if (Number.isNaN(borc)) return hataGoster('borc', PARA_HATA);
    if (sade(d.sahip) && sade(d.sahip) === sade(d.firma)) return hataGoster('firma', 'İş sahibi ile işi yapan aynı kişi olamaz.');
    const kisiKaydet = (adi, tel) => {
      if (!adi.trim()) return '';
      let f = firmaAdla(adi);
      if (!f) { f = { id: yeniId(), ad: adi.trim(), tel: '' }; veri.firmalar.push(f); }
      if (!f.tel) f.tel = tel.trim();
      return f.id;
    };
    const sahip = kisiKaydet(d.sahip, d.sahipTel);
    const firma = kisiKaydet(d.firma, d.firmaTel);
    const yeni = { ad, sahip, firma, yer: d.yer.trim(), alacak, isTutari, yuzde, odeyen: d.odeyen, borc, termin: d.termin, verildi: d.verildi || bugun(), not: d.not.trim() };
    let i = id && isBul(id);
    if (i) {
      if (i.alacak !== alacak) gecmiseYaz(i, alacak == null ? 'Pay silindi' : `Pay ${paraYaz(alacak)} yapıldı`);
      if (i.firma !== firma) gecmiseYaz(i, firma ? `İşi yapan: ${firmaBul(firma).ad}` : 'İşi yapan silindi');
      if (i.sahip !== sahip) gecmiseYaz(i, sahip ? `İş sahibi: ${firmaBul(sahip).ad}` : 'İş sahibi silindi');
      Object.assign(i, yeni);
    } else {
      i = { id: yeniId(), durum: 'bekliyor', durumGunu: yeni.verildi, sozGunu: '', ertele: '', gelen: [], giden: [], gecmis: [], ...yeni };
      gecmiseYaz(i, 'İş yazıldı');
      veri.isler.push(i);
      navigator.storage?.persist?.().catch(() => {});
    }
    const tamam = kaydet();
    git(`#/is/${i.id}`);
    if (tamam) bildir('Kaydedildi');
  },
  para(d, id, tur) {
    const tutar = paraOku(d.tutar);
    if (!tutar) return hataGoster('tutar', 'Tutarı yaz. Örnek: 12.500');
    hareketEkle(isBul(id), tur, tutar, d.tarih || bugun(), d.not.trim());
    const tamam = kaydet();
    git(`#/is/${id}`);
    if (tamam) bildir('Kaydedildi');
  },
  firma(d, id) {
    const ad = d.ad.trim();
    if (!ad) return hataGoster('ad', 'Adını yaz.');
    const ayni = firmaAdla(ad);
    if (ayni && ayni.id !== id) return hataGoster('ad', 'Bu isimde başka biri var.');
    Object.assign(firmaBul(id), { ad, tel: d.tel.trim() });
    const tamam = kaydet();
    git(`#/firma/${id}`);
    if (tamam) bildir('Kaydedildi');
  },
};
function hareketEkle(i, tur, tutar, gun, not = '') {
  i[tur].push({ id: yeniId(), tutar, tarih: gun, not });
  gecmiseYaz(i, tur === 'gelen' ? `${paraYaz(tutar)} geldi` : `Firmaya ${paraYaz(tutar)} ödendi`);
}

/* ---------- Dosyalar ---------- */
async function dosyaVer(ad, icerik, tur) {
  const dosya = new File([icerik], ad, { type: tur });
  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  if (dokunmatik && navigator.canShare?.({ files: [dosya] })) {
    try { await navigator.share({ files: [dosya], title: ad }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(dosya);
  a.download = ad;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
function excelMetni() {
  // Baştaki = + - @ Excel'de formül sayılır; öne tırnak koyup düz yazı yap.
  const h = (x) => `"${String(x ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const p = (k) => (k == null ? '' : (k / 100).toFixed(2).replace('.', ','));
  const bas = ['İş', 'Yer', 'İş sahibi', 'İş sahibi telefonu', 'İşi yapan', 'İşi yapanın telefonu', 'Durum', 'Başladığı gün', 'Bitecek', 'İşin tutarı', 'Payım', 'Gelen', 'Kalan', 'Payı kim verecek', 'Ne zaman verecek', 'Not'];
  const satirlar = sirala(veri.isler).map((i) => {
    const f = firmaBul(i.firma);
    const sh = firmaBul(i.sahip);
    return [h(i.ad), h(i.yer), h(sh?.ad), h(sh?.tel), h(f?.ad), h(f?.tel), h(DURUMLAR[i.durum]), i.verildi, i.termin, p(i.isTutari), p(i.alacak), p(topla(i.gelen)), p(i.durum === 'iptal' ? 0 : kalan(i)), h(odeyenBul(i)?.ad), i.sozGunu, h(i.not)].join(';');
  });
  return '\ufeff' + [bas.map(h).join(';'), ...satirlar].join('\r\n');
}
async function yedekOku(dosya) {
  let gelen;
  try { gelen = temizle(JSON.parse(await dosya.text())); }
  catch (e) { return bildir('Bu dosya İş Takip yedeği değil.'); }
  const evet = await sor({
    baslik: 'Yedek yüklensin mi?',
    metin: `Yedekte ${gelen.isler.length} iş var. Şu an kayıtlı ${veri.isler.length} işin yerine geçecek.`,
    evet: 'Yükle', tehlikeli: veri.isler.length > 0,
  });
  if (!evet) return;
  try { if (veri.isler.length) localStorage.setItem(ONCEKI, JSON.stringify(veri)); }
  catch (e) { return bildir('Telefonda yer yok, yedek yüklenmedi.'); }
  const eski = veri;
  veri = gelen;
  if (!kaydet()) { veri = eski; return; }
  kayitBozuk = false;
  location.hash = '#/';
  ciz();
  bildir('Yedek yüklendi');
}

/* ---------- Dokunma ve yazma olayları ---------- */
const ISLEMLER = {
  filtre(b) { filtre = b.dataset.k; islerSonuc(); },
  oneri(b) { const g = $('#' + b.dataset.alan); g.value = b.textContent; oneriler(b.dataset.alan); telAlani(); },
  durum(b) {
    const i = isBul(yol()[1]);
    if (i.durum === b.dataset.k) return;
    Object.assign(i, { durum: b.dataset.k, durumGunu: bugun(), ertele: '' });
    gecmiseYaz(i, `Durum: ${DURUMLAR[i.durum]}`);
    const tamam = kaydet(); ciz(false); if (tamam) bildir(`Durum: ${DURUMLAR[i.durum]}`);
  },
  ertele(b) {
    const i = isBul(b.dataset.id);
    i.ertele = gunSonra(SABIR);
    const tamam = kaydet(); ciz(false); if (tamam) bildir(`${tarih(i.ertele)} günü yine hatırlatacak`);
  },
  'ilgi-hepsi'() { ilgiHepsi = !ilgiHepsi; ciz(false); },
  async hepsi(b) {
    const i = isBul(yol()[1]);
    const tur = b.dataset.tur;
    const tutar = tur === 'gelen' ? kalan(i) : borcKalan(i);
    if (!await sor({ baslik: tur === 'gelen' ? 'Paranın hepsi geldi mi?' : 'Hepsini ödedin mi?', metin: `${paraYaz(tutar)}, bugünün tarihiyle yazılacak.`, evet: tur === 'gelen' ? 'Evet, geldi' : 'Evet, ödedim' })) return;
    hareketEkle(i, tur, tutar, bugun());
    const tamam = kaydet(); ciz(false); if (tamam) bildir('Kaydedildi');
  },
  async 'hareket-sil'(b) {
    const i = isBul(yol()[1]);
    const h = i[b.dataset.tur].find((x) => x.id === b.dataset.h);
    if (!await sor({ baslik: 'Bu para kaydı silinsin mi?', metin: `${paraYaz(h.tutar)}, ${tarih(h.tarih)}`, evet: 'Sil', tehlikeli: true })) return;
    i[b.dataset.tur] = i[b.dataset.tur].filter((x) => x !== h);
    gecmiseYaz(i, `${paraYaz(h.tutar)} kaydı silindi`);
    kaydet(); ciz(false);
  },
  async 'is-sil'() {
    const i = isBul(yol()[1]);
    if (!await sor({ baslik: 'İş silinsin mi?', metin: `"${i.ad}" ve para kayıtları silinecek. Bu geri alınamaz.`, evet: 'Sil', tehlikeli: true })) return;
    veri.isler = veri.isler.filter((x) => x !== i);
    const tamam = kaydet(); git('#/'); if (tamam) bildir('İş silindi');
  },
  async 'firma-sil'() {
    const f = firmaBul(yol()[1]);
    if (!await sor({ baslik: 'Bu kişi silinsin mi?', metin: f.ad, evet: 'Sil', tehlikeli: true })) return;
    veri.firmalar = veri.firmalar.filter((x) => x !== f);
    kaydet(); git('#/firmalar');
  },
  async 'yedek-al'() {
    const gun = bugun();
    if (!await dosyaVer(`is-takip-yedek-${gun}.json`, JSON.stringify({ ...veri, sonYedek: gun }, null, 1), 'application/json')) return;
    veri.sonYedek = gun;
    kaydet(); ciz(false); bildir('Yedek hazır');
  },
  'yedek-sec'() { $('#dosya').click(); },
  async 'geri-al'() {
    if (!await sor({ baslik: 'Önceki kayıtlara dönülsün mü?', metin: 'Şu anki kayıtlarla yer değiştirecek.', evet: 'Dön' })) return;
    const simdiki = JSON.stringify(veri);
    veri = temizle(JSON.parse(localStorage.getItem(ONCEKI)));
    if (kaydet()) localStorage.setItem(ONCEKI, simdiki);
    location.hash = '#/'; ciz(); bildir('Önceki kayıtlar geldi');
  },
  excel() { dosyaVer(`is-takip-liste-${bugun()}.csv`, excelMetni(), 'text/csv'); },
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-is]');
  if (b) ISLEMLER[b.dataset.is](b);
});
document.addEventListener('input', (e) => {
  const g = e.target;
  if (g.id === 'ara') { arama = g.value; islerSonuc(); }
  if (g.getAttribute('aria-invalid')) hataSil(g);
  if (g.id === 'alacak' && $('#yuzde')) $('#yuzde').value = ''; // elle yazılan pay geçerli
  if ('hesap' in g.dataset) payHesapla();
  if (g.dataset.oneri) { oneriler(g.dataset.oneri); telAlani(); }
});
document.addEventListener('change', (e) => {
  const g = e.target;
  if ('para' in g.dataset) { const k = paraOku(g.value); if (k != null && !Number.isNaN(k)) g.value = paraKutu(k); }
  if ('soz' in g.dataset) {
    const i = isBul(yol()[1]);
    Object.assign(i, { sozGunu: g.value, ertele: '' });
    if (kaydet()) bildir(g.value ? `${tarih(g.value)} günü hatırlatacak` : 'Ödeme günü silindi');
  }
  if (g.id === 'dosya' && g.files[0]) { yedekOku(g.files[0]); g.value = ''; }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  FORMLAR[f.dataset.form](Object.fromEntries(new FormData(f)), f.dataset.id, f.dataset.tur);
});
addEventListener('hashchange', (e) => { oncekiAdres = new URL(e.oldURL).hash || '#/'; ciz(); });
/* Uygulama iki sekmede açıksa eski veriyle üstüne yazılmasın. */
addEventListener('storage', (e) => { if (e.key === ANAHTAR) { veri = yukle(); if (!$('#form')) ciz(false); } });

ciz();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
