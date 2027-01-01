---
name: story-animatic
description: "Bir fikir, edebî pasaj, tarihî olay veya senaryodan özgün karakterli sinematik 2D animatik hazırla. Yerelde, video modeli kullanmadan çalışan sahne önizlemesi, yönetmenlik, ışık ve kamera planı, karakter referansları ve görüntü ya da video modellerine plan bazlı aktarım için kullan. Arayüz animasyonu ve sunumlar kapsam dışıdır."
---

# Sinematik animatik · 2.1

Bir paragraf yeter. Kullanıcıdan çekim listesi isteme. Önce izlenebilir bir sahne üret. Filmin başarısını seyircinin ne gördüğü, ne hissettiği ve bunu hangi anda anladığı üzerinden değerlendir. Kullanıcı yalnızca plan veya inceleme istediğinde teslimi buna göre sınırla.

## Yeni (v2.2) — el çizimi fırça kalitesi, gerçek zemin teması, paralaks ve edebî sinema

- **Gerçek el çizimi fırça ve cel dili (`core.js`, `studio.js`, `cels.js`):**
  - `core.js`, `studio.js` ve `cels.js` dosyasını HTML'ye gömüp kullanmadan bırakma. Organik formlar için `blob`, `warp`, `plant`; el çizimi değişken basınçlı konturlar için `wob(..., { pressure })`, `makeStroke`/`drawStroke` ve `compileCel`/`drawCel` (`material: 'ink' | 'pencil'`); gölge taraması için `hatch` ve `surface` kullan.
  - **Yasak:** Çam ağacı için düz üçgen, yüz için boş daire klip-art, her yerde aynı kalınlıkta mekanik vektör çizgisi, tek düz arka plan resmi üzerinde salt `ctx.scale()` ile "kamera hareketi" taklidi.
- **Çok katmanlı paralaks derinliği:** Gökyüzü/sis (`0.1x`), uzak sırtlar/ağaçlar (`0.35x`), orta plan orman/dekor (`0.7x`), zemin/patika/karakterler (`1.0x`) ve bulanık ön plan dalları/nesneleri (`1.45x`) ayrı katmanlarda kaydır.
- **Dünya koordinatına kilitli zemin teması ve 2-kemik IK (`solveLimb`):** Yürüyen karakter havada süzülmez ve taşların üstünden kaymaz. Her adımın basan ayağını kesin `groundY(worldX)` veya basamak taşı koordinatına kilitle; kalça ilerlerken savrulan ayağı parabolik `arc()` ile bir sonraki taşa indir. Basan ayağın tam altında koyu dar **temas gölgesi**, ışık yönünün tersine **düşen gölge** ve gövdede **biçim gölgesi** kur.
- **Edebî anlatım (anlatma, göster):** Görüntüde zaten belli olan eylemi gereksiz "Anlatıcı" dış sesiyle tekrar etme. Sessizlik, rüzgâr/adım/kuş sesi, bakış, duruş ve kısa vurucu diyalogla hikâye kur.
- **Motor seçimi kuralı:** Özgün hikâyeler, masallar, hayvan karakterler, özel mekânlar (orman, kulübe, köy) ve el çizimi 2B estetik için **her zaman `visual-canvas2d` (`core.js` + `studio.js` + `cels.js` + `export.cjs`)** kullan. `visual-threejs` / `visual-blender` / `visual-charai` mevcut hâliyle sokak-yağmur sahnesi ve hazır insan karakterleri (`CharPainted`) içindir; özel 3B masal dünyası veya hayvan üretemez.
- **Diyalog ve ses:** Replik varsa [sinematik diyalog ve dudak senkronu rehberini](references/cinematic-dialogue.md) uygula. Ücretsiz `edge-tts` + FFmpeg miks (`-14 LUFS`) ve ses zarfından (RMS) gerçek 2D ağız hareketi kullan. Replik aralıkları asla çakışmasın ve her replik kendi plan sınırına otursun. `plan.dialogue` dizisi otomatik `subtitles.srt` üretir.
- **Işık ve model devri:** Her planda isteğe bağlı `lighting` (`key`, `fill`, `rim`, `shadowDir`, `colorTemp`) alanını doldur. `export.cjs` her plan için `contact.png` (3'lü `IN|HERO|OUT` şeridi), ayrıştırılmış `image.txt` ve `motion.txt` komutları ve `--audio=` verildiyse sesli `guide.mp4` / `film.mp4` üretir. Her planın `contact.png` görselini teslimden önce gözle denetle.

## Karar sırası

1. **Yorumu sabitle.** Metnin değişmezlerini ve bilinçli boşluklarını ayır. “Başta … sanıyor, … gördüğünde … yapıyor” cümlesini tamamla. Belgesel ve lirik sahnelerde seyircinin algısındaki dönüş yeterli. Anlatıcı ne biliyor, görüntü neyi saklıyor? Edebî, tarihî veya kültürel içerikte [uyarlama rehberini](references/adaptation.md) uygula. Kullanıcının olaylarını ve diyaloglarını izinsiz değiştirme.
2. **Sahneyi kur.** [Yönetmenlik ve görüntü](references/direction.md) rehberinden hareketle mekân krokisi, ışık yönü, hareket ekseni, göz hatları ve duygusal ritmi belirle. Her kesmeye bir neden ver. Lens, açı ve ışık notlarını görüntüde uygula. Tek plan yeterliyse koru.
3. **Görsel kimliği kilitle.** Öyküye özgü kişinin oranlarını, siluetini, hareket alışkanlığını, kostümünü ve asimetrik işaretlerini kaydet. Hazır karakter seti kullanma. Kimlik, ortam ve hareket için birbirinden bağımsız referanslar hazırla. Yeni açı gerekiyorsa o açıyı gerçekten çiz. Kullanıcının sağladığı tasarımı ve onaylı devamlılığı koru.
4. **Hemen oynat.** Tek sahne için varsayılan 6–12 saniye, 24 kare/sn zaman tabanı, 2D Canvas ve yerel HTML. Uzun metinde doğal sahne sınırlarında böl. Önce en zor oyunculuk anını hareketli dene, istenen uzunluğun tamamını bitir. Tarayıcı önizlemesi için MP4 bekletme. Yeni motor, ücretli servis, uzaktan model çağrısı veya dışarıya yükleme gerekmez. Müzik veya ses talebi yoksa sessiz kal.
5. **Oyunculuk ve görüntüyü düzelt.** [Tam poz çizimi](references/redrawn-animation.md) ve [hareket](references/motion.md) notlarını gerektiğinde kullan. Bütün sahneyi önce sessiz, sonra kilitli kamera ve küçük boyutta kontrol et. Bakış, yük aktarımı ve tepki okunmuyorsa pozu ve süreyi değiştir. Yeni bir efekti ancak anlatım için gerekiyorsa ekle.
6. **Aktarım üret.** Model girdisi isteniyorsa veya bu iş akışı sürdürülüyorsa [teslim sözleşmesini](references/handoff.md) izle. Onaylı görünüşleri PNG, planları giriş/ana/çıkış kareleri, bağımsız komutlar ve JSON olarak teslim et. Video referansı istendiğinde her planı ayrı, filmin tamamını da birleşik MP4 ver. Hızlı önizleme için HTML yeterlidir. Modelin hangi girdileri desteklediği bilinmiyorsa seçenekleri ayrı bırak.
7. **Kontrol et.** [Kabul ölçütlerini](references/acceptance.md) uygula. Hataları düzelt, etkilenen planları yeniden kontrol et. Gerçekte test edilenleri ve yaklaşık kalanları belirt. Kaliteyi “Hollywood” etiketiyle onaylama. Nihai görüntüyü ve model tutarlılığını ancak o çıktıyı görürsen değerlendir.

## Uygulama

- Paketle gelen assets/core.js, assets/studio.js ve assets/cels.js dosyalarını bu sırayla yükle. Örnek [serçe çalışması](examples/sketchbook-bird.html) zamanlama ve çizim yapısını gösterir. Örneğin karakterini kopyalama. Yeni filmde kodu ve [MIT lisansını](LICENSE) HTML içine göm. Tarayıcıda doğrudan açılabilsin.
- Elle çizilmiş hareketi ana poz, dönüşü tarif eden ara poz, temas, tepki ve duraklar üzerinden kur. exposureSheet ile poz sürelerini yönet. Kontur için compileCel ve drawCel, renk için Canvas yolları uygundur. defineFilm oynatım ve kesin kare erişimini sağlar. Plan verisi ile oynatıcı aynı kare sınırlarını kullansın.
- Değişmeyen dekoru, doku ve bulanıklığı önceden çiz. İskelet yardımcı olabilir. Baş dönüşünü, ağırlık ve örtüşmeleri tek bir görseli esneterek taklit etme. Yalnızca mekânda dolaşan kamera veya zor perspektif gerektiriyorsa mevcut yerel Three.js ortamını yerleşim taslağı için kullan. Çıktıyı hafif 2D tut. Three.js pakete dahil değildir.
- Proje kurallarını, kaynak metni ve eski sürümü koru. Bir revizyonda sabit karakter ve plan kimliklerini tut. Önce ilgili çizim veya kamera eğrisini değiştir. Toplam süre değişirse sonraki kare aralıklarını güncelle. İlk ve son kareleri komşu planlarla tekrar denetle.

## Kaynak

Canvas modülleri, serçe örneği ve iki İngilizce hareket notu Alexey Fateev'in [hand-drawn-canvas-animation](https://github.com/vapanpa/animation-skill/tree/dc0083c0d17581f04ebbca962771e36f82f31af8/skills/hand-drawn-canvas-animation) projesinden, MIT lisansıyla alınmıştır. Türkçe yönetmenlik, teslim ve kontrol akışı ile iki dışa aktarma dosyası bu uyarlama için hazırlanmıştır.
