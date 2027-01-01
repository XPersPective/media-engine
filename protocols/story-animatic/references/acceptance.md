# Teslim kontrolü

Her satıra yalnız kanıtın varsa “geçti” yaz. Diğer durumları “düzeltildi”, “sınırlı” veya “denenmedi” diye ayır. Senaryo ve oynatıcı testleri birbirinin yerine geçmez.

| Kontrol | Nasıl sınanır | Hata halinde |
|---|---|---|
| Alt anlam | Sessiz küçük görüntüde önce ve sonra ne değiştiğini söyle. Edebî sahnede aynı anlamı gereksizce açıklayan ara yazı var mı? | Eylemi veya bekleme süresini değiştir. |
| Tarih | Görünen büyük nesneleri, yazıyı, giysiyi ve ışık kaynağını kanıt kaydıyla eşleştir. | Şüpheli ayrıntıyı düzelt, belirsiz bırak veya kadrajdan çıkar. |
| Siluet | İlk, ana ve son pozlara küçük boyda bak. Eklem örtüşmesi ve yön okunuyor mu? | Ana pozu yeniden çiz. |
| Ağırlık | Temas öncesi ve sonrası en az üçer ardışık kare ile normal hızı karşılaştır. | Pati, el ve nesne temasını dünya koordinatına kilitle. |
| Kurgu | Her kesmenin iki yanındaki görüntüyü karşılaştır. Aksiyon bir kez, doğru yönde ve doğru nesneyle gerçekleşiyor mu? | Eksen, süre, bakış, giriş konumu ve kesim anını düzelt. |
| Kamera | Hareketin bir sebebi var mı? Yükseklik değişince ufuk, büyüklük ve örtüşme de değişiyor mu? | Salt kırpmayı açı değişimi olarak bildirme. |
| Işık | Hareketli kaynak yaklaşırken çevre tepkisi var mı? Gölge temas ve uzaklığa uyuyor mu? | Kaynak koordinatı, maske ve yüzeyleri aynı zaman tabanına bağla. |
| Kimlik PNG | Düz açık ve koyu zeminde görüntüle. Tam boyda kuyruk, başlık, ayak ve parmakların etrafında boşluk olsun. Yüz planında amaçlı kesmeyi etikette bildir. | Kadrajı düzelt. Saydam arka planı ve kenarları kontrol et. |
| Hız | HTML'yi ağ kapalı aç. Önizleme ve MP4 kodlama sürelerini ayrı tut. | Statik katmanları bir kez çiz, sonra yeniden kullan. |
| Dosya | Tüm plan aralıklarını, PNG'leri, komutları, yerel bağlantıları ve ZIP'i denetle. Video istenirse ffprobe ile kare sayısını doğrula. | Hatalı plan ve bağımlı paketleri yeniden oluştur. |
| Model testi | Gerçekte çıktı alınmışsa kimliği, ışığı, süreyi ve teması karşılaştır. | Test edilmediyse uyumluluk garantisi verme. |

Kare ızgarası için __grid, hızlı geçişler için __strip, geri sarma için aynı kareyi araya farklı kare koyarak __drawFrame ile iki kez çiz. Sinematik dil için özellikle giriş ve çıkış karelerini yan yana incele. Çıktının teknik geçerliliği, sanatsal etkisini tek başına ölçmez.
