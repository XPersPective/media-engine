# PB-004 — Kök Neden Denetimi (bağımsız, kör, acımasız denetim)

Tarih: 2027-01-01 · Denetleyen: bağımsız `verifier` ajanı (diğer ajanların raporlarını görmedi) · Kapsam: `outputs/exp/v1-*`, `outputs/exp/v2-*` filmleri + kod.

## 1. Görüntüde görülenler (kanıt)

- **Reddedilen örnek `outputs/kirmizi-baslikli-kiz/film.mp4` (492 kare / 20.5 sn):** kız ekranda %16→%26 genişlikte; kamera onunla birlikte kayıyor ama hiçbir şey *açığa çıkmıyor*; lens değişimi, açı değişimi, odak kayması yok. Orman yolu düz bej şerit, üzerinde **taş yok** (taşlar sadece kulübede). Ağaçlar üst üste düz elipsler, gövdeler kahvergi dikdörtgen, güneş ışınları sert yarı saydam trapezoidler. "Elden çizim" katmanı boya değil, `crayon()` kontur geçişi. Gece kurt planlarından sonra **parlak gündüze** dönüş (kural ihlali). Kulübedeki fener **sert kenarlı sarı dikdörtgen**; "basamak taşları" çim üzerinde yatan düz elipsler.
- **`v1-canvas2d`** (repo'nun en iyi karesi): yine düz vektör; kızın **temas gölgesi yok** (kurdun var, insan rig'inde yok); yol düz tan şerit; taş yok.
- **`v2-charai` / `v2-threejs`:** ~250×300 px'lik dev kırmızı şevron kızın başının üstünde **havada duruyor**, sepet başın 4 katı; karakter altyazı bandıyla belden kesiliyor; kurt dolgusuz kontur (wireframe) olarak çiziliyor.
- **`v2-canvas2d`:** `out/P03/` içinde `plan.json`/`guide.mp4` yok, `out/` içinde `film.mp4` yok → tur P03'te kesildi.

## 2. Kusur dağılımı

| Katman | Yük | Kanıt |
|---|---|---|
| **SKILL** | **KÖK NEDEN (birincil)** | `studio/media.mjs:202` SKILL.md'yi 4161 karakterden **2200'e** kırpıyor (lipsync cümlesinin ortasında kesiliyor): "ASLA sabit kamera bırakma", DOF, ışık sürekliliği ve **export.cjs sözleşmesinin tamamı** modele hiç ulaşmıyor. `direction.md` 4856→900 karaktere kırpılıyor. `acceptance.md` yükleniyor (`:65-71`) ama **hiç enjekte edilmiyor** (`:200-209` yalnız story-animatic + direction inject ediyor) — "Ağırlık/Temas" satırı hiçbir zaman modele gitmiyor. `cinematic-pipeline/SKILL.md` de hiç inject edilmiyor. Kanıt: v1 filmi doğrudan `camera: { move: 'sabit' }` üretiyor. |
| **MOTOR** | Yürüyüş için **SUÇLU DEĞİL**; düzlükte **KATKI** | Mevcut ve doğru: `gaitBiped` dünya-kilitli 0-kayma (`cinema.js:64-93`), `gaitStones` (`:162-221`), `paintMass` piksel-kilitli mürekkep (`:325-414`), `dryBrush`, `gradeFrame` kâğıt+vinyet (`:1053-1080`), 50 Hz vizem (`:271-291`). Eksik: 2B'de gölge haritası yok (tek sert elips), çok-katman paralaks/kamera soyutlaması yok, lens/odak/depth-of-field ilkeli yok, çevre için fırça yok. |
| **ADAPTÖR / PROMPT** | **KÖK NEDEN (eş başlık)** | `media.mjs:211` modele "kabuk yok, dosya erişimi yok" diyor ama SKILL `export.cjs` çalıştırmayı şart koşuyor → **üretim yolu erişilemez**. `visual-canvas2d` yalnız `draw`/`animate` açıyor (`run.mjs:63-66`); `film.html` yazan bir işlem **yok**. `run.mjs:87-90` yalnız core/studio/cels yüklüyor, **cinema.js yüklenmiyor** → adapter yolu tek bir gait rig'i bile çalıştıramıyor. `run.mjs:35-44` kamera şeması zoom+translate; `run.mjs:162-185` kamerasız çizimde **her kare aynı PNG'ye hard-link** → hareketsiz kare "animasyon" sayılıyor. |
| **UYGULAMA** | **KATKI** | v2-canvas2d turu P03'te kesildi (film yok). v1 `camera.move:'sabit'` teslim edildi. `export.cjs:12-44` `validate()` yalnız manifest **stringlerine** bakıyor; piksel ölçümü hiç yok. Negatif kısıtlar ("no clipped lantern glow boxes") hiçbir yerde uygulanmıyor. |

## 3. Sıralı kusur listesi (özet)

| # | ID | Şiddet | Belirti | Düzeltilecek yer |
|---|---|---|---|---|
| D1 | PROMPT-TRUNC | BLOCKER | Model kamera/DOF/süreklilik/export kurallarını hiç görmüyor | `studio/media.mjs` (tam protokol + acceptance.md inject) |
| D2 | NO-CINEMA-IN-ADAPTER | BLOCKER | Adapter yolu gait/fırça rig'lerini kullanamıyor | `adapters/visual-canvas2d/run.mjs` (cinema.js yükle) |
| D3 | NO-FILMHTML-OP | BLOCKER | `film.html` yazılamıyor | `run.mjs` → `film` işlemi (html parametresi) |
| D4 | PROP-SCALE-5X | BLOCKER | Havada kırmızı şevron, dev sepet | `char_stage.html`, `three_stage.html` (baş ölçüsü çarpanı) |
| D5 | DOUBLE-HOOD | BLOCKER | İki kapüşon üst üste | sahne eşleyicileri (tek kapüşon renderer) |
| D6 | STATIC-CAMERA-SHIPS | BLOCKER | Sabit plan teslim ediliyor | ölçüm yapan kalite kapısı |
| D7 | NO-QUALITY-GATE | BLOCKER | Vasat film "bitti" sayılıyor | `scripts/quality-gate.mjs` (yeni) |
| D8 | NO-STONES | MAJOR | "Yürüyor ama taşa basmıyor" | dünya inşacısı + `gaitStones` |
| D9 | NO-CONTACT-SHADOW | MAJOR | Ayaklar kopuk görünüyor | `Cinema.paint.contact` (yeni) |
| D10 | FLAT-VECTOR | MAJOR | Fırça/ink dokusu yok | `Cinema.paint.*` zorunluluğu + kapı |
| D11 | WOLF-WIREFRAME | MAJOR | Sönen hayvan kontur olarak kalıyor | `paintMass` alpha **çarpma** hatası (düzeltildi) |
| D12 | HARDCODED-PATH | MINOR | Temiz klon export edemiyor | `export.cjs` (sabit kullanıcı yolu) |

## 4. Uygulanan karşılıklar (bu tur)

- D1: `studio/media.mjs` — SKILL.md tam (16 000 karakter), direction.md ve acceptance.md tam enjekte; "eski `animate` yolu artık kabul edilmez" yönlendirmesi.
- D2: `adapters/visual-canvas2d/run.mjs` — `cinema.js` yükleniyor.
- D3: `adapters/visual-canvas2d/run.mjs` — yeni `film` işlemi: `html` + `audio` ile `export.cjs` çalıştırır, `film.mp4` + `poster.png` üretir.
- D4/D5: `adapters/visual-{charai,threejs,hybrid}` sahneleri + `core/stage.mjs` (baş ölçüsü çarpanı, tek kapüşon, `steppingStones`).
- D6/D7: `scripts/quality-gate.mjs` — 7 ölçüm (zemin teması, rig kullanımı, fırça doku, kamera hareketi, özne varlığı, ışık sürekliliği, dudak senkronu); `export.cjs` kapıyı çalıştırır ve FAIL'de reddeder; `test/quality-gate.test.mjs` kilitli testler.
- D9: `engines/canvas2d/cinema.js` → `Cinema.paint.contact` (+ `drawHuman`/`drawWolf` her ayak için çağırır).
- D11: `cinema.js` — `paintMass`/`dryBrush`/yüz rig'i `ctx.globalAlpha`'yı **çarpıyor** (sönen yaratık artık tutarlı sönüyor).
- D8: `SKILL.md` §0 "taşa basmayan ayak = red" kuralı + `gaitStones` zorunluluğu.
- D12: `export.cjs` — sabit kullanıcı yolu kaldırıldı, repo `node_modules`'ına düşüyor.
- Ek: `core/lipsync.mjs` — `end` artık `maxEnd` ile kırpılıyor, otomatik tempo sınırı 1.28→2.0 + zorla kırpma (ses repliğini aşmıyor), genlik kırpma.
- Ek: `export.cjs` determinizm denetimi (`Math.random`/`Date.now` yasak) + teslim edilen `film.html` motor betiklerini gömüyor (v2 turunun öldüğü kırık göreli yol sorunu).
- Ek: `cinema.js` `Cinema.paint.grade(..., { frame })` — kâğıt tanesi kare kare kayan film grain'i.

## 5. Kör eleştirmen kural seti

`protocols/story-animatic/references/critic-rules.md` — G1..G10 kapıları + 0-10 puanlama; tek bir G-BAŞARISIZLIĞI puanı 3'e düşürür. Bu metin, film başına bağımsız ve kör çalışan eleştirmen ajanlara **kelimesi kelimesine** verilir.
