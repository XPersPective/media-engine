# Model-siz Sinematik Canvas 2D ve Motion Teknikleri Araştırması (PB-005)

> **Tarih:** 2027-01-02  
> **Kapsam:** Büyük video/görsel modeli olmadan, yalnızca bilinen web teknolojileriyle sinematik 2D film üretmek.  
> **Tarih kuralı:** Yalnızca 2026-10-01 … 2027-01-02 aralığında, doğrudan YouTube video sayfasından okunan yayın tarihi kabul edildi. Tarih görünmeyen kaynak kullanılmadı.
> **Doğrulama:** 2027-01-02'de 15 kaynağın yayın tarihi video sayfasından yeniden okundu (ör. `MPDhk385gSg` 2026-10-10, `uyVJg15Gm0k` 2026-10-13, `EmAQ03Bo6HA` 2026-12-06, `RSBlZHGerYg` 2026-12-14).

## 1. Tarih doğrulanmış YouTube kaynakları

| # | Teknik | Kaynak + tarih | Çalışma prensibi | Uygulanabilirlik | Hedef dosya / sembol |
|---|---|---|---|---|---|
| 1 | Kodla 2D animasyon, kare = zaman fonksiyonu | [Claude Opus 5.5 + JavaScript](https://www.youtube.com/watch?v=MPDhk385gSg) · 2026-10-10 | Animasyon kare kare kodla üretilir; stil referansı ve plan olmadan sonuç dağılır. | **Evet** — `film.html` zaten kare indeksinin saf fonksiyonu. | `adapters/visual-canvas2d/export.cjs`, `examples/kirmizi-baslikli-kiz/cinematic.html` |
| 2 | Canvas motion graphics + sanal kamera | [Gemini 4 Argon motion graphics](https://www.youtube.com/watch?v=uyVJg15Gm0k) · 2026-10-13 | HTML5 Canvas üzerinde yay, parçacık ve sürekli sanal kamera; varlık dosyası yok. | **Evet** — plan başına kamera hareketi zorunlu. | `cinematic.html` shot director, `scripts/quality-gate.mjs` (`camera_motion`) |
| 3 | Yönetmen brief’i + storyboard kapısı | [Claude Code + Javascript motion graphics](https://www.youtube.com/watch?v=RSe268YFglA) · 2026-10-12 | Tek satır prompt ucuz görünür; brief, yasaklar ve storyboard kaliteyi belirler. | **Evet** — skill/acceptance enjeksiyonu bu yüzden tam tutulur. | `protocols/story-animatic/SKILL.md`, `studio/media.mjs` |
| 4 | Deterministik JSON zaman çizelgesi + film kapısı | [Huashu Art Motion](https://www.youtube.com/watch?v=Y_8aPqPO8kc) · 2026-10-14 | Zaman çizelgesi JSON; render sonrası hareket enerjisi düşükse teslim reddedilir. | **Evet** — kalite kapısı aynı işi görür. | `scripts/quality-gate.mjs` |
| 5 | Canvas flipbook / kare seçici oynatma | [GSAP + Canvas flipbook](https://www.youtube.com/watch?v=VxMBBIkAjkc) · 2026-10-11 | Kareler canvas’a çizilir; oynatma kare indeksinden seçilir. | **Evet** — `__drawFrame(i)` + oynatıcı. | `cinematic.html` (`__drawFrame`, `#controls`) |
| 6 | Yeniden kullanılabilir karakter rig + dudak | [Claude Code full-length cartoons](https://www.youtube.com/watch?v=s8WKkUuEJWs) · 2026-10-08 | Karakter, set ve pozlar isimle çağrılır; dudak senkronu ayrı katman. | **Evet** — `Cinema.drawHuman` / `drawWolf` / `visemeAt`. | `engines/canvas2d/cinema.js` |
| 7 | Director mode: plan plan kamera, ışık, sessizlik | [Hyperframes director mode](https://www.youtube.com/watch?v=RZet2zRug5k) · 2026-10-17 | Her planın kendi kamera/ışık/ruh hali vardır; teslimden önce plan kontrol edilir. | **Evet** — 6 planlı shot director. | `cinematic.html` P01–P06 |
| 8 | İskelet yürüyüş + durum geçişleri | [PixelLab walk/idle states](https://www.youtube.com/watch?v=zqZiQBS3LX0) · 2026-10-21 | Idle, walk, tepki ayrı durumlar; ayna yönler tutarlı kalır. | **Kısmen** — bizim gait dünya kilidi kullanır, sprite sheet değil. | `engines/canvas2d/cinema.js` (`gaitBiped`) |
| 9 | Canvas el çizimi skill + kare fonksiyonu | [Animate skill explainer](https://www.youtube.com/watch?v=QQoTDQF9VRA) · 2026-11-28 | Tek canvas, prosedürel çizim, her kare zamanın fonksiyonu, teslim öncesi inceleme. | **Evet** — export + kalite kapısı. | `adapters/visual-canvas2d/export.cjs`, `scripts/quality-gate.mjs` |
| 10 | 2D canvas ile sahte 3D / painter sırası | [Skydreams 1KB canvas](https://www.youtube.com/watch?v=rFjkGBYDIP0) · 2026-11-27 | Uzak katman önce, yakın sonra; perspektif bölmesi derinlik verir. | **Evet** — 4 düzlem paralaks. | `cinematic.html` (`FOREST_LAYERS`, `layerDraw`) |
| 11 | Prosedürel arazi + tohum | [TerraFlow terrain](https://www.youtube.com/watch?v=t_uz4e1CeMw) · 2026-11-27 | Tohumlu gürültü ile tekrarlanabilir zemin. | **Evet** — `forestGroundY` + tohumlu `rng`. | `cinematic.html` (`forestGroundY`) |
| 12 | Kodla 2D motor: yürüyüş, dudak, gait | [animeStudio 0.4](https://www.youtube.com/watch?v=u-Oc9embCUc) · 2026-12-05 | Karakter ve sahne belgedir; her kare belge+zamanın fonksiyonu. | **Evet** — determinizm linti aynı kural. | `adapters/visual-canvas2d/export.cjs` (`lintDeterminism`) |
| 13 | Prosedürel yürüyüş: yay, IK, basılı ayak | [Wawa Sensei procedural walk](https://www.youtube.com/watch?v=EmAQ03Bo6HA) · 2026-12-06 | Ayak yerde kilitli kalır; evinden uzaklaşınca adım atar. İki kemik IK. | **Evet** — `gaitBiped` / `gaitQuadruped`. | `engines/canvas2d/cinema.js` |
| 14 | Yürüyüş prototipi: stride, bounce, quadruped | [Walk Cycle Generator](https://www.youtube.com/watch?v=RSBlZHGerYg) · 2026-12-14 | Adım boyu, zıplama, ağırlık ve dört ayaklı yürüyüş ayrı parametre. | **Evet** — gait parametreleri. | `engines/canvas2d/cinema.js` (`gaitQuadruped`) |
| 15 | Açık kaynak canvas el çizimi skill’leri | [Claude Code 8 animation skills](https://www.youtube.com/watch?v=IGdo9hR1_rE) · 2026-10-23 | El çizimi canvas, fırça dokusu ve storyboard kapısı ayrı skill’ler. | **Evet** — painterly rig + skill. | `engines/canvas2d/cinema.js`, `protocols/story-animatic/SKILL.md` |
| 16 | Stil karesi + bağımsız görsel denetim | [ReelMimic GitHub Explained](https://www.youtube.com/watch?v=zmUu-f8Hxts) · 2026-10-03 | Referans ritmi kod animasyonuna çevrilir; stil karesi onayından sonra planlar paralel kurulur, ayrı denetçi görsel kanıt ister. | **Evet** — kör eleştiri + kare incelemesi. | `outputs/exp/v10-review/`, `scripts/quality-gate.mjs` |
| 17 | Remotion zaman çizelgesi vs Three.js dünya | [Create INSANE Animations with Claude Opus 5.5](https://www.youtube.com/watch?v=3ziCXSiZcTc) · 2026-10-05 | Video üretilmez; kod kareyi kurar. Remotion anlatı zamanı, Three.js yürünebilir dünya. | **Kısmen** — biz zamanı kare indeksine kilitleriz; Three.js sahnesi `three_stage.html`. | `adapters/visual-threejs/three_stage.html` |
| 18 | Sinematik Three.js kamera geçişleri | [Build a Cinematic 3D Website with Claude Opus 5.5 + Three.js](https://www.youtube.com/watch?v=1dvdXWmQXM8) · 2026-10-17 | Her jest bir tam kamera hareketi; sis, ışık ve bakış noktası planla değişir. | **Evet** — plan kamerası + sis. | `adapters/visual-threejs/three_stage.html` (`camera.fov`, shot `camFrom`/`lookFrom`) |
| 19 | Three.js sinema: sis, kamera, atmosfer | [How to Built a Cinematic 3D Website with Claude Code & Three.js](https://www.youtube.com/watch?v=uQ_nqJSrZ_s) · 2026-10-30 | Kamera geçişleri, atmosfer sisi ve ışık ayrı katman; teslim öncesi kare testi. | **Evet** — fog + shot camera. | `adapters/visual-threejs/three_stage.html` |
| 20 | 2.5D doğa animasyonu, yalnızca JS | [Fable 5.2 vs Opus 5.5 motion graphics](https://www.youtube.com/watch?v=IwXn5UYIt0g) · 2026-11-11 | 15 sn 2.5D orman/doğa parçası tamamen JavaScript; stil ve hareket ayrı turda yükseltilir. | **Evet** — 2.5D katman + iterasyon. | `adapters/visual-charai/char_stage.html`, `cinematic.html` |
| 21 | JS → Three.js → Blender seviye + storyboard kapısı | [Give Me 13 Minutes, Motion Design](https://www.youtube.com/watch?v=uoRNXp77Vwc) · 2026-11-30 | Önce referans ve storyboard kareleri; Playwright ile her kare kontrol; Three.js dinamik kamera için. | **Evet** — still kapısı + 4 adaptör. | `examples/kirmizi-baslikli-kiz/cinematic.html`, `adapters/visual-threejs/` |
| 22 | Darbe darbe suluboya / kömür animasyon | [Create Hand-Drawn Animations With Claude](https://www.youtube.com/watch?v=Wa_JwDEKhOs) · 2026-12-11 | Çizim darbeleri zamanla birikir; 11 fırça stili, görsel hikâye. | **Evet** — yönlü fırça darbesi, dairesel leke değil. | `engines/canvas2d/cinema.js` (`paintMass`) |
| 23 | Three.js kurt kovalamaca kamerası | [GPT-6.3 ASTRA cinematic 3D in Three.js](https://www.youtube.com/watch?v=XD0s5M1eDoI) · 2026-12-12 | Takip kamerası, orman derinliği, yavaş çekim yakın plan. Harici 3D model kullandığı için model-siz kuralına tam uymaz. | **Kısmen** — kamera/derinlik alınır, hazır mesh alınmaz. | `adapters/visual-threejs/three_stage.html` |
| 24 | Kodla sinema kaydırma, kare = konum | [This Free AI Skill Builds Movie-Like Scroll Websites](https://www.youtube.com/watch?v=eGNJEpwhe3g) · 2026-12-28 | 99 satırlık canvas çözücü; kare kaydırma konumunun fonksiyonu, geri sarınca aynı kare. | **Evet** — deterministik kare seçici. | `cinematic.html` (`__drawFrame`), player |

## 2. Motora bağlanan 5 bulgu

1. **Kare = zaman/indeks fonksiyonu** (`#1`, `#9`, `#12`): `cinematic.html` `__drawFrame`, `export.cjs` `lintDeterminism`.
2. **Plan kamerası ve hareket kapısı** (`#2`, `#7`): shot director + `quality-gate.mjs` `camera_motion`.
3. **Yeniden kullanılabilir rig + dudak** (`#6`): `Cinema.drawHuman`, `Cinema.drawWolf`, `Cinema.visemeAt`.
4. **Zemin kilitli yürüyüş** (`#8`, `#13`, `#14`): `Cinema.gaitBiped`, `Cinema.gaitQuadruped`, `Cinema.gaitStones`.
5. **Katmanlı derinlik** (`#10`, `#11`): `FOREST_LAYERS` / `layerDraw` + `forestGroundY`.
6. **Organik orman kütlesi** (`#10`, `#15`): `Cinema.paint.pine` sarkan iğne kümeleri; `Cinema.paint.canopy` koyu çekirdek. CharAI `buildForestLayers` düzensiz aralık + meşe tacı kullanır. ThreeJS/hybrid `makeForestTree` üst üste kâğıt koni yerine düzensiz iğne kütleleri kurar.
7. **Ters plan kırpması** (`#7`): P03 ön plan oyuncusu kadraj kenarında kalır; kız baş/başlık/sepet olarak okunur, minik çıkartma olmaz (`cinematic.html` P03 `gClose`).
8. **İç ton formu kapısı** (`#4`, `#9`): `scripts/quality-gate.mjs` `tonalFormStats` / `tonal_form` — kontur fırça skorunu şişirse bile düz dolgu klipart reddedilir.
9. **Zemin ve taş resmi** (`#11`): `Cinema.paint.ground`, `Cinema.paint.stone`; `cinematic.html` patika ve `COTTAGE_STONES`.
10. **Katman sırası / sis** (`#10`): CharAI `renderFrame` önce `drawGroundField`, sonra `far`/`mid` ağaçlar; sis ormanı silmez.
11. **Kare seçici oynatma** (`#5`): `cinematic.html` `__drawFrame`, `#controls`, klavye; `?still` yakalama oyuncuyu kapatır.
12. **Yönetmen brief kapısı** (`#3`): `protocols/story-animatic/SKILL.md` §0 red kuralları + `references/acceptance.md`.
13. **Yönlü form darbesi** (`#22`): `Cinema.paint.mass` iç gölgeyi dairesel leke yerine ışık yönünde fırça darbesiyle kurar; kürk kamuflaj lekesi okunmaz.
14. **Çam iğne hacmi** (`#10`, `#15`): `Cinema.paint.pine` önce düzensiz iğne kümeleri, sonra sarkan yelpazeler; çıplak çizik sütun kalmaz.
15. **Yakın plan title-safe kadraj** (`#7`, `#21`): P03/P04 ayaklar altyazı ve letterbox üstünde kalır (`girlCloseGround`, `gClose`).
16. **Three.js özne ölçeği** (`#18`, `#19`): orman planında kamera yaklaşır; kulübede kör kapı düzlemi yerine açılmış ahşap kanat.
17. **Storyboard / still kapısı** (`#16`, `#21`): tam filmden önce P01–P06 hero kareleri incelenir.

## 3. Dışarıda bırakılanlar

Mart–Ağustos 2026 videoları (ör. perspektif yürüyüş, eski canvas tutorial) tarih penceresinin dışında kaldı. Tarihi sayfada görünmeyen kaynaklar tabloya alınmadı.

## 4. 2027-01-02 ek: hafif sinema turunda yeni tarih doğrulanmış videolar

Aşağıdakiler §1 tablosunda yoktu. Yayın tarihi video sayfasından okundu. Ayrıntı: `references/research-lightweight-cinema.md`.

| # | Teknik | Kaynak + tarih | Çalışma prensibi | Uygulanabilirlik | Hedef dosya / sembol |
|---|---|---|---|---|---|
| 25 | JS film + storyboard; cut-paper / crosshatch stilleri | [Claude Now Does Video (FOR FREE) Thanks To JavaScript](https://www.youtube.com/watch?v=rscb1DgJtNg) · 2026-10-06 | Kare JS fonksiyonu; Playwright + FFmpeg; yedi canvas stili. | **Evet** — süreç + stil kapısı. | `protocols/story-animatic/SKILL.md` |
| 26 | Kodla 2D + IK | [Claude Fable 5.2 Coded These Animations](https://www.youtube.com/watch?v=GGWyDIrNSD8) · 2026-11-03 | Canvas/Three.js kareleri kod; IK. | **Kısmen** — IK ve determinizm. | `engines/canvas2d/cinema.js` |
| 27 | animate skill tanıtımı | [Generate Motion Graphics from Your Terminal with Claude Code](https://www.youtube.com/watch?v=uTZ4-KBQRVM) · 2026-11-03 | Deterministik canvas MP4, 7 stil. | **Evet** | skill / canvas2d |
| 28 | Rigby2D 0.5 iskelet | [No more Monopoly: Rigby2D 0.5 is here](https://www.youtube.com/watch?v=I9G-ZbvNlGw) · 2026-11-06 | Açık kaynak 2D iskelet, mesh, sprite sheet. | **Kısmen** — CharAI sonrası. | `adapters/visual-charai` |
| 29 | Pixi3D | [A New Dimension for the Pixi Engine - Pixi3D](https://www.youtube.com/watch?v=LibSbKShkV0) · 2026-11-16 | Pixi 2D+3D; GLB odaklı. | **Kısmen** — Three.js zaten var. | düşük öncelik |
| 30 | Rigby2D 0.6 film | [Out of the Ice: Rigby2D 0.6 Mammoth](https://www.youtube.com/watch?v=Yqh1_XLBHsU) · 2026-11-20 | 2.5D dönüş, warp, gölge, DOF. | **Kısmen** | `adapters/visual-charai` |
| 31 | Papercraft pop-up, model-siz | [Papercraft: Build Pop-Up Worlds in Code — No Image Gen](https://www.youtube.com/watch?v=zKbgn2oIqII) · 2026-11-23 | Karton kalınlık, kesik kenar, menteşe. | **Evet** | `visual-threejs` / hybrid |
| 32 | Three.js boyalı dünya özeti | [Three.js + Claude = CRAZY GOOD](https://www.youtube.com/watch?v=NH2pyPoNbG8) · 2026-11-28 | 1.5M stroke örneği 4090; iş tek prompt değil. | **Kısmen** — 4090 yolu hayır. | süreç |
| 33 | Three.js film = render(t), GTX 1650 | [No Blender, No Camera: Claude Made These Films With Only Code](https://www.youtube.com/watch?v=MPbM0AHxARo) · 2026-11-30 | Zaman fonksiyonu; kesme ritmi. VRM alınmaz. | **Kısmen** | `three_stage.html` |
| 34 | 99 kod stili, GPU yok | [Lemo-Opuscar Claude Code Tutorial](https://www.youtube.com/watch?v=96yTTQR3q8k) · 2026-12-03 | Crayon / ink wash tarifleri; plasticine CPU’da yavaş. | **Evet** (2D stiller) | canvas2d skill |
| 35 | 1.5M fırça boyalı orman | [Claude Fable 5.2 Is INSANE at Making Games](https://www.youtube.com/watch?v=tfTyHQyrXn8) · 2026-12-04 | Her kare milyon stroke; 4090. | **Hayır** runtime | — |
| 36 | Sprite stacking | [How Is This Not 3D?](https://www.youtube.com/watch?v=F4S5JbfKS6A) · 2026-12-06 | Dilim yığını hacim verir. | **Kısmen** — stil uyumsuz | düşük öncelik |
| 37 | SpriteLoop kes-yapıştır | [SpriteLoop Defold talk](https://www.youtube.com/watch?v=lBQFW6stxyk) · 2026-12-12 | Parça bağlama, zincir. | **Kısmen** | `visual-charai` |
| 38 | Kod filmi, rough gouache | [Claude Makes Insane Videos Now](https://www.youtube.com/watch?v=r0stDyNyM2E) · 2026-12-13 | Video modelsiz kod; guaj stili. Görüntü modeli kısmı reddedilir. | **Kısmen** | canvas2d |
| 39 | Three.js diorama tamamen kod | [Opus 5.6 builds a 3D diorama in 2 hours](https://www.youtube.com/watch?v=e-srFfaTaJE) · 2026-12-22 | Model/doku yok. | **Kısmen** | `visual-threejs` |
| 40 | Sivrilen çizgi, cel, on-twos, model sheet | [NEW Claude Opus 5.6 Anime is Absolutely WILD](https://www.youtube.com/watch?v=pkgFNBcOW_s) · 2026-12-27 | Eşit kalın çizgi sticker; uçta incelen çizgi; 12 fps karakter. | **Evet** | `cinema.js` rig / pine |
| 41 | Scots pine TreeGen | [Draw an old Scots pine in TreeGen Studio](https://www.youtube.com/watch?v=4W9e7aNHc7c) · 2026-12-29 | ~335k üçgen; referans görüntü üretici. | **Hayır** runtime | — |

`yhk6syKcKrk` (2026-12-14) tarihli ama çizimin kod mu model mi olduğu sayfada yok; tabloya alınmadı. `5dtIUCuXPfs` PixiJS oyun; sinema boyasına uymaz.
