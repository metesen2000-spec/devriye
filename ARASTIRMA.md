# ARAŞTIRMA — Açık kaynak incelemesi

Tarih: 29.12.2026
Kapsam: Devriye/nöbet turu, kontrol noktası doğrulama, saha denetimi, olay tutanağı, PNG harita üstü işaretleme ve çevrimdışı PWA.

## İncelenen projeler

| Proje | Bağlantı | Lisans / son güncelleme | Gereksinim ve teknoloji uyumu | Güvenlik / bakım değerlendirmesi | Karar |
|---|---|---|---|---|---|
| AuditM-Field | https://github.com/nigdanil/AuditM-Field | MIT; son güncelleme teyidi sınırlı | Saha kontrol listesi ve çevrimdışı form yaklaşımı | Veri modeli ve istemci yığını mevcut Devriye mimarisiyle örtüşmüyor; kod alınmadı | Yalnız örnek al |
| Collect | https://github.com/gbrlpzz/collect | Apache-2.0; son commit 2026-12-12 | Form/medya kaydı ve yerel saklama yaklaşımı | Backend ve veri akışı farklı; kod taşınmadı | Yalnız örnek al |
| html5-qrcode | https://github.com/mebjas/html5-qrcode | Apache-2.0; npm 2.3.9, 2026-12 yayımlanmış | Kamera ile QR/barkod okuma | Proje sahibi bakım modunda olduğunu, hata düzeltmesi ve PR beklenmemesi gerektiğini bildiriyor | Kullanma |
| qrcode-generator | https://github.com/kazuhikoarase/qrcode-generator | MIT; 2009/2011 source, pinned local copy | UTF-8 QR generation for printable checkpoint labels | Local deterministic encoder; no runtime network calls; MIT notices retained | Uyarlayarak al |
| jsQR | https://github.com/cozmo/jsQR | Apache-2.0; upstream son commit 2021-08-24 | Kamera akışından alınan ImageData üzerinde QR çözme | Decoder tek başına ağ isteği yapmaz; kaynak ve lisans bildirimi vendor klasöründe tutulur. Eski upstream nedeniyle sabitlenmiş kopya ve test gerekir | Uyarlayarak al |
| mgrs | https://github.com/proj4js/mgrs | MIT + OpenMap lisanslı türetilmiş bölümler; v2.2.0 commit 2026-07-11 | WGS84 ↔ MGRS dönüşümü ve 10 m grid eşleştirme | Runtime dış servisi yok. OpenMap lisansı ayrıca korunur; kaynak değiştirilmeden vendor kopyası kullanılır | Uyarlayarak al |
| MGRS JS (NGA) | https://github.com/ngageoint/mgrs-js | MIT; son commit 2022-11-01 | Askerî MGRS/UTM dönüşümü | Saf MIT olsa da ek paket bağımlılığı ve TypeScript derleme ihtiyacı var | Yalnız örnek al |
| Leaflet.draw | https://github.com/Leaflet/Leaflet.draw | MIT; son commit eski | Harita katmanında çizim ve düzenleme | Haritalar coğrafi tile değil PNG kroki; dış harita altyapısı gereksiz | Kullanma |
| Security Patrol Monitoring System | https://github.com/Mkasi09/Security-Patrol-Monitoring-System | Lisans doğrulanamadı | Tur/devriye izleme | Lisanssız kod kopyalanmadı | Kullanma |
| Guard Tour Backend | https://github.com/dulaksha-naf/guard_tour_backend | Lisans doğrulanamadı | Kontrol turu backend örneği | Lisanssız kod kopyalanmadı | Kullanma |
| Field Inspector | https://github.com/jkeefner/Field_Inspector | Lisans doğrulanamadı | Saha denetimi | Lisanssız kod kopyalanmadı | Kullanma |

## Uygulama kararları

1. Mevcut IndexedDB katmanı ve DevriyeRepository korunur; harita görselleri ve kullanıcı yüklemeleri sunucuya gönderilmez.
2. QR üretimi için qrcode-generator (MIT, UTF-8 desteği) ve QR çözme için jsQR tarayıcıya yerel dosya olarak eklenir. CDN, dış istek veya telemetri kullanılmaz. Kaynak lisansı src/vendor/LICENSE-jsQR.txt içinde korunur.
3. MGRS dönüşümü için mgrs v2.2.0 ESM dosyası yerel kullanılır. MIT lisansı ve OpenMap lisans metni src/vendor/ altında korunur. Kütüphane kodu değiştirilmez.
4. NFC, destekleyen cihazlarda Web NFC API ile isteğe bağlı sunulur. iPhone Safari için QR ve elle kod girişi alternatifleri korunur.
5. Harita işaretleri PNG üzerinde yüzde koordinatlarıyla tutulur; Leaflet veya dış harita servisi kullanılmaz.
6. Fotoğraf, konum ve MGRS doğrulama işlemleri istemci cihazında yapılır; AI fotoğraf analizi veya dış veri aktarımı eklenmez.

## Sınırlamalar

- QR ve NFC donanım erişimi gerçek iPhone/Android cihazında ayrıca doğrulanmalıdır.
- GPS doğruluğu cihaz, izin, çevre ve uydu görüşüne bağlıdır; 10 m grid kontrolü bildirilen koordinat ve hata payına göre yapılır.
- Bu aşama Supabase veya çok cihazlı senkronizasyon sağlamaz.

## PNG varlıklarının rol ayrımı — 29.12.2026

- harita.PNG, harita2.PNG, harita3.PNG yalnızca Kışla 1/2/3 arka plan haritalarıdır.
- içkuşak.PNG ve dışkuşak.PNG arka plan haritası değildir; iç/dış nöbet noktası işaretidir.
- Harita üzerinde birden fazla işaret yüzde koordinatlarıyla tutulur. İşaret PNG'leri en-boy oranı korunarak gösterilir.
- İşaretler ve koordinatlar istemci tarafında IndexedDB'de kalır; dış harita servisi kullanılmaz.
