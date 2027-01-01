---
name: story-animatic
description: "Bir fikir, edebî pasaj, tarihî olay veya senaryodan özgün karakterli, sıfır kaymalı biyomekanik yürüyüşlü, dudak senkronlu, sinematik 2D/2.5D animatik hazırla."
---

# Sinematik Animatik · v3.1 (`visual-canvas2d` + `cinema.js`)

Bir paragraf yeter. Filmin başarısını **seyircinin o duyguyu yaşayıp hikâyenin içine girebilmesi** üzerinden değerlendir.

## 1. Zorunlu Motor Yığını ve Hazır Rigler (`engines/canvas2d/`)

Her Canvas 2D filminde şu 4 dosyayı bu sırayla göm:
`core.js` → `studio.js` → `cels.js` → **`cinema.js`**

- **Biyomekanik Yürüyüş (0.000px Kayma):**
  - İnsan patika yürüyüşü: `Cinema.gaitBiped({ worldX, originX, groundY, facing, scale, legLen, moving })` (duruşa geçerken `moving` değerini 0.4s boyunca `1 → 0` yumuşat!).
  - Taş basamak yürüyüşü: `Cinema.gaitStones(stones, progress, { facing, scale, legLen })`.
  - Dört ayaklı yürüyüş: `Cinema.gaitQuadruped({ worldX, originX, groundY, facing, scale, moving })`.
- **Hazır Yüksek Kalite El Çizimi Karakter Rigleri (Kendi poligon/Flash kuklanı çizme!):**
  - **İnsan karakteri:** `Cinema.drawHuman(ctx, gait, { t, skin, hair, hairStyle: 'braid'|'bun'|'short', eyeColor, shirt, skirt, apron, cloak, hood, shawl, boots, socks, basket: true/false, lantern: true/false, viseme, smile, browMood, gazeX, gesture: 'none'|'welcome'|'wave', gestureAmt, lightDir, rimColor, ageLines, seed })`.
  - **Kurt / Dört Ayaklı:** `Cinema.drawWolf(ctx, gait, { t, color, ruffColor, eyeColor, viseme, alpha, lightDir, rimColor, seed })`.
  - **El çizimi fırça/dekor:** `Cinema.paint.mass` (piksel kilitli renkli mürekkep + yönlü gölge), `Cinema.paint.dryBrush`, `Cinema.paint.canopy`, `Cinema.paint.grade(ctx, W, H, { paperAlpha: 0.13, vignette: 0.34, scopeBar: 28 })`.
- **Kare Hassasiyetinde Ses & Dudak Senkronu (`core/lipsync.mjs`):**
  - `buildDialogueAudio({ dialogue, duration, fps, ambience, cwd })` çağır. Her replikte `maxEnd` vererek repliğin kendi planı bitmeden kapanmasını garanti et!
  - Bu fonksiyon baş/son sessizliği kırpar, her sesi kendi içinde normalize eder (ambiyansı asla gürültüye boğmaz), çakışmayı otomatik önler ve 50Hz ses-kapılı vizem (`tracks[line.trackKey]`) döndürür.
  - Her karede `Cinema.visemeAt(tracks[ln.trackKey], t - ln.start)` ile `viseme` objesini doğrudan `Cinema.drawHuman` / `Cinema.drawWolf` içine ver!
- **Gerçek Kamera Hareketi ve Işık Devamlılığı:**
  - **ASLA sabit kamera bırakma!** Her planda takip (tracking), gerilim için yavaş push-in (dolly-in) veya yumuşak geri çekilme (pull-back) kur; yakın planda arka plana hafif `ctx.filter = 'blur(3px)'` derinlik bulanıklığı uygula.
  - **Karşılıklı planlarda (shot/reverse-shot) ışık ve gökyüzü paletini koru!** Sabah sahnesinden aniden koyu geceye kesip geri sabaha atlama.
  - **Işık parıltılarını (fener, güneş) doğrudan tam sahne tuvaline çiz**; dar offscreen kutulara çizip kenardan kırpma!
  - **Hikâyedeki her eylemi göster:** Kurdun gölgeden çıkışı, kızın kurdu geride bırakıp patikada uzaklaşması, alacakaranlıkta taş basamakları çıkışı ve anneannenin kollarını açıp karşılaması (`gesture: 'welcome', gestureAmt`) sahnede gerçekten oynansın; kurt asla anneannenin bahçesinde beklemesin!

## 2. `export.cjs` Sözleşmesi (Zorunlu)

`node adapters/visual-canvas2d/export.cjs <film.html> <outDir> --video --audio=<mix.wav>` çalıştırırken:
- `<outDir>` önceden var olmamalıdır (varsa önce sil).
- `film.html` mutlaka şunları tanımlamalıdır:
  - `window.PREVIZ = { version: 2.1, title, width, height, fps, frames, dialogue: [{ start: intFrame, end: intFrame, speaker, text }], refs: [{ id, title, role, prompt }], shots: [{ id, start, hero, end, title, intent, light, image, motion }] }` (`shots` `0..frames` arasını boşluksuz kapsamalı).
  - `window.__NDRAW = frames`, `window.__fps = fps`, `window.__drawFrame = (f) => { ... }`, `window.__ref = (id) => dataUrl`, `window.__ready = true`.
  - Her kare `f` için `window.__drawFrame(f)` tamamen deterministik (aynı `f` her zaman aynı piksel) olmalıdır.
