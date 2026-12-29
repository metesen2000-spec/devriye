# Devriye — Saha Denetimi, Devriye ve Nöbet Yönetimi

Türkçe, mobil öncelikli PWA demo uygulaması. Tasarım dili koyu lacivert/siyah zemin, amber vurgu ve büyük dokunma alanlarıdır. Örnek kurum, 3 demo kışla, 4 bina ve 6 saha personeli ilk açılışta IndexedDB'ye yüklenir.

## Uygulanan kapsam

### Yönetici
- Ana sayfa: açık/gecikmiş sorunlar ve son 7 gündeki kaçırılan görevler.
- Sorun yönetimi: atama, İşleniyor, Çözüldü, Doğrulandı; ret gerekçesiyle İşleniyor durumuna dönüş; çözüm fotoğrafı.
- Kayıtlar: cevaplar, fotoğraflar, dolduran, zaman ve form sürümü; yazdır/PDF, bulgu açma ve yerel paylaşım.
- Ekip: kişi, tamamlandı/bekliyor/kaçırıldı sayacı ve görev ilerlemesi.
- Binalar: üç kışla haritası, kontrol noktası ekleme/taşıma/silme, 10 m MGRS ve yazdırılabilir QR.
- Nöbet Sistemi: kışla ve iç/dış kuşak seçimi; PNG harita yükleme; harita üzerinde nöbet yeri ekleme, taşıma, adlandırma, silme ve MGRS düzenleme.
- Aylık devriye planı: personele rota, tarih ve saat aralığıyla görev atama ve düzenleme.

### Saha personeli
- Bugün, Form Doldur, Devriye, Sorunlar ve Hesabım ekranları.
- QR kamera okuma, elle kod girişi ve destekleyen cihazlarda NFC NDEF okuma/yazma.
- MGRS 10 m karesinde GPS doğrulaması; hata payı yüksekse açık elle teyit, kare dışındaysa ret.
- Nokta okuma yöntemi, saat, koordinat ve GPS hata payının yerel kaydı.
- Form zorunlulukları, ağırlıklı skor, tetikleyici cevaplardan otomatik sorun oluşturma ve fotoğraf damgası.
- Olay tutanağı ve nöbet yeri eksiklik bildirimi.
- Nöbet haritası, otomatik GPS işaretleme ve kontrol yöntemi kaydı.
- Form ekranında cihazda saklanan açık/koyu tema tercihi.

## Çalıştırma ve test

Node.js 22 ve npm gerekir:

1. `npm install`
2. `npx playwright install chromium`
3. `npm run test`

Yerel statik sunucu: `python3 -m http.server 4173`

Testler:
- `tests/smoke.mjs`: statik dosya, manifest, varlık ve temel kod envanteri.
- `tests/*.test.mjs`: MGRS, NDEF, zorunlu form, skor, görev zaman penceresi ve sorun durum geçişi birim testleri.
- `tests/e2e/`: iki rol, form, fotoğraf, QR/NFC, nöbet haritası, aylık görev, sorun ve kayıt akışları; 390 px Chromium görünümü ve ekran görüntüleri.

## Veri ve güvenlik sınırları

- Kışla haritaları depodaki `harita.PNG`, `harita2.PNG`, `harita3.PNG` dosyalarından seçilir; iç/dış nöbet PNG'leri yalnızca şeffaf işaret simgeleridir.
- Nöbet noktalarının harita üzerindeki konumu yüzde koordinatlarıyla IndexedDB'de tutulur. GPS enlem/boylamı ayrı alanlardır. Eski harita yükleme kayıtları silinmez; varsayılan harita seçimini değiştirmez.
- Depodaki harita görselleri temsili demo varlıklarıdır; gerçek tesis haritası veya operasyonel koordinat eklenmemelidir.
- `içkuşak.PNG` ve `dışkuşak.PNG` hiçbir koşulda arka plan haritası olarak kullanılmaz.
- Rol seçimi demo amaçlıdır; gerçek kimlik doğrulaması ve sunucu tarafı yetki denetimi henüz yoktur.
- iPhone Safari Web NFC desteklemez; QR ve elle kod girişi alternatifleri bulunur. NFC, destekleyen güvenli bağlamlı cihazlarda NDEF ile çalışır.
- Bu aşama Supabase veya cihazlar arası eşitleme sağlamaz. Aşama 5 için şema, RLS ve eşitleme kurulumu ayrıca hazırlanacaktır.
- AI fotoğraf analizi veya istemciye gizli API anahtarı eklenmemiştir.

## Henüz fiziksel cihazda doğrulanmayanlar

Gerçek iPhone Safari, gerçek Android NFC kartları, fiziksel GPS hata payı ve uçak modunda cihazlar arası/uzun süreli saha testi GitHub Actions Chromium ortamında doğrulanamaz. Bu testler saha kabulünde ayrıca yapılmalıdır.
