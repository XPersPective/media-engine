# Yerel film ve model girdileri

## Hızlı önizleme

İlk oynatıcıyı tek HTML dosyasında çalıştır. Rol dağılımı şöyledir.

- Ajan yorumlar, tasarlar, çizer, kamera ve oyunculuğu yönetir. Paket çizim ve zamanlama yardımcıları içerir. Dışa aktarıcı senaryo yazmaz.
- Canvas, hazır film kodunu tarayıcıda oynatır. HTML'de kalıcı olarak erişilen tek bir canvas kullan, kimliği c olsun. Destek dosyalarını ve MIT bildirimini içine al. Kullanıcı basitçe dosyayı açabilsin.
- Film dizisi ve kare seçimi mutlak zamana bağlıdır. Çekim i için başlangıç kare numarası dahildir, bitiş hariçtir. Son çizim end−1, süre (end−start)/fps. Tamsayı karelerde çalış. Her noktaya doğrudan atlanabilsin. Özellikle ?still parametresinde otomatik oynatmayı devre dışı bırak.
- defineFilm ile dışa aktarıcının beklediği window.__ready, __fps, __NDRAW ve __drawFrame(i) sağlanır. Kare boyutu için sonuçta oluşan canvas.width ve canvas.height değerlerini kontrol et. Özel oynatıcı bu kancaları ayrıca sunabilir. __drawFrame her kareyi aynı çağrıda bitirmeli. Fontlar, resimler ve dokular hazır olmadan __ready verme.

## Makineye okunabilir plan

[Geçerli küçük örneği](example-plan.json) değiştirip window.PREVIZ nesnesine ata. Tek kaynak kullan. Bir plan bölünürse kareleri, hikâye ipuçlarını ve çıktıları aynı kayıttan güncelle. Kaynak metinden doğrudan script etiketi üretme. JSON serileştirirken küçüktür işaretini güvenli biçimde kaçır.

Zorunlu alanlar şunlardır.

- version 2, title, fps (12 veya 24), frames, width ve height (çift tamsayı), source, intent, axis, style, avoid, refs ve shots.
- refs içinde id, title, role ve prompt bulunur. role için identity, setting, prop veya expression kullan. window.__ref(id) ilgili çizimi boş bir yüzeye çizip PNG veri URL'si döndürsün. Referans çizimi filmin zamanını ve rasgele tohumunu değiştirmesin.
- shots içinde id, start, hero, end, title, intent, camera, light, image, motion, continuity ve refs bulunur. camera nesnesi lensMm, scale, angle, move ve focus içerir. hero en güçlü oyunculuk karesidir. refs yalnızca tanımlı kimliklerin listesidir. Plan ve referans id değerlerinde ASCII harf, rakam, alt çizgi ve tire kullan.
- İsteğe bağlı direction alanında açı, hareket, netlik, ışık ve süreklilik kararlarını model komutunun dilinde birleştir. Bu alan dışa aktarım sırasında Türkçe teknik notların yerine komutlara eklenir. Görsel komutu tek bir anı, hareket komutu yalnızca o plandaki değişimi tarif etsin. Kullanıcı dili Türkçe kalabilir.
- İsteğe bağlı adaptation kayıtları ile tarihî dayanaklar ve yorumları, blocking ile dünya koordinatlarını, soundCues ile ses olaylarının zamanlarını kaydet. Bu ek alanlar manifestte korunur. Bunlar üretime gönderilecek komutların parçası değildir.

## Üretim

Önce ortamda Node, puppeteer-core, Chrome veya Edge bulunup bulunmadığını denetle. Test edilen sürümler Node 24 ve puppeteer-core 26.3.0. Gerekirse bağımlılığı proje içindeki geçici araç dizininde npm install --ignore-scripts --no-audit --no-fund puppeteer-core@26.3.0 ile edin. PREVIZ_PUPPETEER ortam değişkenine puppeteer-core klasörünün mutlak yolunu ver. Modül zaten çözümlenebiliyorsa gerekmez. Farklı bir tarayıcı yolu için CHROME_PATH kullanılabilir. Yalnızca video modunda FFmpeg ve ffprobe PATH içinde olmalı.

Kendi oluşturduğun güvenilir, yerel HTML ile çalış. Mevcut paketin üzerine yazma. Çıktı dizininin henüz oluşturulmamış olması gerekir. Komutları bu skill klasöründen çalıştır.

```sh
node adapters/visual-canvas2d/export.cjs film.html --skills=onay.json teslim-kareler
node adapters/visual-canvas2d/export.cjs film.html --skills=onay.json teslim-video --video
```

İlk komut yalnız kare ve plan paketi çıkarır. İkincisi aynı dosyalara ek olarak her plan için sessiz H.264 guide.mp4 ve birleşik film.mp4 üretir. Dışa aktarıcı tarayıcıyı ağsız çalıştırır. Video üretimini ayrı süreçte tut. Kullanıcı yalnız izlemek istiyorsa dışa aktarım beklemeden HTML'yi aç.

- index.html yerel inceleme sayfasıdır. Dosyaları klasörleriyle birlikte ZIP'e koy. film.html bağımsızdır.
- refs içindeki PNG dosyalarını tek tek, metinlerini ayrı ver. Nötr ışıkta, etiketsiz ve tüm gerekli sınırları görünür çiz. Tam boy ve yakın yüz ayrıdır. Saydamlık kabul edilmiyorsa hedef için ayrıca düz tek renk zeminli kopya verebilirsin. Dekor için karakter ve geçici efektleri kaldır.
- Her plan klasöründeki in.png, hero.png ve out.png çekim için referanstır. image.txt görünüş, motion.txt hareket, plan.json çekim kaydıdır. manifest.json tüm filmi sıralar. Komutları hedef modele göre uyarlarken filmde kararlaştırılan süre, yön ve değişmezleri koru.

## Büyük modellere aktarım sırası

1. Önce kimlik PNG'sini ve karakter tarifini görüntü modeline ver. Onaylanan yeni kimlikleri ayrı sürüm olarak sakla. Stil değişebilir. Baş-gövde oranı, yüz işaretleri, renk dağılımı, kıyafet ve yön listesi sabit kalır.
2. Görüntü modelinde sahne için onaylı karakter, temiz dekor, kadraj karesi ve image.txt kullan. Birden çok referansı desteklemiyorsa her aşama için en güçlü tek birleşik kareyi seç. Modelin aynı girdiyi farklı rollerde anlayacağını varsayma.
3. Video modeline planları ayrı ver. Tek görselde onaylanan başlangıç karesi, iki görselde başlangıç ve bitiş, hareket referansında ilgili guide.mp4 kullan. hero.png ara hedefi aktarır veya kalite karşılaştırmasında kalır. Tek kareli modele üç kareyi kolaj olarak gönderme. Tüm filmi çok kesmeli bir komutla yeniden üretme.
4. Hareketi motion.txt ile tarif et. Kaynak süreyi kaydet. Model daha uzun bir süre gerektiriyorsa hareketi aynı tempoda tutacak giriş ve çıkış payları planla, sonra kurguda kırp. Model adı verilmediyse sabit çözünürlük, tohum, ses veya negatif komut desteği varsayma.
5. Dönen klibin ilk, ana ve son karelerini karşılaştır. Yüz değişmişse kimlik aşamasını, açı yanlışsa kadrajı, ağırlık kayıyorsa hareket referansını düzelt. Farklı kamera açılarında önceki planın son karesini sonraki planın ilk karesine zorla bağlama. Model çağrısı, ücret veya uzak yükleme bu yerel işlemin parçası değildir.
