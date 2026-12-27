# Devriye Kontrol Demo

GitHub Pages üzerinde çalışan, mobil öncelikli ve çevrimdışı yerel kayıt demosu.

## Özellikler
- Nöbet yeri ekleme, düzenleme ve silme (ad/açıklama; koordinat veya GPS yok).
- Aylık çizelge, gün görünümü, birden fazla nokta ve gece yarısını aşan vardiya hesabı.
- Gerekçesi zorunlu elle kontrol kaydı; aynı plan/nokta için mükerrer kayıt engeli.
- Eksiklik bildirimi, önem seviyesi, fotoğraf ve açık/kapalı durumu.
- Günlük/aylık tarih aralığı raporu, CSV, yazdırma, JSON yedek alma ve geri yükleme.
- IndexedDB yerel depolama, PWA manifest ve service worker çevrimdışı kabuğu.

## Veri ve güvenlik
- Uygulama GPS API'sini çağırmaz, konum izni istemez ve verileri ağ üzerinden göndermez.
- Kayıtlar yalnızca kullanılan tarayıcı/cihazdaki IndexedDB içinde saklanır; cihazlar arasında senkronizasyon yoktur.
- Tarayıcı verileri silinmeden önce JSON yedeği alınmalıdır.
- Yalnızca kurgusal demo kayıtları kullanın. Gerçek personel, tesis, nöbet yeri veya koordinat verisi girmeyin.
- GitHub Pages statik barındırmadır; arka uç/API/kimlik doğrulama sağlamaz.

## Telefona yükleme
1. Uygulamayı Safari veya Chrome'da açın.
2. iPhone: Paylaş > Ana Ekrana Ekle. Android: Tarayıcı menüsü > Uygulamayı yükle / Ana ekrana ekle.
3. İlk açılışta çevrimiçi olun; service worker kurulduktan sonra çevrimdışı açılışı deneyin.
4. Verileri düzenli olarak Raporlar > JSON yedeği al ile dışa aktarın.
