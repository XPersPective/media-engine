---
name: story-animatic
description: "Bir fikir, edebî pasaj, tarihî olay veya senaryodan özgün karakterli, sıfır kaymalı biyomekanik yürüyüşlü, taşa basan, dudak senkronlu, fırça-dokulu, sinematik 2D/2.5D animatik hazırla."
---

# Sinematik Animatik · v3.2 (`visual-canvas2d` + `cinema.js`)

Bir paragraf yeter. Filmin başarısını **seyircinin o duyguyu yaşayıp hikâyenin içine girebilmesi** üzerinden değerlendir.
Bu sürüm v2 "tanım" ile yetinmez: **sayısal, ölçülebilir kurallar** getirir ve teslimi `scripts/quality-gate.mjs` otomatik olarak denetler.

## 0. Reddedilme Kuralları (Bunlardan biri varsa film teslim edilmez)

1. **Kayan ayak**: yürüyen bir aktörün zemini sabit bir sayı değil, dünya koordinatının fonksiyonu olmalı (`groundY: (wx) => ...`). Sabit `groundY: 610` üzerinde yürüyen aktör = kayan ayak = red.
2. **Taşa basmayan ayak**: taş basamakları geçen plan varsa `Cinema.gaitStones(stones, progress, {...})` kullanılacak; basamak merkezleri dünya koordinatında verilecek.
3. **Düz geometrik klipart**: karakter veya dekor yalnızca `fillRect`/üçgen/blob poligonuysa el çizimi sayılmaz — `Cinema.paint.mass / dryBrush / canopy / pine / ground / stone` ve `Cinema.drawHuman / drawWolf` kullanılacak. **Dolu üçgen/koni çam silueti yasaktır** (`paintPine` iğne rafları, delikler, görünen gövde kullanır). Üst üste pancake elips çam veya meşe, ok ucu koni, sosis kurt, kâğıt kukla insan, gri hap taş, bej şerit patika, yeşil sisle silinen orman, klipart çiçek ve oyuncak 3D koni/tuğla kutu = red.
4. **Sabit kamera**: hiçbir plan kare olarak sabit olamaz. Her planın `camera.move` alanı dolu ve farklı olacak; ölçülen kare farkı eşik üstünde olacak.
5. **Işık kopması**: ardışık planlarda gün doğumu→gece gibi ani palet sıçraması yasak; aynı mekâna dönüldüğünde ışık yönü ve rengi korunacak.
6. **Dudak senkronu yok**: replik varsa `Cinema.visemeAt` ile 50 Hz ses-kapılı vizem üretilecek.
7. **Doğrulanmamış teslim**: `node scripts/quality-gate.mjs <çıktı>` `VERDICT: PASS` vermeden film "bitti" sayılmaz.
8. **Kırık artefakt**: teslim edilen `film.html` başka bir klasöre kopyalandığında da çalışmalı (motor betikleri gömülü).

## 0.5. Anatomik ve Mekânsal Oran Anayasası (Tüm Adaptörler & MCP Çağrıları İçin Zorunlu)

Bu kurallar yalnızca `visual-canvas2d` için değil; `visual-charai`, `visual-threejs`, `visual-hybrid`, `visual-blender` ve **gelecekte eklenecek her adaptör** ile MCP üzerinden bağlanan her yapay zekâ için bağlayıcı ana anayasadır. Her adaptör, kendi yerel beceri dosyasına ek olarak bu maddelere uymak zorundadır:

1. **Kafa/gövde oranı (`character_scale`):** Çocuk/masal insan figürleri ~4.5–5.5 kafa boyu aralığında çizilir; kask gibi şişkin başlık veya chibi/bobblehead kafa yasaktır.
2. **Çocuk/yetişkin oranı:** Çocuk karakter, yetişkin/büyükanne karakterin yaklaşık **%68–78** boyunda olmalıdır; yanında minyatür figür veya eşit boyda kukla olamaz.
3. **Hayvan/insan oranı:** Orman kurdu gibi dört ayaklı avcılar omuzda insanın bel–göğüs hizasında kalır; dev dinozor/oyuncak boyutunda ya da cüce tilki/sosis görünümünde olamaz.
4. **Mekân/aktör (kapı & saçak) oranı:** Aktörler kapı kemerinin içinde rahatça sığmalı; kapı yüksekliği yetişkin aktör başının üstünde en az **%20–30** boşluk (headroom) bırakmalı, kafa saçak/çatıya çarpmamalıdır.
5. **Duruş & ağırlık (`character_stance`):** Ayakta duran karakter dik ve dengeli basar (çömelmiş/bükük diz yok). Yürüyüşte bir ayak yere düz basıp ağırlık taşır, diğer ayak doğal itiş kavisiyle kalkar (90° kaz adımı yok). Her çizme/pati altında zemine oturan yumuşak temas gölgesi bulunur; dev tek parça oval gölge tabağı yasaktır.
6. **Özne görünürlüğü ve keskinlik:** Ön plan yaprak/sis/prop karakterin gövdesini, sepetini veya ayaklarını kapatamaz; odak karakterler istem dışı `blur()` ile bulanıklaştırılamaz.
7. **Çift katmanlı skill zorunluluğu:** Her üretim isteği önce bu genel anayasayı (`story-animatic/SKILL.md`), ardından ilgili adaptörün özel talimatlarını birlikte uygular. Teslim öncesi bağımsız bir **kör eleştirmen** tarafından `character_scale`, `character_stance`, `painterly_craft` ve `composition_and_framing` boyutları puanlanır; puan ilerlemesi `.project-brain/` planına işlenir.

## 1. Zorunlu Motor Yığını ve Hazır Rigler (`engines/canvas2d/`)

Her Canvas 2D filminde şu 4 dosyayı bu sırayla göm:
`core.js` → `studio.js` → `cels.js` → **`cinema.js`**

- **Biyomekanik Yürüyüş (0.000px Kayma):**
  - İnsan patika yürüyüşü: `Cinema.gaitBiped({ worldX, originX, groundY, facing, scale, legLen, moving })` — `groundY` **fonksiyon** olmalı (patika eğrisi), düz yürüyüşte `moving` 0.4s boyunca `1 → 0` yumuşatılmalı.
  - Taş basamak yürüyüşü: `Cinema.gaitStones(stones, progress, { facing, scale, legLen })`.
  - Dört ayaklı yürüyüş: `Cinema.gaitQuadruped({ worldX, originX, groundY, facing, scale, moving })`.
- **Hazır Yüksek Kalite El Çizimi Karakter Rigleri (Kendi poligon/Flash kuklanı çizme!):**
  - **İnsan:** `Cinema.drawHuman(ctx, gait, { t, skin, hair, hairStyle: 'braid'|'bun'|'short', eyeColor, shirt, skirt, apron, cloak, hood, shawl, boots, socks, basket, lantern, viseme, smile, browMood, gazeX, gesture: 'none'|'welcome'|'wave', gestureAmt, lightDir, rimColor, ageLines, seed })`.
  - **Kurt:** `Cinema.drawWolf(ctx, gait, { t, color, ruffColor, eyeColor, viseme, alpha, lightDir, rimColor, seed })`.
  - **El çizimi fırça/dekor:** `Cinema.paint.mass` (opak guaj dolgu + yükü kuruyan fırça + kâğıt dişi), `Cinema.paint.gouache` (uçta incelen, kenarda kuruyan darbe), `Cinema.paint.dryBrush`, `Cinema.paint.canopy` (dal iskeleti + küçük yaprak darbeleri ve gökyüzü boşlukları; pancake oval taç yasak), `Cinema.paint.pine` (dal iskeleti + iğne kartları/kümeleri ve delikler; **dolu üçgen/koni, sarkan tarama perdesi ve çıplak lolipop gövde yasak**), `Cinema.paint.ground` (toprak lekesi, iz, yosun, çakıl — düz bej şerit yasak), `Cinema.paint.stone` (düzensiz kayrak; gri hap elips yasak), `Cinema.paint.grade(ctx, W, H, { paperAlpha, vignette, scopeBar, frame })` — **`frame` ver: kâğıt tanesi kare kare kayar (film grain)**, `Cinema.paint.contact(ctx, x, groundY, { lift, scale, alpha })` — temas gölgesi (ayak kalktıkça gölgesi küçülür, aktör havada durmaz).
  - **Guaj yükü:** fırça `load` uçta ve kenarda düşer; eşit kalın kontur ve kapsül uzuv yasaktır. Uzuvlar sivrilir, form gölgesi taşır.
  - **Kurt hacmi:** `drawWolf` tek parça sivrilen et bacak, hock kırığı ve kürk yönü çizer; oval boncuk, üst üste kapsül ve düz gri sosis siluet yasaktır.
  - **İnsan formu:** boyun, el, pelerin kıvrımı, gövde gölgesi ve yüz formu zorunlu; kâğıt kesim kukla yasaktır.
- **Kare Hassasiyetinde Ses & Dudak Senkronu (`core/lipsync.mjs`):**
  - `buildDialogueAudio({ dialogue, duration, fps, ambience, cwd })` çağır; her replikte `maxEnd` ver (replik kendi planı bitmeden kapanmasın).
  - Fonksiyon baş/son sessizliği kırpar, her sesi kendi içinde normalize eder, çakışmayı önler ve 50 Hz ses-kapılı vizem (`tracks[line.trackKey]`) döndürür.
  - Her karede `Cinema.visemeAt(tracks[ln.trackKey], t - ln.start)` → `viseme` objesini doğrudan `Cinema.drawHuman` / `Cinema.drawWolf` içine ver.

## 2. Kamera, Işık ve Mekân Kuralları

- **Her planda gerçek kamera hareketi:** takip (tracking), gerilim için yavaş push-in (dolly-in) veya yumuşak pull-back. `ctx.filter = 'blur(3px)'` ile arka plan derinlik bulanıklığı yalnız yakın planda.
- **Plan başına lens hissi kaydedilir** (`camera.lensMm`): 20–30 mm çevre, 35–50 mm mekân içi insan, 65–100 mm ifade. Zoom tek başına perspektif değişimi değildir — ön/arka katmanlar farklı oranda kaymalıdır.
- **Aksen ve bakış eşleşmesi** korunur (shot/reverse-shot). Karşılıklı planlarda ışık ve gökyüzü paleti değişmez. Ters planda ön plan oyuncu kadraj kenarında kırpılır; öznenin gövdesini kapatan tam boy kukla veya bulanık renk lekesi yasaktır. P03'te kız minik kırpılmış çıkartma olamaz: baş, başlık ve sepet okunur kalır.
- **Sis ormanı silmez:** uzak katman okunur kalır; zemin alanı ağaçların üstüne yeşil yıkama olarak basılmaz.
- **Kulübe ev olarak okunur:** opak sıva/dolgu duvar, beşik çatı, iç duvar, kapı, pencere; saydam tel kafes, ızgara duvar, kahverengi oval leke veya tuğla oyun kutusu yasaktır.
- **Işık parıltıları** (fener, güneş, kulübe penceresi) doğrudan sahne tuvaline çizilir; dar offscreen kutulara çizilip kenardan kırpılmaz.
- **Temas gölgesi** ayak/nesne değdiği yerde en koyu ve dardır; ayak zeminle temas etmiyorsa karakter havada duruyor demektir.
- **Hikâyedeki her eylem gösterilir**: kurdun gölgeden çıkışı, kızın kurdu geride bırakıp patikada uzaklaşması, alacakaranlıkta taş basamakları çıkışı ve anneannenin kollarını açıp karşılaması (`gesture: 'welcome', gestureAmt`).

## 3. `export.cjs` Sözleşmesi (Zorunlu)

`node adapters/visual-canvas2d/export.cjs <film.html> <outDir> --video --audio=<mix.wav>` çalıştırırırken:
- `<outDir>` önceden var olmamalıdır.
- `film.html` şunları tanımlamalıdır:
  - `window.PREVIZ = { version: 2.1, title, source, intent, axis, style, avoid, width, height, fps, frames, dialogue: [{ start, end, speaker, text }], refs: [{ id, title, role, prompt }], shots: [{ id, start, hero, end, title, intent, light, image, motion, continuity, camera: { scale, angle, move, focus, lensMm }, refs: [] }] }` (`shots` `0..frames` arasını boşluksuz kapsamalı; `hero` kare indeksi `start < hero < end` içinde olmalı).
  - `window.__NDRAW = frames`, `window.__fps = fps`, `window.__drawFrame = (f) => {...}`, `window.__ref = (id) => dataUrl`, `window.__ready = true`.
  - Her kare `f` için `window.__drawFrame(f)` **tamamen deterministik** olmalıdır (aynı `f` her zaman aynı piksel). Film sayfasında `Math.random(` veya `Date.now(`/`performance.now(` **kullanılamaz** (export determinizm denetimi reddeder) — `core.js` içindeki tohumlu `rng(seed)` kullanılır.
- Çıktı: `film.mp4`, `manifest.json`, `index.html`, `subtitles.srt`, plan başına `in/hero/out/contact.png` + `guide.mp4`.
- Çıktı klasörüne **kopyalanabilir** olmalıdır: motor betikleri `film.html` içine gömülür.

## 4. Performans (Kare Hızı = Kalite)

Statik katmanları (gökyüzü, uzak orman, zemin, kulübe) **bir kez** offscreen canvas'a çiz, sonra her karede yalnız aktörleri/kamerayı güncelle. Her karede tüm dünyayı yeniden boyamak render'ı 10-30x yavaşlatır ve turu yarıda keser. Önizleme çözünürlüğünü düşür, oyunculuk ve süreyi koru.

## 5. Teslimden Önce Zorunlu Doğrulama

```bash
node scripts/quality-gate.mjs <çıktıKlasörü>          # VERDICT: PASS olmalı
node --test                                            # tüm testler geçmeli
```
Kapı ölçtüğü boyutlar: zemin teması (kayan ayak), rig kullanımı, fırça/ink doku yoğunluğu (eşik 46), **iç ton formu** (`tonal_form`: düz dolgu payı ≤ %32 ve iç varyasyon ≥ 5.8 — kontur fırça skorunu kandırsa bile klipart reddedilir), kamera hareketi (eşik 2.0), özne varlığı (0.76 / 0.14), planlar arası ışık/palet sürekliliği (eşik 50), dudak senkronu bağlantısı. Eşikler düşürülmez. Eski 10/10 PASS tek başına teslim sayılmaz; kareler gözle de bakılır.

## 6. Referanslar

- `references/direction.md` — yönetmen/görüntü yönetmeni/animatör ortak planı (duygusal ritim, kamera, ışık, oyunculuk).
- `references/acceptance.md` — teslim kontrol tablosu (her satır kanıt ister).
- `references/research-youtube.md` — son 2-3 aydaki model-siz sinematik Canvas 2D teknikleri ve nereye uygulanır.
- Örnek film: `examples/kirmizi-baslikli-kiz/` (v3.2, `cinema.js` tabanlı).
