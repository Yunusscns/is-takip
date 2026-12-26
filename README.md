# İş Takip

Şantiyede başkalarına verilen işleri takip etmek için telefon uygulaması.

- Hangi iş kime verildi, hangi şantiyede
- Onay bekliyor mu, onaylandı mı, yapılıyor mu, bitti mi
- Parası geldi mi, ne kadarı kaldı
- Gününü geçiren işler listenin en üstünde çıkar
- Firmayı tek dokunuşla arama, WhatsApp'tan durum sorma
- İnternet olmadan da açılır

## Telefona kurma

Önce kur, **sonra** kayıt girmeye başla. iPhone'da Safari'de girilen kayıtlar, ana ekrana eklenen uygulamada görünmez.

**iPhone:** Adresi Safari'de aç, Paylaş düğmesine dokun, "Ana Ekrana Ekle"yi seç.

**Android:** Adresi Chrome'da aç, sağ üstteki üç noktaya dokun, "Ana ekrana ekle" ya da "Uygulamayı yükle"yi seç.

## Kayıtlar nerede duruyor?

Sadece kullanılan telefonda. GitHub'a ya da başka bir yere gönderilmez, bu adresi açan başka biri kayıtları göremez.
Bunun karşılığı şu: telefon kaybolursa ya da uygulama silinirse kayıtlar da gider. Bu yüzden Yedek sayfasından ara sıra yedek alıp başka birine gönder. Yedek dosyasını bu depoya koyma; içinde isimler, telefonlar ve tutarlar var.

## GitHub Pages ile yayınlama

Depoda **Settings > Pages** sayfasını aç. Source: "Deploy from a branch", Branch: `main`, klasör: `/ (root)`. Birkaç dakika sonra adres `https://KULLANICI-ADI.github.io/DEPO-ADI/` olur.

## Değişiklik yapma

Kurulum ya da derleme yok, düz HTML, CSS ve JavaScript. Bilgisayarda denemek için:

```bash
python3 -m http.server 8765
```

Bir dosyayı değiştirince `sw.js` içindeki `SURUM` değerini de artır (`is-takip-2` gibi). Yoksa telefonlar eski sürümü göstermeye devam eder. Yeni sürüm, uygulama kapatılıp yeniden açıldığında gelir.
