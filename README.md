# Devriye Kontrol Sistemi

Tek sayfalık demo uygulaması.

- Yönetici PIN: `2468`
- Veriler tarayıcı `localStorage` alanında saklanır.
- Demo alanları, kullanıcı atamaları ve kontrol noktaları yalnızca kurgusal koordinatlarla yönetilir.
- Gerçek tesis, personel veya nöbet noktası verisi içermez.
- Harita altlığı hiçbir harita sağlayıcısından alınmaz.
- Harita altlığı `harita.png` dosyasından yerel olarak gösterilir.
- Sunucu tarafı nöbet doğrulamaları SQLite veritabanında tutulur: `node server.js`
- Nöbet yerleri ortak ve kalıcı olarak SQLite'da tutulur; tüm kullanıcılar haritada ortak yerleri görür.
- İç nöbet simgesi `İçkuşak.png`, dış nöbet simgesi `Dışkuşak.png` dosyasından yüklenir.
- Yöneticiye ayrı `Nöbet Yeri Ekle` sekmesi eklenmiştir; görsel harita üzerinde simgeyi sürükleyip kaydedebilir.
- Kullanıcı turu, kurgusal konum ve temsili rota ile nöbet yerlerini sırayla tamamlar.
- Olay bildirimleri kullanıcı tarafından oluşturulur, yönetici tarafından filtrelenebilir ve durum/not bilgisiyle güncellenebilir.
- Admin PIN varsayılanı yalnızca geliştirme ortamı içindir; production'da `DEVRIYE_ADMIN_PIN` ortam değişkeni ile belirlenmelidir.
- Başlatma: `npm install && npm start`