# Devriye — Saha Denetimi ve Devriye Yönetimi

Mobil öncelikli, Türkçe PWA demo uygulaması. Tasarım dili koyu lacivert/siyah ve amber vurguludur.

## Aşama 1 kapsamı
- Yönetici ve saha personeli için ayrı demo görünümü ve beş öğeli alt menüler.
- Üç kışla haritası: harita.PNG, harita2.PNG ve harita3.PNG.
- İç/dış kuşak haritaları: içkuşak.PNG ve dışkuşak.PNG.
- Yönetici harita üzerinde nokta ekleyebilir, silebilir ve işaretleri sürükleyebilir.
- IndexedDB şeması sürümlüdür; örnek kullanıcı, görev, rota, form sürümü ve nokta kayıtları içerir.
- Ekran verisi DevriyeRepository katmanından okunur.
- Service worker uygulama kabuğu ve PNG görsellerini önbelleğe alır.
- Playwright Chromium E2E testi 390 x 844 görünümünde iki rolün ekranlarını açar ve ekran görüntüsü üretir.

## Çalıştırma
Node.js 22 ve npm gerekir:
1. npm install
2. npx playwright install chromium
3. npm run test

Yerel statik sunucu: python3 -m http.server 4173

## Demo ve güvenlik sınırları
Bu sürüm gerçek kimlik doğrulaması veya sunucu tarafı rol yetkilendirmesi sağlamaz. Rol seçimi yalnızca demo içindir. IndexedDB yalnızca kullanılan tarayıcı/cihaz içinde kayıt tutar. Cihazlar arasında ortak veri aktarımı sağlamaz.

NFC, QR okuma, MGRS/GPS doğrulaması, fotoğraf damgası, sorun iş akışı, analitik ve PDF sonraki aşamalarda uygulanacaktır. Demo verileri dışında gerçek kişi, tesis veya operasyonel konum bilgisi girmeyin. AI fotoğraf analizi bu kapsamda değildir.

## Test kapsamı
- Statik dosya/manifest/varlık doğrulaması: tests/smoke.mjs
- Rol ve ekran gezinmesi, 390 px taşma kontrolü, IndexedDB nokta kalıcılığı, ekran görüntüsü: tests/e2e/roles.spec.js
- Gerçek iPhone Safari, gerçek NFC donanımı, kamera/GPS izinleri ve saha uçak modu fiziksel cihaz testleri değildir.
