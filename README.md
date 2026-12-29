# Devriye Kontrol Sistemi

Mobil öncelikli, tarayıcı tabanlı devriye kontrol prototipi. GitHub Pages üzerinde statik PWA olarak çalışır.

## Mevcut işlevler

- Devriye başlangıç ekranı ve personel giriş formu
- Kışla 1, 2 ve 3 için sırasıyla `harita.PNG`, `harita2.PNG`, `harita3.PNG` varsayılan haritaları
- `içkuşak.PNG` ve `dışkuşak.PNG` yalnızca iç/dış nöbet yeri işaret görselleridir; harita olarak kullanılmaz
- Harita üzerinde birden çok iç/dış nöbet noktası ekleme, adlandırma, düzenleme, silme ve sürükleyerek konumlandırma
- Yüzde tabanlı harita konumu, yakınlaştırmada koordinat dönüşümü ve ayrı GPS enlem/boylam alanları
- Personel ekranında kontrol edilmemiş işaretlerin soluk, kontrol edilmiş işaretlerin canlı gösterimi
- Devriye başlatma, kontrol noktası işaretleme, tamamlama ve iptal
- Geçmiş devriye kayıtlarını ve kontrol zamanlarını görüntüleme
- İsteğe bağlı GPS konum kaydı
- Aynı tarayıcıdaki sekmeler arasında yerel kayıt güncellemesi

## Çalıştırma

Uygulama statik dosyalardan oluşur. `index.html` dosyasını HTTPS üzerinden sunan bir statik barındırma ortamında yayınlayın. PWA kurulumu için `manifest.webmanifest` ve ikon dosyası birlikte tutulmalıdır.

## Veri saklama sınırı

Bu sürüm devriye, personel oturumu ve kışla noktalarını kullanıcının tarayıcısındaki `localStorage` alanında saklar. Kayıtlar başka cihazlara veya personele otomatik aktarılmaz. Tarayıcı verilerinin temizlenmesi kayıt kaybına neden olabilir. Aynı cihazdaki sekmeler arası eşitleme, merkezi sunucu senkronizasyonu değildir.

## Güvenlik ve kullanım sınırı

**Bu sürüm gerçek birlik operasyonlarında veya hassas personel/tesis verileriyle kullanılmaya hazır değildir.**

- Yönetici doğrulaması istemci tarafındadır; güvenli kimlik doğrulama veya yetkilendirme sağlamaz.
- Tarayıcıda saklanan veriler cihaz erişimi olan kişilerce incelenebilir veya değiştirilebilir.
- Depo herkese açık olduğu sürece depo içindeki harita ve görseller herkes tarafından indirilebilir.
- Gerçek kullanım öncesinde depo ve yayın erişimi kurum politikasına uygun biçimde sınırlandırılmalı; sunucu taraflı kimlik doğrulama, rol tabanlı erişim, merkezi veri tabanı, denetim kayıtları, yedekleme ve güvenli dağıtım altyapısı kurulmalıdır.

## Otomatik kontroller

Her `main` değişikliğinde GitHub Actions, JavaScript sözdizimini, PWA manifestini, gerekli görsel dosyalarını ve temel arayüz işaretleyicilerini doğrular.
