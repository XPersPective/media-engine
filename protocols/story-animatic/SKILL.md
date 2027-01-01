---
name: story-animatic
description: "Bir fikir, edebî pasaj, tarihî olay veya senaryodan özgün karakterli, biyomekanik yürüyüşlü, dudak senkronlu, sinematik 2D/2.5D animatik hazırla. Yerelde, video modeli kullanmadan yüksek kaliteli yönetmenlik, ışık, kamera planı ve el çizimi fırça estetiği üretmek için kullan."
---

# Sinematik Animatik · v3.0 (Biyomekanik Yürüyüş · Fırça Estetiği · Kare Hassasiyetinde Dudak Senkronu)

Bir paragraf yeter. Kullanıcıdan çekim listesi isteme. Filmin başarısını **seyircinin o duyguyu yaşayıp hikâyenin içine girebilmesi** üzerinden değerlendir.

## 1. Sistem Zorunlulukları (Asla Atlanmaz!)

1. **Zorunlu Motor Yığınını Yükle (`engines/canvas2d/`):**
   Her Canvas 2D filminde şu 4 dosyayı bu sırayla göm/yükle:
   `core.js` → `studio.js` → `cels.js` → **`cinema.js`**
2. **Biyomekanik Yürüyüş Zorunluluğu (`Cinema.gaitBiped` / `Cinema.gaitStones` / `Cinema.gaitQuadruped`):**
   - **KESİN YASAK:** Kendi basit `sin()` / `arc()` makas-bacak yürüyüşünü yazmak, ayakları kaydırmak, dizleri abartılı karate hareketi gibi havaya kaldırmak, gövdeyi sopa gibi dimdik dondurmak.
   - **ZORUNLU:** Her yürüyen insan için `Cinema.gaitBiped({ worldX, originX, groundY, facing, scale, legLen, moving })` veya basamak taşları için `Cinema.gaitStones(stones, progress, { facing, scale, legLen })` kullan!
   - Bu motor otomatik olarak **0.61 basma oranı (duty cycle)**, **topuk teması (-19°) → düz basış (0°) → parmak ucu itişi (+48°) ayak yuvarlanması (`foot.angle`)**, **dünyaya kilitli sıfır kayma**, **çift frekanslı kalça salınımı (`pelvisBounce`)**, **öne gövde eğimi (`spineLean`)**, **karşıt kol salınımı (`nearArm`/`farArm`)**, **baş dengeleme (`headPitch`)** ve **pelerin/saç gecikmesi (`cloakDrag`)** üretir.
   - Bacakları ve kolları sabit kalınlıklı çizgiyle (`ctx.stroke`) değil, `Cinema.paint.limb(ctx, a, b, r0, r1, color)` ve dönen ayakları `Cinema.paint.boot(ctx, foot, facing, scale, color)` ile çiz; diz/dirsek için `solveLimb(root, ankle, thigh, shin, -facing)` kullan.
   - Dört ayaklı hayvanlar (kurt, at, geyik vb.) için `Cinema.gaitQuadruped({ worldX, originX, groundY, facing, scale, moving })` kullan.
3. **El Çizimi Guaj / Kuru Fırça Estetiği (`Cinema.paint`):**
   - **KESİN YASAK:** Her objenin etrafına aynı kalınlıkta simsiyah (`#000000`) Flash/MS-Paint çizgi çekmek, düz daire yüzler, düz üçgen çam ağaçları, katı plastik dolgular.
   - **ZORUNLU:**
     - Organik kütleler ve kıyafetler: `Cinema.paint.mass(ctx, pts, fillHex, { seed, lightDir, rimColor, hatchAlpha, inkWidth })` — renkli, değişken basınçlı mürekkep konturu + yönlü biçim gölgesi + tarama + ışık kenarı (`rimColor`).
     - Fırça vurguları ve dokular: `Cinema.paint.dryBrush(ctx, pts, color, width, { seed, bristles })`, `wob(..., { pressure })`, `compileCel`/`drawCel`.
     - Ağaç taçları: `Cinema.paint.canopy(ctx, cx, cy, rx, ry, [deep, mid, lit, rim], seed)`.
     - Yüz ve dudak: `Cinema.paint.face(ctx, { x, y, scale, facing, skin, viseme, smile, blink, browMood, gazeX })`.
     - Final sinematik bütünleme: `Cinema.paint.grade(ctx, W, H, { paperAlpha: 0.14, vignette: 0.35, scopeBar: 28 })`.
4. **Kare Hassasiyetinde Ses & Dudak Senkronu (`core/lipsync.mjs`):**
   - Replik varsa mutlaka `core/lipsync.mjs` içindeki `buildDialogueAudio({ dialogue, duration, fps, ambience, cwd })` çağrılır.
   - Bu fonksiyon gerçek WAV sinyalini analiz ederek **sessizlikte ağzı kesinlikle `'rest'` kapatan** 7-vizemli (`rest, mbp, ah, ee, oh, oo, fv, l`) zaman çizelgesi (`tracks`) ve `-14 LUFS` `mix.wav` + `subtitles.srt` üretir.
   - Her karede `Cinema.visemeAt(track, t - line.start)` ile çene düşüşünü ve dudak şeklini (kapalı `mbp`, yuvarlak `oh/oo`, geniş `ee`, açık `ah`) gerçek sesle birebir senkronize et. Sessiz anlarda ağız ASLA kıpırdamamalı; konuşma anında ASLA kapalı kalmamalıdır!
5. **Edebî Sinema Dili (Anlatma, Göster!):**
   - Görüntüde zaten görünen eylemi gereksiz "Anlatıcı" dış sesiyle açıklama. Duyguyu sessizlik, atmosfer sesi, bakış, duruş, 4 düzlemli paralaks (`0.1x` gökyüzü, `0.32x` uzak, `0.68x` orta, `1.0x` zemin, `1.45x` bulanık ön plan bokeh), lens odaklı kesmeler (Geniş kuruluş → Karşılaşma → Yakın/Omuz üstü yüz & göz → Çözülüm) ve az ama vurucu diyalogla kur.

## 2. Adaptör Seçimi (4 Hazır Motor)

| Adaptör | Ne Zaman Kullanılır? | Öne Çıkan Güç |
|---|---|---|
| `visual-canvas2d` | Tamamen özgün el çizimi masal/tarih/sanat filmleri, özel kamera/çizim dili | `core.js + studio.js + cels.js + cinema.js`, tam sanatsal kontrol, `export.cjs` |
| `visual-charai` | İnsan karakter ağırlıklı 2D suluboya/kuru fırça sahneler | `CharPainted` doğal 3D-projeksiyonlu insan yürüyüşü + özel `people` kostüm/başlık + `CharTracks` dudak senkronu + 2D paralaks dekor |
| `visual-threejs` | Gerçek 3D derinlik, kamera dolly/lens, hacimsel ışık ve gölge gerektiren sahneler | Modüler 3D dünya (`forest_path`, `twilight_cottage`, `street_rain`, `interior_hearth`) + `CharPainted` + `creatures` + ses miks |
| `visual-hybrid` | **Karma 2.5D Sinema (Önerilen Çok Yönlü Hat)** | Three.js 3D derinlik & hacimsel ışık + `CharPainted` biyomekanik insan yürüyüşü & dudak senkronu + `Cinema` el çizimi yaratıklar, ön plan bokeh ve suluboya kâğıt bütünlemesi |

## 3. Teslim ve Zorunlu Görsel/Hareket Denetimi

- Yalnızca tek kareye bakıp onay verme! Üretilen MP4 videosunu **hareketli olarak** (en az 3 FPS kare dizisi + ses kanalıyla) kontrol et:
  1. **Yürüyüş:** Ayak zeminde kayıyor mu? Topuk-taban-parmak yuvarlanması, diz/kalça salınımı ve kol hareketi doğal mı?
  2. **Dudak Senkronu:** Ses yokken ağız kapalı mı? Ses varken çene ve dudak hecelere uyuyor mu?
  3. **Sanat & Sinema:** Klip-art hissi var mı? Işık, derinlik, kadraj çeşitliliği ve duygusal atmosfer hikâyeye girmeni sağlıyor mu?
- Hata varsa tek bir videoyu elle yamamak yerine önce **sistemdeki (`cinema.js`, `stage.mjs`, `three_stage.html`, `char_stage.html` veya bu `SKILL.md`)** kök sebebi düzelt.
