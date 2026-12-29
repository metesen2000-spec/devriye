# DENETIM — Harita ve nöbet işaretleri

## Görsel envanteri (main)

| Dosya | Görsel rolü | Kullanım |
|---|---|---|
| `harita.PNG` | Kışla 1 varsayılan haritası | Arka plan haritası |
| `harita2.PNG` | Kışla 2 varsayılan haritası | Arka plan haritası |
| `harita3.PNG` | Kışla 3 varsayılan haritası | Arka plan haritası |
| `içkuşak.PNG` | İç nöbet kulübesi işareti | Yalnızca iç nöbet noktası simgesi |
| `dışkuşak.PNG` | Dış çevre nöbet işareti | Yalnızca dış nöbet noktası simgesi |
| `Arkaplan.PNG` | Uygulama arayüz arka planı | Giriş/uygulama görseli |
| `Devriyetuşu.PNG` | Devriye başlatma görseli | Giriş ekranı |
| `Admin.PNG` | Yönetici görseli | Arayüz varlığı |
| `icon.png.PNG` | Uygulama simgesi | PWA ikonu |

Üç `harita*.PNG` dosyası görsel olarak incelendi; kışla/tesis yerleşimi gösteren geniş harita görselleridir. İki kuşak PNG'si görsel olarak incelendi; şeffaf arka planlı, mavi/kırmızı nöbet kulübesi işaretleridir. Kuşak görselleri harita veya arka plan olarak kullanılmamalıdır.

## Uygulama denetimi

- [x] Kışla kimliğine göre `harita.PNG`, `harita2.PNG`, `harita3.PNG` eşlemesi.
- [x] Yönetici haritasında aynı kışla haritasının zemin olarak kullanılması.
- [x] İç/dış sekmesine göre doğru PNG işaretinin harita üzerine bindirilmesi.
- [x] Birden fazla iç ve dış noktanın ayrı listelerde saklanması.
- [x] Nokta konumlarının harita alanına göre yüzde (`x`, `y`) olarak saklanması.
- [x] Var olan nokta verilerinin `normalizeBarracks` ile korunarak normalize edilmesi; eksik ad/kod/kimlik alanlarının tamamlanması.
- [x] GPS enlem-boylamının `gps` alanında, harita yüzdesinden ayrı saklanması.
- [x] Yönetici ekranında nokta ekleme, sürükleme, adlandırma, GPS düzenleme ve silme.
- [x] Personel ekranında kontrol edilmemiş işaretin soluk, kontrol sonrası canlı görünmesi.
- [x] İşaret görselinin doğal en-boy oranı ve PNG şeffaflığının korunması.
- [x] Harita yakınlaştırmasının harita ve işaretleri birlikte ölçeklemesi.
- [x] Smoke test dosyasına harita/işaret eşlemesi ve yüzde/GPS alanları için regresyon kontrolleri eklendi.

## Doğrulama durumu

- [x] GitHub Actions smoke test başarılı: run #361, commit dd47a42 (29 Aralık 2026). JavaScript sözdizimi, PWA manifesti, PNG varlıkları ve harita/işaret regresyon kontrolleri geçti.
- Gerçek tarayıcıda her kışlaya 2 iç + 2 dış nokta ekleme, yenileme sonrası konum kontrolü ve yakınlaştırma testi henüz icra edilmedi.
- Gerçek uygulama ekran görüntüleri bu oturumda alınmadı. Bu nedenle testin tamamlandığı veya ekran görüntüsü üretildiği iddia edilmemektedir.
- Mevcut kullanıcı verisini silen bir işlem yapılmadı. Harita kaynağı uygulama kodunda sabit kışla eşlemesidir; eski kayıtlar korunur.

## Sonraki işlem

1. `node tests/smoke.mjs` çalıştır.
2. Tarayıcıda k1, k2 ve k3 için ayrı ayrı 2 iç + 2 dış işaret ekle.
3. Sayfayı yenile; koordinatların ve GPS alanlarının korunduğunu kontrol et.
4. Yönetici yakınlaştırmasını 1.0 → 2.5 → 1.0 aralığında dene; işaretlerin harita üzerindeki göreli yerini doğrula.
5. Personel ekranında her işareti kontrol et; soluk → canlı görünümünü doğrula.
6. Test ekran görüntülerini bu dosyaya ekle veya ilgili test kanıtlarıyla birlikte kaydet.
