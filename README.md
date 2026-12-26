# İş Takip

İş sahibi ile işi yapanı buluşturup aradan payını alan kişiler için telefon uygulaması.

- Bugün kimin aranması gerektiği: onayı, bitişi ya da ödemesi geciken işler
- Her işin sahibi, yapanı ve yeri
- Onay bekliyor mu, onaylandı mı, yapılıyor mu, bitti mi
- Pay ne kadar (istenirse yüzdeyle hesaplar), kim verecek, ne zaman verecek, ne kadarı geldi
- İki tarafı da tek dokunuşla arama, WhatsApp'tan sorma (mesajlara pay ve tutar yazılmaz)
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
