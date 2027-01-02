# Modelsiz animasyon araştırması · 2 Ocak 2027

Bu ek, ilk araştırma notlarındaki 41 kaydın tamamının yeniden doğrulandığı anlamına gelmez. Yeni aramalarda YouTube indeksinin açık yayın tarihi ve açıklaması bulunan 13 sonucu seçtim. Tam videoları izlediğimi veya konuşma dökümlerini okuduğumu iddia etmiyorum. Teknik kararlar açıklamalarla yerel kodun karşılaştırmasına dayanıyor. Bazı kaynaklar kod yazmak için model kullanıyor. Buradaki kapsam dış model gerektirmeden çalışan çizim, zamanlama, ses ve kontrol teknikleridir.

| Yayın | Konu | Değerlendirme ve karar | Hedef |
|---|---|---|---|
| 2026-12-22 | [Işığın yerel titreşimi](https://www.youtube.com/watch?v=YfZBKwt-16Y) | Deneme adayı. Yaş ve sönümü kaynağa bağlı tohumla üret, tüm plana parıltı uygulama. | cinematic.html · drawSky / fener |
| 2026-10-17 | [Geçmiş kareye bağlı iz](https://www.youtube.com/watch?v=bumVqRUOkbg) | Yerel önizlemede ilginç. Rastgele kareye doğrudan gidildiğinde önceki tampon kaybolur. İz örneklerini mutlak zamandan üretmeden alma. | cinematic.html · __drawFrame |
| 2026-10-12 | [Kodla hareketli grafik](https://www.youtube.com/watch?v=RSe268YFglA) | Örneklerin kapsamını plan öncesinde ayır. Kod üreten aracı dışarıda tut, iş şeması ve denetimi ortaklaştır. | studio/media.mjs · promptFor |
| 2026-10-27 | [WebGL önizleme ve çıktı](https://www.youtube.com/watch?v=1i7OHucym6c) | Önizleme ile hedef boyutu ayır. 4K iddiasını mevcut sahne sınırıyla karıştırma. Otomatik yükseltme yok. | core/stage.mjs · renderSettings |
| 2026-11-12 | [2D yürüyüş](https://www.youtube.com/watch?v=3ZN5ENbCNHg) | Destek ve boşta olan tarafı ayrı incele. Videonun açıklaması gerçek temas ölçümü sağlamıyor. Denetimi yerel koordinatla yap. | cinema.js · gaitBiped |
| 2026-11-03 | [Düşük çokgen yürüyüş](https://www.youtube.com/watch?v=99cFRq6HM2Q) | Okunur siluet ve iskelet önizlemesi yararlı. Nihai üslubun düşük çokgen olmasını gerektirmez. | cinema.js · drawHuman |
| 2026-10-04 | [Tohumlu geçişli çevre](https://www.youtube.com/watch?v=YsOCjkiqv9g) | Aynı tohumda katmanları kıyasla. Sahne kurulum sırası ve kamera geçişini ayrı incele. | cinematic.html · buildForestLayers |
| 2026-12-19 | [Prosedürel hareket düzenleme](https://www.youtube.com/watch?v=GAXkgxSdFsI) | Açıklama az teknik ayrıntı veriyor. Yöntem doğrulanana kadar yeni zorunlu kural çıkarmadım. | core/motion-review.mjs · inspectMotion |
| 2026-10-11 | [Kademeli tipografi ve zaman eğrisi](https://www.youtube.com/watch?v=hnvj84yfs68) | Başlıkta hiyerarşi ve okuma payı için uygun. İlave GSAP bağımlılığı eklenmedi. | protocols/media-video/SKILL.md · açıklayıcı video |
| 2026-10-31 | [2D kamera ana kareleri](https://www.youtube.com/watch?v=qf1PkYv83so) | Pan ve optik büyütmeyi ayır. Yakınlaşmayı yeni oyunculuk pozu sayma. | cinematic.html · __drawFrame |
| 2026-12-07 | [Blender becerisi ve eleştiri](https://www.youtube.com/watch?v=nux9Q-aciG8) | Bağımsız inceleme ve karşılaştırma ilkeleri gerçek depo metinleriyle kontrol edildi. Görsel üretim servisi kullanılmadı. | protocols/media-common/references/skill-audit.md |
| 2026-10-22 | [JavaScript ile kare üretimi ve MP4](https://www.youtube.com/watch?v=1remCBqt3Ck) | Gerçek dosyanın kare sayısını ve ardışık kare farkını doğrula. Yalnız kodun çalışması yeterli değil. | core/motion-review.mjs · motionReview |
| 2026-10-16 | [Sesli grafik üretimi](https://www.youtube.com/watch?v=T1qi9nGXt64) | Ses ve efektleri aynı olay çizelgesine bağla. Ücret ve hizmet iddiaları doğrulanmadığından benimsenmedi. | protocols/media-audio/SKILL.md · olay çizelgesi |

## Karşılaştırmalı depo bulguları

[Motion Canvas](https://github.com/motion-canvas/motion-canvas/blob/main/packages/docs/docs/getting-started/flow.mdx) sıralı ve eşzamanlı hareketleri düşünmek için yararlı. Kamera, poz ve ses olayları tek zaman çizelgesinden bağımsız okunabilmeli. [Tween.js](https://github.com/tweenjs/tween.js/blob/main/docs/user_guide.md) hareket eğrilerinin seçiminde referans. Her nesneye aynı yumuşatma eğrisini vermek yerine devam eden hızla başlayan planı duran plandan ayırmak gerekir. [Remotion becerisi](https://github.com/remotion-dev/agent-plugin/blob/main/skills/remotion-best-practices/remotion-markup/video-editing.md) ilişkili görsel, konuşma ve yazının birlikte kaydırılması için yararlı. [EBU](https://tech.ebu.ch/loudness/) program yüksekliğini tepe düzeyinden ayırdığı için ses denetiminde iki ölçüm de var.

Bu depoların paketleri kurulmadı. Yerel denemede mutlak kare aralıklarıyla P01–P06 için 426 çift tarandı. [85 becerinin taraması, kullanılan teknikler ve ölçüm tablosu](../../media-common/references/skill-audit.md) ayrı raporda. Sonraki deneylerde tek değişken değişmeli, özgün kaynakların teknik iddiaları çalıştırılmamışsa durum açık kalmalı.
