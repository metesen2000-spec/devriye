# DENETİM — Devriye Saha Yönetim Sistemi

Denetim tarihi: 29.12.2026
Denetlenen revizyon: phase-1-foundation @ ce773221d8408164debaf44c2d5535566d05f27f
Esas: Bu sohbette verilen 0–8 maddeleri ve kabul testi. Tamam yalnızca çalıştırılmış testle kanıtlanan gereksinimlerde kullanılır.

## Denetim tablosu

| Gereksinim | Durum | Kanıt | Eksik |
|---|---|---|---|
| Depo mevcut dosya yapısı ve kaynak kod üzerinden incelensin. | Tamam | GitHub tree; index.html:1-22, src/app.js:1-45, src/db.js:1-84; CI statik kontrol | Yok |
| Mevcut işlevler silinmeden korunsun. | Kısmi | legacy.html:1-166; src/app.js:19 bağlantısı | Eski modül ayrı localStorage kullanıyor; yeni veri modeliyle entegre değil ve gerçek tarayıcı regresyon testi yok |
| Dosya yapısı ve veri modeli açıklansın. | Kısmi | src/db.js:1-84; README.md:1-36 | İlişkiler, iş kuralları ve veri erişim sözleşmesi eksik |
| Her aşama ayrı branch ve PR olarak teslim edilsin. | Kısmi | phase-1-foundation; PR #3 | Sonraki aşama PR'ları henüz yok |
| İşlevsiz düğme veya sahte başarı mesajı bırakılmasın. | Kısmi | src/app.js:22-45; tests/smoke.mjs:1-24 | Devriye ekranı tanımsız pointList() çağırıyor; Devriye/Geçmiş sekmeleri işlevsiz |
| Yalnız istenen kapsam uygulansın. | Kısmi | src/app.js:1-45; src/db.js:1-84 | Tam düğme ve ekran denetimi henüz tamamlanmadı |
| Özgün ad ve logo kullanılsın; geçici ad Devriye. | Kısmi | index.html:1-22; manifest.webmanifest:1-13 | Basit D işareti var; nihai logo/kimlik tamamlanmadı |
| Yönetici bina, form, rota ve görev tanımlayabilsin. | Kısmi | src/db.js:3 | Yalnız store isimleri var; tanım ekranı ve CRUD yok |
| Yönetici personeli göreve atayabilsin. | Yok | src/app.js:29-45 | Atama işlevi yok |
| Personel görevi tanımlı zaman penceresinde yapabilsin. | Yok | src/app.js:22-28 | Gerçek görev/termin motoru yok |
| Personel kontrol noktasını okutabilsin. | Yok | src/app.js:25 | NFC, QR ve elle kod okuma yok |
| Personel form doldurabilsin. | Yok | src/db.js:3 | Form motoru ve ekranı yok |
| Personel fotoğraf ekleyebilsin. | Yok | src/app.js:1-45 | Kamera/dosya seçimi yok |
| Tetikleyici cevap uygunsuzluk açsın. | Yok | src/db.js:3 | Kural motoru ve sorun oluşturma yok |
| Sorumlu sorunu çözüp kanıt yükleyebilsin. | Yok | src/db.js:3 | Sorumlu, çözüm ve kanıt iş akışı yok |
| Yönetici doğrulayabilsin veya reddedebilsin. | Yok | src/db.js:3 | Durum geçişleri ve gerekçe kaydı yok |
| Sonuçlar analitiğe yansısın. | Yok | src/db.js:3 | Metrik ve analitik yok |
| Yalnız Yönetici ve Saha Personeli rolleri olsun. | Kısmi | src/db.js:77-78; src/app.js:19-20 | Demo seçeneği var; güvenilir kimlik doğrulama yok |
| Her rol yalnız kendi ekranlarını görsün. | Kısmi | src/app.js:14-20,22-38 | Rol istemci belleğinde; güvenlik sınırı yok |
| Her rol yalnız yetkili verileri görsün. | Yok | src/db.js:27-58 | Yetki/kurum/alan filtrelemesi yok |
| Personel alt menüsü Bugün, Form Doldur, Devriye, Sorunlar, Hesabım olsun. | Kısmi | src/app.js:17,22-28 | Form Doldur menüsü eksik |
| Bugün ekranında tarih olsun. | Kısmi | src/app.js:28 | Kodda tarih var; tarayıcı ekran testi yok |
| Bugün ekranında kurum ve yetkili binalar olsun. | Kısmi | src/app.js:28 | Kışla 1 sabit yazılmış; yetki verisi yok |
| Bugün ekranında görev kartları olsun. | Kısmi | src/app.js:22-28 | Kartlar statik örnek; görev deposuna bağlı değil |
| Sıradaki görev vurgulansın. | Kısmi | src/app.js:22-28 | Sabit etiket; sıralama motoru yok |
| Görev kartında saat aralığı ve kalan süre olsun. | Kısmi | src/app.js:22-28 | Saat sabit; kalan süre hesaplanmıyor |
| Görev notu ve Hızlı etiketi olsun. | Kısmi | src/app.js:22-28 | Not yok; Hızlı etiketi statik örnek |
| Devriyeye Başla gerçek devriye kaydı oluştursun. | Yok | src/app.js:27 | Düğme yalnız sekme değiştiriyor |
| Devriye/Geçmiş sekmeleri çalışsın. | Kısmi | src/app.js:25 | Sekme düğmelerine olay işleyicisi bağlanmamış |
| Rota noktaları sıralı listelensin. | Test edilemedi | src/app.js:25 | pointList() tanımsız; ekran çalışma zamanı hatası verir |
| Noktalar tamamlandı/saati, sıradaki ve bekliyor durumlarını göstersin. | Yok | src/db.js:69-71 | Durum ve olay modeli yok |
| İlerleme 1/3 biçiminde gösterilsin. | Yok | src/app.js:25 | İlerleme hesabı yok |
| NFC ile nokta doğrulaması olsun. | Yok | src/app.js:1-45 | NDEFReader/kart okuma yok |
| Elle kodla ve QR ile doğrulama olsun. | Yok | src/app.js:34-40; src/db.js:69-71 | QR token örneği mevcut ama okutma ve kod giriş işlevi yok |
| GPS durumu ve hata payı gösterilsin. | Yok | src/app.js:1-45 | Geolocation çağrısı yok |
| Noktaya bağlı form okutma sonrası açılsın. | Yok | src/db.js:3 | Nokta-form ilişkisi ve tetikleyici yok |
| Günün okumaları listelensin. | Yok | src/db.js:3 | Okutma kaydı yok |
| Olay tutanağı saat, konum, açıklama ve fotoğrafla oluşturulsun. | Yok | src/db.js:3 | Tutanak ekranı/modeli yok |
| Geçmiş tutanaklar gösterilsin. | Yok | src/db.js:3 | Listeleme yok |
| Form numaralı ve zorunlu sorular içersin. | Yok | src/db.js:3 | Soru şeması ve form editörü yok |
| Formda büyük Evet/Hayır, metin ve fotoğraf yanıtları olsun. | Yok | src/app.js:22-45 | Form arayüzü yok |
| Fotoğraf üzerine tarih, saat, koordinat ve hata payı basılsın. | Yok | src/app.js:22-45 | Fotoğraf damgalama yok |
| Açık/koyu tema düğmesi olsun. | Yok | src/app.js:22-45 | Tema kontrolü yok |
| Yönetici menüsü Ana Sayfa, Sorunlar, Kayıtlar, Binalar, Hesabım olsun. | Kısmi | src/app.js:16,29-38 | Yalnız Genel Bakış, Binalar, Hesabım var |
| Sorun menüsünde açık sayı rozeti olsun. | Yok | src/app.js:29-33 | Sorun listesi/rozet yok |
| Hesabım içinde Ekip ve Analitik olsun. | Yok | src/app.js:30 | Alt ekranlar yok |
| Ana sayfa geciken ve atanmamışlar dahil açık sorunları göstersin. | Yok | src/app.js:29-33 | Sorun/termin/atama modeli yok |
| Ana sayfa son 7 gündeki kaçırılan kontrolleri göstersin. | Yok | src/app.js:29-33 | Görev ve kaçırılma hesabı yok |
| Ekip kişi/tamam/bekliyor/kaçırıldı sayaçları ve personel ilerleme/son saat/durumları olsun. | Yok | src/app.js:29-38 | Ekip ekranı yok |
| Kayıtlar cevapları, fotoğrafları, dolduranı, zamanı ve form sürümünü göstersin. | Yok | src/db.js:3 | Kayıt ekranı yok |
| Kayıtlar PDF paylaş, Bulgu Aç ve Merkeze Gönder eylemlerine sahip olsun. | Yok | src/app.js:29-38 | Bu eylemler yok |
| Sorun detayı öncelik, kaynak soru/cevap, form, bina, sorumlu, termin, kayıt ve kanıtı göstersin. | Yok | src/db.js:3 | Sorun modeli ve ayrıntı ekranı yok |
| Sorunda Yeniden Ata, Reddet ve Doğrula eylemleri olsun. | Yok | src/db.js:3 | Eylemler/durum geçişleri yok |
| Analitik form ve dönem filtresi içersin. | Yok | src/app.js:29-38 | Analitik yok |
| Analitik skor, geçme, kapatma, gecikme, günlük eğilim ve kök nedenleri hesaplasın. | Yok | src/app.js:29-38 | Metrik ve grafik yok |
| Binalarda kontrol noktası yönetimi ve QR üretme/yazdırma olsun. | Kısmi | src/app.js:34-40; src/db.js:64-71 | Nokta ekleme prototipi var; düzenle/sil, QR üret/yazdır yok |
| Tanımlarda form, rota, görev, personel ataması, tekrar ve saat aralığı olsun. | Yok | src/db.js:3 | Tanım motoru yok |
| Sorun durumları Açık → İşleniyor → Çözüldü → Doğrulandı olsun. | Yok | src/db.js:3 | Durum makinesi yok |
| Reddedilen sorun gerekçeyle İşleniyor durumuna dönsün. | Yok | src/db.js:3 | Ret gerekçesi/durum kuralı yok |
| Her soru için ayrı tetikleyici cevap tanımlansın. | Yok | src/db.js:3 | Tetikleyici kural yok |
| Zamanında tamamlanmayan görev Kaçırıldı olsun. | Yok | src/db.js:3 | Termin motoru yok |
| Termini geçen doğrulanmamış sorun Gecikmiş olsun. | Yok | src/db.js:3 | Termin motoru yok |
| Skor soru ağırlıklarından 0–100 hesaplansın ve geçme eşiği form ayarı olsun. | Yok | src/db.js:3 | Skor servisi/ayar/test yok |
| Form değişince yeni sürüm oluşsun; eski kayıtlar eski sürümle kalsın. | Yok | src/db.js:3 | Sürümleme ve kayıt ilişkisi yok |
| GitHub Pages üzerinde PWA olarak çalışsın. | Kısmi | index.html:1-22; manifest.webmanifest:1-13; sw.js:1-12; CI smoke testi | Gerçek Pages URL'sinde tarayıcı testi yapılmadı |
| Ana ekrana eklenebilsin. | Kısmi | manifest.webmanifest:1-13 | iPhone Safari kurulum denemesi yok |
| Çevrimdışı açılabilsin. | Test edilemedi | sw.js:1-12 | Cache/ilk kurulum/uçak modu cihaz testi yok |
| Aşama 1 demo IndexedDB ve örnek veri kullansın. | Kısmi | src/db.js:1-58; tests/smoke.mjs:1-24 | Depolar ve seed kodu var; CRUD/yenileme testi yok |
| İki rol arasında demo geçişi olsun. | Kısmi | src/app.js:14-20,42 | Seçim var; rol yetkisi yok |
| Veri erişimi ayrı katmanda tutulsun. | Kısmi | src/db.js:1-58 | Repository arayüzü yok; ekran katmanı DB API'sini doğrudan çağırıyor |
| Aşama 2 Supabase geçişine uygun olsun. | Kısmi | src/db.js:1-58 | Repository sözleşmesi, şema, RLS ve eşitleme tasarımı yok |
| iPhone Safari Web NFC sınırlaması dikkate alınsın. | Kısmi | src/app.js:1-45 içinde NFC yok | QR ve elle kod alternatifleri de uygulanmamış |
| QR ve elle kod her cihazda çalışsın; NFC destekli cihazda ek seçenek olsun. | Yok | src/app.js:1-45 | Okuyucular yok |
| Kamera/konum izni reddedilince anlaşılır uyarı gösterilsin. | Yok | src/app.js:1-45 | İzin akışları yok |
| Depoda gizli anahtar bulunmasın. | Kısmi | Denetlenen aktif dosyalar; src/db.js:1-84 | Tüm Git geçmişi ve repository secrets bu kod denetimiyle doğrulanmadı |
| Depoda gerçek kişi adı, gerçek konum veya gerçek tesis krokisi bulunmasın. | Test edilemedi | src/db.js:69-78; PNG varlıkları | PNG görsel/metaveri içeriğinin hassas olup olmadığı teyit edilmedi |
| Kullanıcı istemeden AI Foto Analizi eklenmesin. | Tamam | src/app.js:1-45 ve src/db.js:1-84; CI statik kontrol | Bu sınır sonraki PR'larda da korunmalı |
| Koyu lacivert-siyah zemin, amber/altın vurgu ve kalın dar başlıklar olsun. | Kısmi | src/styles.css:1 | Gerçek cihaz ve görsel karşılaştırma testi yok |
| Yeşil uygun, kırmızı uygunsuz/gecikmiş, sarı bekliyor renkleri kullanılsın. | Yok | src/styles.css:1 | Durum renkleri/ekran eşlemesi yok |
| Yuvarlatılmış kartlar ve en az 44 px dokunma alanı olsun. | Test edilemedi | src/styles.css:1 | Tüm dokunma alanları için DOM/viewport testi yok |
| Güvenli alan/çentik uyumu olsun. | Kısmi | index.html:1-22; src/styles.css:1 | CSS desteği var; iPhone cihaz testi yok |
| Arayüz Türkçe ve lang=tr olsun; İ/ı dönüşümü doğru olsun. | Kısmi | index.html:1-22; src/app.js:40; smoke testi | lang=tr denetleniyor; tüm metin ve dönüşüm testleri yok |
| Aşama 1: tasarım sistemi, rol geçişi, veri modeli, örnek veri. | Kısmi | src/styles.css:1; src/app.js:1-45; src/db.js:1-84 | Rol güvenliği ve bütün veri modeli yok |
| Aşama 2: personel Bugün, Devriye, Form, fotoğraf damgası. | Yok | src/app.js:22-28 | Ekran/iş akışları yok |
| Aşama 3: sorun akışı ve yönetici Ana Sayfa/Ekip/Kayıtlar. | Yok | src/app.js:29-38 | Yönetici iş akışları yok |
| Aşama 4: analitik, PDF rapor, tanım ekranları. | Yok | src/app.js:29-40 | Analitik/PDF/tanımlar yok |
| Aşama 5: Supabase ve çok kullanıcılı çalışma. | Yok | src/db.js:1-58 | Backend, auth, RLS, storage ve sync yok |
| Kabul: Yönetici görev atar. | Yok | src/app.js:29-38 | Atama akışı yok |
| Kabul: Personel noktayı okutur. | Yok | src/app.js:25 | Okutma yok; Devriye görünümü tanımsız fonksiyon çağırıyor |
| Kabul: Personel uygunsuz cevap ve fotoğraf girer. | Yok | src/app.js:22-45 | Form/fotoğraf yok |
| Kabul: Sorun otomatik açılır. | Yok | src/db.js:3 | Tetikleme yok |
| Kabul: Sorumlu kanıtla çözer ve yönetici doğrular. | Yok | src/db.js:3 | Çözüm/kanıt/doğrulama yok |
| Kabul: Analitik güncellenir. | Yok | src/db.js:3 | Analitik yok |
| Kabul: Uçak modunda kayıt kaybolmaz. | Test edilemedi | sw.js:1-12; src/db.js:1-58 | Uçak modu ve offline CRUD cihaz testi yapılmadı |

## Bulgular

1. Çalışma zamanı hatası: src/app.js:25 içinde pointList("k1") çağrısı var; dosyada pointList tanımı yok. Devriye sekmesi ReferenceError üretir. CI bu iş akışını çalıştırmıyor.
2. İşlevsiz sekmeler: Devriye/Geçmiş düğmeleri src/app.js:25 içinde oluşturuluyor; olay işleyicileri yok.
3. Yetki açığı: src/app.js:42 rol değiştiriciyle yeniden doğrulama olmadan rol seçme ekranına dönülüyor. Yönetici rolü herkese açıkça seçilebilir. Demo dışında kabul edilemez.
4. Sabit demo verisi: görev başlıkları, saatler, Kışla 1 metni ve sayaçlar src/app.js:22-28 içinde sabit; görev verileriyle bağlı değil.
5. Boş MGRS/NFC alanları: src/db.js:69-71 içindeki mgrs ve nfcTagId alanları doğrulama uygulanmış anlamına gelmez.
6. Harita eşlemesi: src/db.js:64-68 üç ana kışla PNG'sini tanımlıyor; src/app.js:34-40 yalnız iç/dış kuşak görselini gösteriyor. Ana kışla haritası bu ekranda kullanılmıyor.
7. Veri erişimi: IndexedDB store'ları var ancak kullanıcı/rol kapsamlı sorgu yok; her demo rolü aynı kayıtları görebilir.
8. Eski modül: legacy.html eski localStorage akışıdır; yeni IndexedDB ile veri paylaşmaz. Kopya olarak korunması entegrasyon değildir.
9. TODO/console araması: denetlenen yeni modüllerde TODO/console çağrısı bulunmadı. tests/smoke.mjs içindeki console.log test başarı mesajıdır. Sonuç yalnız aktif branch dosyaları içindir.
10. Kalıcılık: IndexedDB seed/put metotları var; nokta oluşturup yenileme sonrası geri okuma otomatik testi yok.
11. Çift dokunma: nokta oluşturma işlemi pending/disable koruması kullanmıyor; çift tıklama ve yarış durumu test edilmedi.
12. Görsel benzerlik: mevcut kabuk gönderilen dokuz ekranın çalışan eşdeğeri değildir.

## Test kanıtı

- Workflow: .github/workflows/validate.yml
- Son başarılı Aşama 1 CI: https://github.com/metesen2000-spec/devriye/actions/runs/52593432168 — JavaScript sözdizimi ve statik varlık testi başarılı.
- Smoke test: tests/smoke.mjs:1-24. Test dosya yolları/manifest/depo işaretleyicilerini kontrol eder; gerçek tarayıcı, düğmeler, IndexedDB davranışı veya cihaz API'lerini test etmez.
- PR #3: https://github.com/metesen2000-spec/devriye/pull/3
- Fiziksel iPhone Safari, kamera/NFC donanımı, gerçek GPS ve uçak modu bu ortamda test edilmedi.

## Sonuç ve devam kaydı

Aşama 1 PR'ı tam ürün teslimi değildir. Tamam olarak işaretlenen iki dar madde yalnız depo incelemesi ve AI foto analizinin eklenmemesi gibi doğrulamalardır. Kısmi/Yok maddeler geliştirme kapsamındadır; fiziksel cihaz gerektiren maddeler Test edilemedi olarak tutulmuştur.

- Sonraki branch bu denetim commit'inden türetilecek.
- Önce veri/işlev mimarisi ve tarayıcı testleri; ardından personel, yönetici, iş kuralları, PDF ve Supabase hazırlıkları sırayla tamamlanacak.
- main dalına merge yapılmayacak.
- Supabase aşamasında kullanıcıdan proje URL'si ve anon key istenecek; secret depoya konmayacak.
- Gerçek MGRS/tesis bilgileri kamuya açık depoya yazılmayacak; bu incelemede PNG içeriğinin hassasiyeti doğrulanmamıştır.