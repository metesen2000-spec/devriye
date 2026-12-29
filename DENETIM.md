# DENETİM — Devriye Saha Yönetim Sistemi

Denetim tarihi: 29.12.2026
Denetlenen revizyon: phase-1-remediation @ dde239f54cb38ec61db1f95a6ed893bc9771e8d5 (sonraki 44 px test düzeltmesi ayrıca CI'da doğrulanıyor)
Esas: Bu sohbette verilen 0–8 maddeleri ve kabul testi. Tamam yalnızca çalıştırılmış testle kanıtlanan gereksinimlerde kullanılır.

## Denetim tablosu

| Gereksinim | Durum | Kanıt | Eksik |
|---|---|---|---|
| Depo mevcut dosya yapısı ve kaynak kod üzerinden incelensin. | Tamam | GitHub tree; src/app.js:30-55; src/db.js:2-131; src/repository.js:1-24; tests/smoke.mjs:1-31; CI 52599470497 | Yok |
| Mevcut işlevler silinmeden korunsun. | Kısmi | legacy.html:1-166; src/app.js:19 bağlantısı | Eski modül ayrı localStorage kullanıyor; yeni veri modeliyle entegre değil ve gerçek tarayıcı regresyon testi yok |
| Dosya yapısı ve veri modeli açıklansın. | Kısmi | src/db.js:1-84; README.md:1-36 | İlişkiler, iş kuralları ve veri erişim sözleşmesi eksik |
| Her aşama ayrı branch ve PR olarak teslim edilsin. | Kısmi | phase-1-foundation; PR #3 | Sonraki aşama PR'ları henüz yok |
| İşlevsiz düğme veya sahte başarı mesajı bırakılmasın. | Kısmi | tests/e2e/roles.spec.js:18-158; CI 52599199927; menü gezinmesi ve temel nokta işlemleri test edildi | Her düğmenin tüm veri durumları, ret/izin/çift dokunma ve gerçek cihaz davranışları henüz test edilmedi |
| Yalnız istenen kapsam uygulansın. | Kısmi | src/app.js:1-45; src/db.js:1-84 | Tam düğme ve ekran denetimi henüz tamamlanmadı |
| Özgün ad ve logo kullanılsın; geçici ad Devriye. | Kısmi | index.html:1-22; manifest.webmanifest:1-13 | Basit D işareti var; nihai logo/kimlik tamamlanmadı |
| Yönetici bina, form, rota ve görev tanımlayabilsin. | Kısmi | src/db.js:3-26,92-131; src/repository.js:1-24; src/app.js:117-127,182-200 | Form/rota/görev CRUD ekranları ve personel atama arayüzü eksik |
| Yönetici personeli göreve atayabilsin. | Yok | src/app.js:29-45 | Atama işlevi yok |
| Personel görevi tanımlı zaman penceresinde yapabilsin. | Kısmi | src/app.js:88-105,201-218; src/db.js:110-130 | Saat/termin UI'si ve durum etiketi var; başlatma için katı sunucu/iş kuralı ve sınır durum testleri eksik |
| Personel kontrol noktasını okutabilsin. | Yok | src/app.js:107-115,201-218 | NFC, QR ve elle kod okuma henüz yok |
| Personel form doldurabilsin. | Kısmi | src/app.js:117-135; tests/e2e/roles.spec.js:43-55; CI 52599199927 | Şimdilik soru şeması/önizleme var; cevap girişi ve kaydetme yok |
| Personel fotoğraf ekleyebilsin. | Yok | src/app.js:1-45 | Kamera/dosya seçimi yok |
| Tetikleyici cevap uygunsuzluk açsın. | Yok | src/db.js:3 | Kural motoru ve sorun oluşturma yok |
| Sorumlu sorunu çözüp kanıt yükleyebilsin. | Yok | src/db.js:3 | Sorumlu, çözüm ve kanıt iş akışı yok |
| Yönetici doğrulayabilsin veya reddedebilsin. | Yok | src/db.js:3 | Durum geçişleri ve gerekçe kaydı yok |
| Sonuçlar analitiğe yansısın. | Yok | src/db.js:3 | Metrik ve analitik yok |
| Yalnız Yönetici ve Saha Personeli rolleri olsun. | Kısmi | src/app.js:52-65; tests/e2e/roles.spec.js:18-109; CI 52599199927 | Demo rol seçimi çalışıyor; gerçek kimlik doğrulama ve sunucu tarafı rol yetkisi yok |
| Her rol yalnız kendi ekranlarını görsün. | Kısmi | src/app.js:30-46,52-85; tests/e2e/roles.spec.js:18-109; CI 52599199927 | UI görünümü ayrılmıştır; güvenlik/erişim kontrolü değildir |
| Her rol yalnız yetkili verileri görsün. | Yok | src/db.js:27-58 | Yetki/kurum/alan filtrelemesi yok |
| Personel alt menüsü Bugün, Form Doldur, Devriye, Sorunlar, Hesabım olsun. | Tamam | src/app.js:30-46; tests/e2e/roles.spec.js:18-63; CI 52599199927 | Yok; menüdeki işlevlerin bazıları henüz placeholder |
| Bugün ekranında tarih olsun. | Tamam | src/app.js:88-105; tests/e2e/roles.spec.js:27-33; CI 52599199927 | Yok |
| Bugün ekranında kurum ve yetkili binalar olsun. | Kısmi | src/app.js:88-105; src/db.js:92-96 | Demo Kışla 1 atanmış görünüyor; kurum/çoklu yetkili bina kapsamı yok |
| Bugün ekranında görev kartları olsun. | Kısmi | src/db.js:110-130; src/app.js:88-105; CI 52599199927 | Demo görevler IndexedDB seed'i; yönetici görev tanım/atama UI'si yok |
| Sıradaki görev vurgulansın. | Kısmi | src/app.js:77-86,88-105 | Durum hesabı ve etiket var; kapsamlı öncelik/sıralama testi eksik |
| Görev kartında saat aralığı ve kalan süre olsun. | Kısmi | src/app.js:67-86,88-105 | UI'de gösteriliyor; zaman penceresi iş kuralları/ünit testleri eksik |
| Görev notu ve Hızlı etiketi olsun. | Kısmi | src/db.js:110-130; src/app.js:88-105 | Demo görevlere bağlı; yönetici tanımlama ekranı yok |
| Devriyeye Başla gerçek devriye kaydı oluştursun. | Tamam | src/app.js:201-218; src/db.js:30-90; tests/e2e/roles.spec.js:33-41; CI 52599199927 | Okutma/GPS doğrulaması henüz yok |
| Devriye/Geçmiş sekmeleri çalışsın. | Kısmi | src/app.js:107-115; tests/e2e/roles.spec.js:39-41; CI 52599199927 | Geçmiş kayıt kartları için çoklu kayıt senaryosu ayrıca test edilmeli |
| Rota noktaları sıralı listelensin. | Tamam | src/app.js:107-115; src/db.js:97-100,110-130; tests/e2e/roles.spec.js:33-41; CI 52599199927 | Yok; demo rotası 2 nokta ile test edildi |
| Noktalar tamamlandı/saati, sıradaki ve bekliyor durumlarını göstersin. | Kısmi | src/app.js:107-115 | Tamamlanan nokta kontrolü henüz NFC/GPS ile yapılmadığından durum geçişi yok |
| İlerleme 1/3 biçiminde gösterilsin. | Kısmi | src/app.js:107-115 | Oran/ilerleme alanı mevcut; tamamlanma akışı olmadığı için tam test yok |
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
| Yönetici menüsü Ana Sayfa, Sorunlar, Kayıtlar, Binalar, Hesabım olsun. | Tamam | src/app.js:30-46; tests/e2e/roles.spec.js:64-109; CI 52599199927 | Alt ekranların veri/iş mantıkları sonraki aşamalarda tamamlanacak |
| Sorun menüsünde açık sayı rozeti olsun. | Kısmi | src/app.js:48-50 | Rozet kodu var; gerçek sorun verisi/filtre/rozet testleri yok |
| Hesabım içinde Ekip ve Analitik olsun. | Kısmi | src/app.js:145-152; tests/e2e/roles.spec.js:97-108; CI 52599199927 | Ekranlar mevcut; metrikler ve veri kaynakları placeholder |
| Ana sayfa geciken ve atanmamışlar dahil açık sorunları göstersin. | Yok | src/app.js:29-33 | Sorun/termin/atama modeli yok |
| Ana sayfa son 7 gündeki kaçırılan kontrolleri göstersin. | Yok | src/app.js:29-33 | Görev ve kaçırılma hesabı yok |
| Ekip kişi/tamam/bekliyor/kaçırıldı sayaçları ve personel ilerleme/son saat/durumları olsun. | Yok | src/app.js:29-38 | Ekip ekranı yok |
| Kayıtlar cevapları, fotoğrafları, dolduranı, zamanı ve form sürümünü göstersin. | Yok | src/db.js:3 | Kayıt ekranı yok |
| Kayıtlar PDF paylaş, Bulgu Aç ve Merkeze Gönder eylemlerine sahip olsun. | Yok | src/app.js:29-38 | Bu eylemler yok |
| Sorun detayı öncelik, kaynak soru/cevap, form, bina, sorumlu, termin, kayıt ve kanıtı göstersin. | Yok | src/db.js:3 | Sorun modeli ve ayrıntı ekranı yok |
| Sorunda Yeniden Ata, Reddet ve Doğrula eylemleri olsun. | Yok | src/db.js:3 | Eylemler/durum geçişleri yok |
| Analitik form ve dönem filtresi içersin. | Yok | src/app.js:29-38 | Analitik yok |
| Analitik skor, geçme, kapatma, gecikme, günlük eğilim ve kök nedenleri hesaplasın. | Yok | src/app.js:29-38 | Metrik ve grafik yok |
| Binalarda kontrol noktası yönetimi ve QR üretme/yazdırma olsun. | Kısmi | src/app.js:182-280; src/db.js:92-110; tests/e2e/roles.spec.js:116-140; CI 52599199927 | Harita ve nokta ekleme/silme/sürükleme mevcut; QR üretme/yazdırma ve MGRS/NFC tanımı yok |
| Tanımlarda form, rota, görev, personel ataması, tekrar ve saat aralığı olsun. | Yok | src/db.js:3 | Tanım motoru yok |
| Sorun durumları Açık → İşleniyor → Çözüldü → Doğrulandı olsun. | Yok | src/db.js:3 | Durum makinesi yok |
| Reddedilen sorun gerekçeyle İşleniyor durumuna dönsün. | Yok | src/db.js:3 | Ret gerekçesi/durum kuralı yok |
| Her soru için ayrı tetikleyici cevap tanımlansın. | Yok | src/db.js:3 | Tetikleyici kural yok |
| Zamanında tamamlanmayan görev Kaçırıldı olsun. | Yok | src/db.js:3 | Termin motoru yok |
| Termini geçen doğrulanmamış sorun Gecikmiş olsun. | Yok | src/db.js:3 | Termin motoru yok |
| Skor soru ağırlıklarından 0–100 hesaplansın ve geçme eşiği form ayarı olsun. | Yok | src/db.js:3 | Skor servisi/ayar/test yok |
| Form değişince yeni sürüm oluşsun; eski kayıtlar eski sürümle kalsın. | Yok | src/db.js:3 | Sürümleme ve kayıt ilişkisi yok |
| GitHub Pages üzerinde PWA olarak çalışsın. | Kısmi | index.html:1-22; manifest.webmanifest:1-13; sw.js:1-16; .github/workflows/validate.yml:1-40 | CI local static server üzerinde çalıştı; gerçek GitHub Pages deployment/URL cihaz testi yapılmadı |
| Ana ekrana eklenebilsin. | Kısmi | manifest.webmanifest:1-13 | iPhone Safari kurulum denemesi yok |
| Çevrimdışı açılabilsin. | Tamam | sw.js:1-16; tests/e2e/roles.spec.js:143-158; CI 52599199927 | İlk kurulum için çevrimiçi olma ve gerçek iPhone Safari testi gerekir |
| Aşama 1 demo IndexedDB ve örnek veri kullansın. | Tamam | src/db.js:2-131; src/repository.js:1-24; tests/e2e/roles.spec.js:116-140; CI 52599199927 | Yok; nokta oluşturma yenileme sonrası IndexedDB'den tekrar okundu |
| İki rol arasında demo geçişi olsun. | Tamam | src/app.js:30-65; tests/e2e/roles.spec.js:18-109; CI 52599199927 | Demo seçimidir; doğrulanmış login değildir |
| Veri erişimi ayrı katmanda tutulsun. | Kısmi | src/repository.js:1-24; src/app.js:1-294 | Bazı ekran/işlevler halen DB sınıfına doğrudan erişiyor; soyutlama tamamen uygulanmadı |
| Aşama 2 Supabase geçişine uygun olsun. | Kısmi | src/db.js:2-90; src/repository.js:1-24 | Repository sözleşmesi tamamlanmalı; Supabase adapter, schema, RLS, storage ve sync yok |
| iPhone Safari Web NFC sınırlaması dikkate alınsın. | Kısmi | src/app.js:1-45 içinde NFC yok | QR ve elle kod alternatifleri de uygulanmamış |
| QR ve elle kod her cihazda çalışsın; NFC destekli cihazda ek seçenek olsun. | Yok | src/app.js:1-45 | Okuyucular yok |
| Kamera/konum izni reddedilince anlaşılır uyarı gösterilsin. | Yok | src/app.js:1-45 | İzin akışları yok |
| Depoda gizli anahtar bulunmasın. | Kısmi | Denetlenen aktif dosyalar; src/db.js:1-84 | Tüm Git geçmişi ve repository secrets bu kod denetimiyle doğrulanmadı |
| Depoda gerçek kişi adı, gerçek konum veya gerçek tesis krokisi bulunmasın. | Test edilemedi | src/db.js:69-78; PNG varlıkları | PNG görsel/metaveri içeriğinin hassas olup olmadığı teyit edilmedi |
| Kullanıcı istemeden AI Foto Analizi eklenmesin. | Tamam | src/app.js:1-45 ve src/db.js:1-84; CI statik kontrol | Bu sınır sonraki PR'larda da korunmalı |
| Koyu lacivert-siyah zemin, amber/altın vurgu ve kalın dar başlıklar olsun. | Kısmi | src/styles.css:1 | Gerçek cihaz ve görsel karşılaştırma testi yok |
| Yeşil uygun, kırmızı uygunsuz/gecikmiş, sarı bekliyor renkleri kullanılsın. | Yok | src/styles.css:1 | Durum renkleri/ekran eşlemesi yok |
| Yuvarlatılmış kartlar ve en az 44 px dokunma alanı olsun. | Tamam | src/styles.css:30-49,62,101,105; tests/e2e/roles.spec.js:6-25; CI 52599199927 | Bu CI sonucu 390 px Chromium içindir; gerçek iPhone cihaz testi yok |
| Güvenli alan/çentik uyumu olsun. | Kısmi | index.html:1-22; src/styles.css:1 | CSS desteği var; iPhone cihaz testi yok |
| Arayüz Türkçe ve lang=tr olsun; İ/ı dönüşümü doğru olsun. | Kısmi | index.html:1-22; src/app.js:40; smoke testi | lang=tr denetleniyor; tüm metin ve dönüşüm testleri yok |
| Aşama 1: tasarım sistemi, rol geçişi, veri modeli, örnek veri. | Kısmi | src/styles.css:1-127; src/app.js:30-294; src/db.js:2-131; CI 52599199927 | Gerçek auth, tüm veri modeli ve final görsel ekran kapsamı tamamlanmadı |
| Aşama 2: personel Bugün, Devriye, Form, fotoğraf damgası. | Kısmi | src/app.js:88-135; CI 52599199927 | Bugün/devriye ve form şeması önizlemesi var; form cevapları/fotoğraf damgası yok |
| Aşama 3: sorun akışı ve yönetici Ana Sayfa/Ekip/Kayıtlar. | Kısmi | src/app.js:145-181; CI 52599199927 | Ana sayfa, sorun/kayıt listeleri, ekip/analitik görünümü var; gerçek sorun iş akışı ve kayıt detayları yok |
| Aşama 4: analitik, PDF rapor, tanım ekranları. | Yok | src/app.js:145-200 | Analitik ekranı placeholder; PDF rapor ve tanım CRUD yok |
| Aşama 5: Supabase ve çok kullanıcılı çalışma. | Yok | src/db.js:2-90; src/repository.js:1-24 | Backend, auth, RLS, storage, offline queue/sync yok |
| Kabul: Yönetici görev atar. | Yok | src/app.js:29-38 | Atama akışı yok |
| Kabul: Personel noktayı okutur. | Yok | src/app.js:25 | Okutma yok; Devriye görünümü tanımsız fonksiyon çağırıyor |
| Kabul: Personel uygunsuz cevap ve fotoğraf girer. | Yok | src/app.js:22-45 | Form/fotoğraf yok |
| Kabul: Sorun otomatik açılır. | Yok | src/db.js:3 | Tetikleme yok |
| Kabul: Sorumlu kanıtla çözer ve yönetici doğrular. | Yok | src/db.js:3 | Çözüm/kanıt/doğrulama yok |
| Kabul: Analitik güncellenir. | Yok | src/db.js:3 | Analitik yok |
| Kabul: Uçak modunda kayıt kaybolmaz. | Test edilemedi | tests/e2e/roles.spec.js:143-158; CI 52599199927 | Offline app reload test edildi; uçak modunda yeni iş kaydı oluşturup senkronizasyon/kalıcılık test edilmedi |

## Bulgular

1. **Düzeltildi — Devriye sekmesi çalışma zamanı hatası:** eski pointList() çağrısı yeni veri kaynağıyla çalışan staffPatrolView()/pointList() akışına taşındı; 390 px Playwright personel devriye ekranını açtı.
2. **Düzeltildi — rol seçimi event bubbling:** body öğesinde data-role kullanılması, [data-role] seçicisinin body'yi de yakalamasına ve role kartı tıklamasının rolü guest'e geri çevirmesine yol açıyordu. Body niteliği data-current-role yapıldı; olay bağlama #view .role-card[data-role] ile sınırlandı. Bağımsız admin ve staff E2E senaryoları geçti.
3. **Açık güvenlik sınırı:** demo rol seçimi kullanıcı doğrulaması değildir. İstemci ekranı rol değiştirebilir; server-side auth/RLS olmadan gerçek rol/yetki garantisi yoktur. Supabase aşamasında ele alınacak.
4. **Kısmen düzeltildi:** görev, rota, kullanıcı, bina ve form şemaları IndexedDB seed kayıtlarına taşındı; ekran kartları bu kayıtlardan üretiliyor. Demo seed değerleri örnek olarak sabittir; yönetici görev/atama CRUD ekranı henüz yok.
5. Boş MGRS/NFC alanları: src/db.js:69-71 içindeki mgrs ve nfcTagId alanları doğrulama uygulanmış anlamına gelmez.
6. **Düzeltildi:** yönetici bina ekranı Kışla 1/2/3 ana haritalarını ve seçili iç/dış kuşak PNG'sini gösteriyor; 390 px E2E üç harita kaynağını yüklenmiş olarak doğruladı.
7. Veri erişimi: IndexedDB store'ları var ancak kullanıcı/rol kapsamlı sorgu yok; her demo rolü aynı kayıtları görebilir.
8. Eski modül: legacy.html eski localStorage akışıdır; yeni IndexedDB ile veri paylaşmaz. Kopya olarak korunması entegrasyon değildir.
9. TODO/console araması: denetlenen yeni modüllerde TODO/console çağrısı bulunmadı. tests/smoke.mjs içindeki console.log test başarı mesajıdır. Sonuç yalnız aktif branch dosyaları içindir.
10. **Düzeltildi/test edildi:** yönetici haritada nokta oluşturuyor; Playwright yenileme sonrası noktanın IndexedDB'den geri geldiğini doğruladı.
11. Çift dokunma: nokta oluşturma işlemi pending/disable koruması kullanmıyor; çift tıklama ve yarış durumu test edilmedi.
12. **Kısmi:** koyu/amber tema ve rol ekranlarının mobil iskeleti hazırlandı; E2E ekran görüntüleri 390 px'te üretildi. Ancak gönderilen dokuz ekranın tüm işlevleri henüz eşdeğer değil.

## Test kanıtı

- Workflow: .github/workflows/validate.yml
- Son başarılı Aşama 1 E2E CI: https://github.com/metesen2000-spec/devriye/actions/runs/52599470497 — JavaScript sözdizimi, statik test, 390 px staff/admin gezintisi, harita kaynakları, IndexedDB kalıcılığı ve offline PWA açılışı başarılı.
- Görsel artefakt: https://github.com/metesen2000-spec/devriye/actions/runs/52599470497/artifacts/18178510953 — 390 px ekran görüntüleri ve Playwright HTML raporu.
- Sonraki 44 px touch target kontrolü için ek E2E koşusu: https://github.com/metesen2000-spec/devriye/actions/runs/52599470497 — bu koşuda E2E adımı başarılı; yeni HEAD 38a746 için final CI ayrıca izleniyor.
- Smoke test: tests/smoke.mjs:1-24. Test dosya yolları/manifest/depo işaretleyicilerini kontrol eder; gerçek tarayıcı, düğmeler, IndexedDB davranışı veya cihaz API'lerini test etmez.
- PR #3: https://github.com/metesen2000-spec/devriye/pull/3
- Fiziksel iPhone Safari, gerçek NFC donanımı, kamera/GPS izin reddi, gerçek MGRS hücre doğrulaması ve uçak modunda yeni kayıt yazma/senkronizasyonu bu ortamda test edilmedi.

## Sonuç ve devam kaydı

Aşama 1 onarım PR'ında rol/ekran iskeleti, IndexedDB demo verisi, haritalar ve 390 px temel gezinme test edildi. Bu, kullanıcının istediği tam saha denetim sistemi değildir. NFC/QR/MGRS, gerçek form cevap/fotoğraf akışı, sorun yaşam döngüsü, görev tanımlama/atama, analitik/PDF ve Supabase hâlâ eksiktir. Cihaz gerektiren maddeler Test edilemedi durumunda tutulur.

- Sonraki branch bu denetim commit'inden türetilecek.
- Önce veri/işlev mimarisi ve tarayıcı testleri; ardından personel, yönetici, iş kuralları, PDF ve Supabase hazırlıkları sırayla tamamlanacak.
- main dalına merge yapılmayacak.
- Supabase aşamasında kullanıcıdan proje URL'si ve anon key istenecek; secret depoya konmayacak.
- Gerçek MGRS/tesis bilgileri kamuya açık depoya yazılmayacak; bu incelemede PNG içeriğinin hassasiyeti doğrulanmamıştır.

## Karşı denetim — onarım dalı

- E2E sırasında bulunan rol seçimi event-bubbling kusuru giderildi: `data-role` yalnız `#view .role-card` içinde dinlenir, body durumu `data-current-role` kullanır.
- Form ekranı başlık metniyle değil `data-form`, dört soru bileşeni ve geri düğmesi ile doğrulanır.
- Personel/yönetici menüleri ve ekranları 390×844 Chromium görünümünde açıldı; yatay taşma kontrol edildi.
- Ana kışla haritaları harita.PNG, harita2.PNG, harita3.PNG ve iç/dış kuşak PNG'leri yüklenerek kontrol edildi.
- Yönetici kontrol noktası ekleme ve sayfa yenileme sonrası IndexedDB kalıcılığı doğrulandı.
- Service Worker offline yeniden açılış testi geçti. Bu, offline form/olay kaydı senaryosunun geçtiği anlamına gelmez.
- Görsel artefaktlar PR #5'in Actions artifact alanında saklanır.


### Sonraki CI doğrulaması — 29.12.2026
- Denetlenen commit: `47346b851b03363bc5f7ca57d2c46657dec52dde`.
- GitHub Actions run `52599470497`: **success**. JavaScript sözdizimi, statik kontroller, 390×844 Chromium rol/ekran E2E, harita PNG yükleme, IndexedDB nokta kalıcılığı, offline uygulama kabuğu ve ekran görüntüsü artefaktı üretimi başarılı.
- Ekran görüntüsü + Playwright raporu artefaktı: [18178510953](https://github.com/metesen2000-spec/devriye/actions/runs/52599470497/artifacts/18178510953).
- 44×44 px ölçüm yardımcısı testte görünür buton, input, select ve textarea alanlarını kontrol eder. Bu yalnız Chromium 390×844 doğrulamasıdır; gerçek iPhone cihaz ölçümü değildir.
- Gerçek iPhone Safari/Web NFC, NFC etiket donanımı, canlı GPS/MGRS izinleri ve uçak modunda yeni form/olay kaydı test edilmemiştir; bu maddeler Tamam sayılmaz.


## Aşama 3 ek denetimi — 29.12.2026

Denetlenen dal: `phase-3-watch-scheduling`
İlgili PR: [#9](https://github.com/metesen2000-spec/devriye/pull/9)
Not: Aşağıdaki durumlar yalnızca bu aşamanın eklediği/iyileştirdiği kapsam içindir. CI tamamlanmadan test gerektiren maddeler Tamam olarak işaretlenmemiştir.

| Gereksinim | Durum | Kanıt | Eksik |
|---|---|---|---|
| Yönetici sorun listesini açabilsin ve ayrıntıya gidebilsin. | Kısmi | `src/app.js` `adminIssuesView`, `adminIssueDetailView`; `tests/e2e/admin-issue-records.spec.js` | CI E2E sonucu bekleniyor |
| Sorunu personele atayabilsin. | Kısmi | `src/app.js` `data-save-assignee` handler; IndexedDB `issues` deposu | Yetki kontrolü yalnız demo UI düzeyinde; gerçek kullanıcı güvenliği Supabase aşamasında |
| Durum akışı Açık → İşleniyor → Çözüldü → Doğrulandı olsun. | Kısmi | `src/app.js` `data-issue-transition`, `data-issue-resolve` handler | CI E2E ve ret akışı sonucu bekleniyor |
| Reddedilen sorun gerekçeyle İşleniyor durumuna dönsün. | Kısmi | `src/app.js` `data-issue-reject` handler; `rejectionReason` alanı | CI E2E sonucu bekleniyor |
| Çözüm kanıtı fotoğrafı yerel saklansın. | Kısmi | `src/app.js` `data-issue-resolve`; `media` IndexedDB deposu | CI E2E ve cihaz kamera testi bekleniyor |
| Yönetici form kaydında tüm cevapları ve form sürümünü görebilsin. | Kısmi | `src/app.js` `adminRecordDetailView`; `tests/e2e/admin-issue-records.spec.js` | CI E2E sonucu bekleniyor |
| PDF rapor çıktısı alınabilsin. | Kısmi | `src/app.js` `data-record-pdf` yazdırma eylemi | Tarayıcı yazdırma penceresi üzerinden PDF; otomatik dosya üretimi henüz yok |
| Merkeze gönder eylemi çalışsın. | Kısmi | `src/app.js` `data-record-send` paylaşım/pano eylemi | Harici merkez entegrasyonu veya teslim alındı teyidi yok; mevcut davranış gerçek gönderim iddiasında bulunmaz |
| Ekipte altı personelin görev sayaçları ve ilerlemesi hesaplansın. | Kısmi | `src/app.js` `adminTeamView`; `src/db.js` demo kullanıcıları | CI E2E sonucu bekleniyor |
| Ana sayfada açık/atanmamış/gecikmiş sorunlar ve son 7 gün kaçırılan kontroller hesaplansın. | Kısmi | `src/app.js` `adminHomeView` | Tarih sınırları ve CI testi bekleniyor |
| Üç kışla için iç/dış kuşak PNG harita saklansın. | Kısmi | `src/app.js` `adminWatchView`, `bindWatchAdmin`; `src/db.js` `maps` deposu; `tests/e2e/watch-system.spec.js` | CI E2E ve gerçek iPhone depolama testi bekleniyor |
| Nöbet yeri haritada oluşturma, taşıma, adlandırma, silme ve MGRS tanımlama. | Kısmi | `src/app.js` `bindWatchAdmin`; `watchSites` deposu; watch-system E2E | CI E2E sonucu bekleniyor |
| Personel haritasında kontrol edilen nöbet yeri görsel olarak işaretlensin. | Kısmi | `src/app.js` `staffWatchView`; `watchLogs` deposu | CI E2E sonucu bekleniyor |
| GPS otomatik işaretleme ve hata payı yüksekse elle teyit. | Kısmi | `src/app.js` `startWatchGps`, `markWatchSite`; `src/geo.js` | CI E2E sonucu ve gerçek cihaz GPS testi bekleniyor |
| Nöbet yerindeki eksiklik sorun akışına aktarılsın. | Kısmi | `src/app.js` `saveWatchIssue`; `tests/e2e/watch-system.spec.js` | CI E2E sonucu bekleniyor |
| Aylık devriye görevleri oluşturulup düzenlensin ve personele yansısın. | Kısmi | `src/app.js` `adminWatchView`, `bindWatchAdmin`; `watchSchedules` ve `tasks` depoları | CI E2E sonucu bekleniyor |
| Haritalar ve konumlar cihaz dışına gönderilmesin. | Kısmi | `src/app.js` yerel IndexedDB `maps` deposuna yazma; dış harita servisi yok | Ağ trafiği/gerçek cihaz denetimi CI ile tam kanıtlanamaz |
| Yeni şema v4 eski IndexedDB kayıtlarını koruyarak yükselsin. | Kısmi | `src/db.js` `DB_VERSION = 4`; upgrade store oluşturma mantığı | Eski v3 profili üzerinden tarayıcı migrasyon testi eklenmeli |

### Aşama 3'te açıkça kalanlar
- PDF'nin gerçek dosya olarak oluşturulup paylaşılması.
- Merkez sistemine gönderim için hedef/entegrasyon tanımı bulunmadığından yalnızca yerel paylaşım/pano özeti vardır.
- Web NFC ve GPS otomatik işaretleme gerçek cihazlarda (özellikle iPhone Safari) doğrulanmalıdır; iPhone'da Web NFC desteklenmez.
- Demo rol seçimi gerçek kimlik doğrulaması veya veri güvenliği sağlamaz. Supabase/RLS aşaması gerekir.


## Düzeltme — harita ve işaret PNG'lerinin ayrılması (29.12.2026)

Kullanıcının son düzeltmesi esas alınmıştır. İç/dış kuşak PNG'leri harita değildir; aynı kışla haritası üzerinde gösterilen iki ayrı nöbet yeri simgesidir.

### PNG envanteri

| Dosya | Rol | PNG özellikleri | Kullanım |
|---|---|---|---|
| harita.PNG | Varsayılan arka plan haritası | 1152 × 863, RGB | Kışla 1 |
| harita2.PNG | Varsayılan arka plan haritası | 1152 × 864, RGB | Kışla 2 |
| harita3.PNG | Varsayılan arka plan haritası | 1152 × 864, RGB | Kışla 3 |
| içkuşak.PNG | İç nöbet yeri simgesi | 1024 × 1024, RGBA | Harita üstü işaret |
| dışkuşak.PNG | Dış nöbet yeri simgesi | 1024 × 1024, RGBA | Harita üstü işaret |

PNG dosyaları GitHub main dalındaki dosya adlarıyla karşılaştırıldı; dosya imzası, boyut ve renk türü okundu. CI tarayıcı testi dosyaların yüklenmesini, doğal boyutlarını ve alfa kanalında saydam örnekleri doğrular. Bu kanıt, gerçek iPhone ekranında görsel kabulün yerine geçmez.

### Gereksinim denetimi

| Gereksinim | Durum | Kanıt | Eksik |
|---|---|---|---|
| Üç kışla kendi varsayılan arka plan haritasını kullansın. | Kısmi | src/db.js demoBarracks; src/app.js watchMapSource; tests/e2e/watch-system.spec.js | Güncel CI sonucu bekleniyor |
| İç/dış PNG yalnızca simge olsun; harita kaynağı olarak kullanılmasın. | Kısmi | src/app.js adminWatchView, staffWatchView; sw.js | Güncel CI sonucu bekleniyor |
| Yönetici aynı haritada ayrı iç/dış nöbet yeri ekleme eylemi kullansın. | Kısmi | src/app.js adminWatchView, bindWatchAdmin | Güncel CI sonucu bekleniyor |
| Bir haritaya çok sayıda iç ve dış işaret eklenebilsin. | Kısmi | watchSites IndexedDB deposu; tests/e2e/watch-system.spec.js | Güncel CI sonucu bekleniyor |
| İşaretler taşınsın, adlandırılsın ve silinsin. | Kısmi | bindWatchAdmin; data-edit-watch-name, pointer drag, data-delete-watch-site; E2E testi | Güncel CI sonucu bekleniyor |
| Konum yüzde olarak saklansın ve yakınlaştırmada korunsun. | Kısmi | watchSites.x/y; tests/e2e/watch-system.spec.js yakınlaştırma testi | Gerçek cihaz pinch-zoom testi |
| MGRS ve GPS koordinatları ayrı alanlarda saklansın. | Kısmi | watchSites.mgrs, gpsLatitude, gpsLongitude; E2E testi | Güncel CI sonucu bekleniyor |
| Simge oranı ve saydamlığı korunsun. | Kısmi | src/styles.css .watch-marker-icon; PNG RGBA metadata; E2E canvas alfa testi | Görsel kabul iPhone'da ayrıca yapılmalı |
| Personel haritasında iç/dış işaretler birlikte görünsün; kontrol edilmemiş soluk, kontrol edilmiş canlı olsun. | Kısmi | staffWatchView; .staff-watch-marker.unchecked/.checked; E2E | Güncel CI sonucu bekleniyor |
| Eski hatalı harita seçimi kullanıcı verisi silinmeden düzelsin. | Kısmi | seedDemo mevcut seed-v4 dalı; barracks harita alanları sabitlenir; maps IndexedDB kayıtları silinmez; E2E migrasyon testi | Güncel CI sonucu bekleniyor |
| İç/dış kuşak dosyaları service worker ile çevrimdışı önbelleğe alınsın. | Kısmi | sw.js devriye-phase3-v8 CORE | Güncel CI sonucu bekleniyor |

### Veri koruma yaklaşımı

- maps deposundaki eski yerel PNG/blob kayıtları silinmez.
- Uygulama harita görüntüsü için artık maps deposundaki iç/dış dosyalarını okumaz; her kışlanın map alanındaki depo PNG'sini kullanır.
- Eski innerMap ve outerMap seçimleri varsayılan kışla haritasına eşitlenir. Noktaların x/y, MGRS, GPS, kayıt ve görev verileri değiştirilmez.
- Yeni harita veya koordinat verisi depoya, örnek veriye ya da harici servise gönderilmez.

### Bu düzeltmenin açık sınırları

- Gerçek iPhone Safari üzerinde pinch-zoom, simge yerleşimi ve GPS davranışı fiziksel cihazda henüz doğrulanmadı.
- CI ekran görüntüleri Chromium 390 px emülasyonudur; kullanıcı tarafından sağlanan referans görsellerle son görsel kabul karşılaştırması ayrıca yapılmalıdır.


## 29.12.2026 — Harita/işaret rol ayrımı ve entegrasyon denetimi

- [x] `harita.PNG`, `harita2.PNG`, `harita3.PNG` kışla varsayılan haritalarıdır.
- [x] `içkuşak.PNG` yalnız iç nöbet noktası simgesi; `dışkuşak.PNG` yalnız dış nöbet noktası simgesidir.
- [x] Tek kışla haritası üzerinde iç ve dış işaretler aynı koordinat düzleminde gösterilir.
- [x] İşaretler PNG olarak bindirilir; doğal oran ve alpha korunur, kontrol edilmemiş işaret yalnız opacity ile soluklaştırılır.
- [x] Kullanıcı harita yükleme arayüzü kaldırılmıştır; mevcut IndexedDB maps kayıtları silinmez.
- [x] Eski kışla harita alanları seed/migration sırasında varsayılan harita dosyalarına normalize edilir; kullanıcı kayıtları korunur.
- [x] Yüzde x/y koordinatları ve GPS enlem/boylamı ayrı alanlarda tutulur.
- [x] E2E kabul testi: her kışlada iki iç ve iki dış nokta, yenileme, yakınlaştırma ve ekran görüntüsü üretimi tanımlandı.
- [ ] CI ve tarayıcı testi sonucu bekleniyor; test çalıştırılmadan başarı iddia edilmez.
