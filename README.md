# Devriye — Saha Denetimi ve Devriye Yönetimi

Mobil öncelikli, Türkçe PWA demo uygulaması. Tasarım dili koyu lacivert/siyah ve amber vurguludur.

## Aşama 1
- Yönetici ve saha personeli demo rolleri ve ekranları.
- Üç kışla haritası ve iç/dış kuşak PNG'leri.
- IndexedDB v2 veri katmanı, örnek görev/rota/form sürümü.
- PWA çevrimdışı uygulama kabuğu.

## Aşama 2
- Kontrol noktası MGRS 10 m hedef karesi ve GPS doğruluk denetimi.
- Personel sıralı rota doğrulaması; NFC (uyumlu Web NFC tarayıcısı), QR ve elle kod alternatifleri.
- QR kod üretme/yazdırma ve NFC NDEF text etiketi tanımlama.
- Form cevapları, zorunlu soru denetimi, fotoğraf damgası ve kayıt sürümü.
- Tetikleyici yanıttan otomatik sorun açılması.
- Olay tutanağı ve geçmiş kaydı.
- IndexedDB v3 atomik kayıt ve offline cache içinde yerel MGRS/QR kütüphaneleri.

## Çalıştırma
Node.js 22 ve npm gerekir:
1. npm install
2. npx playwright install chromium
3. npm test

Yerel statik sunucu: python3 -m http.server 4173

## Kamera / konum / NFC
- Kamera ve konum için HTTPS ve kullanıcı izni gerekir. İzin reddi uygulamada açık hata mesajıyla gösterilir.
- Web NFC NDEF desteği olan güvenli bağlamlardaki tarayıcılarda açılır. iOS Safari Web NFC sağlamaz; QR kodu iOS Kamera uygulamasıyla açılabilir veya nöbet yeri kodu elle girilebilir.
- MGRS kontrolü: yönetici 10 m MGRS hedef karesini tanımlar; personel GPS ölçümünün hata payı en çok 10 m ve dönüştürülen MGRS karesi hedefle aynı değilse okutma kabul edilmez.
- Fotoğraf damgası fotoğraf çekimi/yükleme esnasında tarih, saat, enlem/boylam, MGRS ve GPS hata payını fotoğrafa işler.

## Demo ve güvenlik sınırları
Bu sürüm gerçek kimlik doğrulaması veya sunucu tarafı rol yetkilendirmesi sağlamaz. IndexedDB kayıtları yalnızca aynı tarayıcı/cihazda bulunur; cihazlar arası eşitleme yoktur. Gerçek kişi, tesis, gerçek NFC tanımlayıcı veya operasyonel koordinat bu public depoya yazılmamalıdır. AI fotoğraf analizi eklenmemiştir.

## Test kapsamı
- Statik dosya/manifest/asset kontrolleri: tests/smoke.mjs
- MGRS hücre doğrulaması, NDEF metin, form zorunlu alanları, tetikleyici ve skor: tests/field-rules.mjs
- 390 px mobil ekran, roller, haritalar, IndexedDB kalıcılığı, çevrimdışı açılış ve saha kabul akışı: tests/e2e
- Fiziksel iPhone Safari, gerçek NFC etiketi ve saha GPS doğruluğu cihaz testleri ayrıca yapılmalıdır.
