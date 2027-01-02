# Hafif sinema kalitesi araştırması (model-siz, yerel PC)

> **Tarih:** 2027-01-02  
> **Kapsam:** Görüntü/video üretim modeli yok. Normal PC’de hızlı kalır. Runtime tavanı Blender; hedef Canvas 2D, CharAI kukla, Three.js veya hibrit.  
> **Tarih kuralı (YouTube):** Yalnızca video sayfasından okunan yayın tarihi, yaklaşık 2026-10-01 … 2027-01-02. Tarih yoksa kaynak tarihli sayılmaz.  
> **GitHub kuralı:** Yıldız, lisans ve `pushed_at` 2027-01-02’de GitHub API’den okundu. Sayfa HTML’indeki 0 yıldız yok sayıldı.  
> **Bu görev motoru değiştirmez.** Uygulama sonraki turda adaptör deneyi olarak yapılır.

## 0. Bakılan kareler (neden klipart duruyor)

| Kare | Gözlem |
|---|---|
| `outputs/exp/v12c-canvas2d/P01/hero.png` | Çamlar iğne kütlesi oldu ama hâlâ oyuncak siluet; kız kâğıt kukla; zemin düz şerit. |
| `outputs/exp/v12c-canvas2d/P03/hero.png` | Kurt bacakları oval boncuk yığını; gövde yassı gri; kız yine kâğıt. |
| `outputs/exp/v12c-canvas2d/P06/hero.png` | Kulübe yarı saydam tel kafes gibi; insanlar kukla. |
| `outputs/exp/v12-charai/t1.5.png` | Çamlar sarkan yosun/Noel ağacı; kız kukla; katmanlar var ama boya yok. |
| `outputs/exp/v12-threejs/t1.5.png` | Çamlar üst üste pancake katman; zemin düz yeşil; kız kukla. |
| `outputs/exp/v12-hybrid/t1.5.png` | Three.js ile aynı düz set. |
| `outputs/exp/v11b-hybrid/t16.png` | Koni çam, kutu kulübe, kâğıt kuklalar. |

Kök neden: `paintMass` dolgu + kısa tarama, `paintLimb` kapsül, `paintPine` yığılmış blob. Kalite kapısı doku/ton eşiğini geçse bile göz hâlâ Flash kukla görüyor.

---

## 1. Tarih doğrulanmış YouTube kaynakları

Hepsi video sayfasından okundu. Mevcut `research-youtube.md` listesinde olmayan **yeni** kaynaklar.

| # | Teknik | Kaynak + tarih | Çalışma prensibi | Uygulanabilir | Hedef | Beklenen kalite | Runtime maliyeti |
|---|---|---|---|---|---|---|---|
| Y1 | JS ile kare = zaman fonksiyonu; storyboard kapısı | [Claude Now Does Video (FOR FREE) Thanks To JavaScript](https://www.youtube.com/watch?v=rscb1DgJtNg) · 2026-10-06 | Video modeli yok; JS her kareyi çizer; Playwright + FFmpeg. Yedi stil: cut paper, crosshatch, sketchbook. | **Evet** — süreç zaten bizde; cut-paper/crosshatch stilleri bakılacak. | `protocols/story-animatic/SKILL.md`, canvas2d | Orta (süreç); görsel stil ayrı | Düşük |
| Y2 | PixiJS tarayıcı oyunu | [Hero of the Ruined World Devlog](https://www.youtube.com/watch?v=5dtIUCuXPfs) · 2026-10-19 | PixiJS + hazır 3D varlıklar. Sinema boyası yok. | **Hayır** — varlık/oyun; bizim orman filmine uymaz. | — | Yok | — |
| Y3 | Kodla 2D anime + IK + canvas | [Claude Fable 5.2 Coded These Animations](https://www.youtube.com/watch?v=GGWyDIrNSD8) · 2026-11-03 | Her kare kod; 90 sn 2D anime, canvas, IK. Dış varlık yok diye anlatılıyor. | **Kısmen** — kare=zaman ve IK alınır; “Ghibli tek prompt” kalite vaadi alınmaz. | `engines/canvas2d/cinema.js` gait/IK | Orta | Düşük |
| Y4 | `animate` skill: 7 canvas stili | [Generate Motion Graphics from Your Terminal](https://www.youtube.com/watch?v=uTZ4-KBQRVM) · 2026-11-03 | Deterministik canvas MP4; cut paper vb. 33 sn tanıtım. | **Evet** — stil kapısı fikri. | `cth9191/animate` ile birlikte | Düşük–orta | Düşük |
| Y5 | Rigby2D 0.5 iskelet editör | [No more Monopoly: Rigby2D 0.5](https://www.youtube.com/watch?v=I9G-ZbvNlGw) · 2026-11-06 | Açık kaynak 2D iskelet; mesh, SVG, sprite sheet. | **Kısmen** — CharAI kukla yerine iskelet+mesh denenebilir; editör bağımlılığı var. | `adapters/visual-charai` | Yüksek (form) eğer boyalı parçalar verilirse | Orta |
| Y6 | Pixi3D | [A New Dimension for the Pixi Engine](https://www.youtube.com/watch?v=LibSbKShkV0) · 2026-11-16 | Pixi 2D + 3D eklenti; toon/flat. GLB odaklı. | **Kısmen** — yeni bağımlılık; Three.js zaten var. Öncelik düşük. | `visual-threejs` yerine geçmez | Düşük | Orta |
| Y7 | Rigby2D 0.6 film efektleri | [Out of the Ice: Rigby2D 0.6](https://www.youtube.com/watch?v=Yqh1_XLBHsU) · 2026-11-20 | 2.5D kafa dönüşü, warp, gölge, DOF, Pixi/JS runtime. | **Kısmen** — CharAI kâğıt kuklayı hacimli forma çekmek için. | `visual-charai` | Yüksek eğer parçalar boyalıysa | Orta |
| Y8 | Papercraft pop-up dünya, model-siz | [Papercraft: Build Pop-Up Worlds in Code](https://www.youtube.com/watch?v=zKbgn2oIqII) · 2026-11-23 | Karton kalınlık, kesik kenar, menteşe, makro lens. Anlatım TTS; repo asıl kaynak. | **Evet** — 2D/3D kâğıt kiti; çam “slotted pine”. | `visual-threejs`, `visual-hybrid`, canvas2d paper | Yüksek (oyuncak 3D’yi kırar) | Düşük–orta |
| Y9 | Three.js boyalı dünya özeti | [Three.js + Claude = CRAZY GOOD](https://www.youtube.com/watch?v=NH2pyPoNbG8) · 2026-11-28 | 1.5 milyon fırça darbesi / RTX 4090 örneği; çoğu iş tek prompt değil. | **Kısmen** — 4090 yolu reddedilir; “saatlerce bakarak düzelt” alınır. | süreç | Uyarı | Yüksek (o demo) |
| Y10 | Three.js film = `render(t)`; GTX 1650 | [No Blender, No Camera](https://www.youtube.com/watch?v=MPbM0AHxARo) · 2026-11-30 | Kare zamanın fonksiyonu; 56 sn film ~1.5 dk. VRM karakter kullanıyor. | **Kısmen** — zaman sözleşmesi ve kesme ritmi alınır; VRM/üçüncü parti model alınmaz. | `three_stage.html` | Orta (kamera/kesme) | Düşük |
| Y11 | 99 kod stili; GPU’suz Pro plan | [Lemo-Opuscar: 99 Styles](https://www.youtube.com/watch?v=96yTTQR3q8k) · 2026-12-03 | Stil = tarif; crayon, ink wash, plasticine. GPU yok. Plasticine CPU’da kare başı ~50 sn. | **Evet** — crayon/gouache/ink tarifleri; plasticine yolu ağır. | canvas2d skill | Yüksek (stil disiplini) | Düşük (2D stiller) |
| Y12 | Boyalı Three.js orman, 1.5M stroke | [Claude Fable 5.2 Is INSANE at Making Games](https://www.youtube.com/watch?v=tfTyHQyrXn8) · 2026-12-04 | Her karede ~1.5 milyon fırça; 200 FPS **RTX 4090**’da. | **Hayır (runtime)** — normal PC tavanını aşar. Fikir: dünya-yapışık fırça; uygulama 4090 değil. | — | Yüksek ama yasak maliyet | Çok yüksek |
| Y13 | Sprite stacking | [How Is This Not 3D?](https://www.youtube.com/watch?v=F4S5JbfKS6A) · 2026-12-06 | Dilimler üst üste; dönüş bedava. Piksel/voxel estetik. | **Kısmen** — hacim verir; hikâye kitabı boyasına uymaz. Kurt bacağı için değil. | deneme, düşük öncelik | Düşük (stil uyumsuz) | Düşük |
| Y14 | SpriteLoop kes-yapıştır iskelet | [SpriteLoop Defold talk](https://www.youtube.com/watch?v=lBQFW6stxyk) · 2026-12-12 | Parça bağlama, IK benzeri zincir, kes-yapıştır. Defold odaklı. | **Kısmen** — CharAI’ye fikir; Defold runtime alınmaz. | `visual-charai` | Orta | Düşük |
| Y15 | Kod filmi; “rough gouache” stili | [Claude Makes Insane Videos Now](https://www.youtube.com/watch?v=r0stDyNyM2E) · 2026-12-13 | Video modeli olmadan kod filmi; kaba guaj stili gösteriliyor. Karakter sayfası için görüntü modeli de anlatılıyor — o kısım reddedilir. | **Kısmen** — guaj stil fikri evet; görüntü modeli hayır. | canvas2d | Orta–yüksek | Düşük |
| Y16 | Mürekkep yıkama animasyonu | [An Ink-Wash Animation Drawn Entirely by Astra 6.3](https://www.youtube.com/watch?v=yhk6syKcKrk) · 2026-12-14 | Açıklama yalnızca “Astra 6.3 çizdi” diyor. Kod mu, üretim modeli mi, sayfada net değil. | **Hayır / doğrulanamadı** — teknik alınmaz. | — | Bilinmiyor | Bilinmiyor |
| Y17 | Three.js diorama, tamamen kod | [Opus 5.6 builds a 3D diorama](https://www.youtube.com/watch?v=e-srFfaTaJE) · 2026-12-22 | Model/doku/görüntü yok; elma bahçesi kod. Dither/point-cloud bakış. | **Kısmen** — “her şey kod” evet; dither bizim hikâye stili değil. | `visual-threejs` | Orta (hacim) | Orta |
| Y18 | Kodla anime katmanları: sivrilen çizgi, cel, on-twos | [NEW Claude Opus 5.6 Anime](https://www.youtube.com/watch?v=pkgFNBcOW_s) · 2026-12-27 | Eşit kalın çizgi = sticker. Çizgi ortada şişer, uçta incelir. Cel gölge keskin. Karakter 12 fps, kamera akıcı. Model sheet. Bulut: büyük kütle → küçük. | **Evet** — kukla/çizgi/çam kütlesi için doğrudan tarif. | `cinema.js` `drawHuman`/`drawWolf`/`paint.pine` | Yüksek | Düşük |
| Y19 | Scots pine prosedürel ağaç | [Draw an old Scots pine in TreeGen Studio](https://www.youtube.com/watch?v=4W9e7aNHc7c) · 2026-12-29 | 177 dal, ~335k üçgen, ~41k yaprak. Referans resimler görüntü üreticiyle yapılmış. | **Hayır (runtime orman)** — tek ağaç bile ağır; görüntü modeli kurala aykırı. Dal iskeleti fikri alınabilir. | yalnızca iskelet fikri | Yüksek ama ağır | Yüksek |

**Tarihli YouTube sayısı (bu dosya): 19.** Bunlardan görsel kaliteye doğrudan işe yarar olanlar: Y1, Y8, Y11, Y18; kısmen Y3, Y5, Y7, Y10, Y15.

Pencere dışı bırakılanlar (tarih sayfada görüldü): p5.brush suluboya videoları 2026-09-23/24; Kuwahara Three.js dersi 2026-08-20; canvas kursları 2025-12-31.

---

## 2. GitHub depoları

Sütunlar: URL · son push · lisans · yıldız · ne yapar · yerel/GPU çiftliği yok mu · hangi adaptör.

### 2.1 Doğrudan denenebilir (hafif, model-siz)

| Repo | Push | Lisans | Yıldız | Ne yapar | Yerel | Adaptör | Kalite | Maliyet |
|---|---|---|---|---|---|---|---|---|
| [nikuscs/painterly](https://github.com/nikuscs/painterly) | 2026-11-13 | MIT | 2 | Guaj: yük (`load`) düşünce kuru kenar; kâğıt dişi; 7 kafa figür, sivrilen uzuv, form gölgesi; taş çamı yaprak kümesi. 1600×2000 ~6 sn (still). | Evet, Node canvas | **canvas2d** `cinema.js` | **Yüksek** — kukla ve düz dolguya karşı asıl tarif | Still ucuz; her karede tüm sahne pahalı → katmanı bir kez boya |
| [JohnHeibel/ClaudeAnimationBase](https://github.com/JohnHeibel/ClaudeAnimationBase) | 2026-09-24 | MIT | 3909 | p5.js + p5.brush; suluboya dolgu + kaynayan çizgi. GPU yoksa kare başı saniyeler. Kılavuz: düz `rect`/`ellipse` yasak. | Evet, yavaş olabilir | canvas2d / charai | Yüksek görünüm, maliyet riski | **Yüksek** tam suluboya; kural seti ucuz |
| [acamposuribe/p5.brush](https://github.com/acamposuribe/p5.brush) | 2026-11-30 | MIT | 1660 | Fırça, tarama, dolgu. 3.3.0 GPU yürüyüş. Vanilla `@acamposuribe/brush` da var. | Evet; GPU yoksa yavaş | canvas2d (dikkat) | Yüksek | Orta–yüksek |
| [mosaddiqdev/nijimi](https://github.com/mosaddiqdev/nijimi) | 2026-10-09 | MIT | 0 | Tek canvas; 6 paralaks; kuru fırça, pigment kenarı, kâğıt granül. Chunk cache. | Evet, bağımlılık yok | canvas2d, charai | Yüksek (orman yıkaması) | Düşük (cache) |
| [Leonxlnx/paper-fox](https://github.com/Leonxlnx/paper-fox) | 2026-10-20 | MIT | 7 | Canvas 2D kâğıt diorama: lif, kesik kenar bevel, katman gölgesi, perspektif kamera. Çam/tilki prosedürel. | Evet | canvas2d, hybrid | Yüksek (derinlik+kâğıt) | Düşük–orta |
| [augustobuilds/kids-story-studio](https://github.com/augustobuilds/kids-story-studio) | 2026-12-12 | MIT | 0 | 135 sn kâğıt kesim film; kart derinliği, IK kol, basılı ayak, DOF. Yazılım canvas ~0.8 sn/kare. | Evet | canvas2d, charai | Yüksek | Orta (DOF) |
| [xikhar/papercraft](https://github.com/xikhar/papercraft) | 2026-12-20 | MIT | 5737 | Pop-up kâğıt: kalın kart, kesik kenar, menteşe, makro lens. 2D ve Three.js kit. Görüntü üretimi isteğe bağlı — **kapalı tutulacak**. | Evet | threejs, hybrid, canvas2d | Yüksek (düz 3D seti kırar) | Düşük–orta |
| [xikhar/papertrails](https://github.com/xikhar/papertrails) | 2026-11-18 | MIT | 446 | Sonsuz kâğıt dünya; papercraft galerisinin kaynağı. | Evet | threejs / hybrid | Orta–yüksek | Orta |
| [lucascent/afterglow](https://github.com/lucascent/afterglow) | 2026-10-25 | MIT | 0 | Yüklemede 8 bitki atlası boyanır (çam türleri dahil); çapraz kart; 80k ağaç. Poly Haven iğne dokusu kullanır — biz atlası `Cinema.paint.pine` ile boyarız. | Evet WebGL2; 80k bizim tavan değil | **threejs / hybrid** | **Yüksek** pancake çamı kırar | Orta; ağaç sayısını düşür |
| [lucienlmy/painted-valley](https://github.com/lucienlmy/painted-valley) | 2026-11-12 | Kod MIT (README); API `NOASSERTION` | 24 | Az ton, fırça izi, uzak dağ bir kez boyanır, küçük Kuwahara. İnsan cel, arka plan boya. Demo RTX 4090’da ölçülmüş; `?quality=low` var. | Dikkat: tam demo ağır olabilir | threejs | Yüksek | Orta; low quality şart |
| [nicksonthc/ghibli-threejs](https://github.com/nicksonthc/ghibli-threejs) | 2026-12-06 | MIT | 13 | 32 skill: toon yaprak, boyalı gök, prosedürel bitki. Blender→GLB yolu da var — **Blender runtime alınmaz**. | Skill evet | threejs | Orta–yüksek | Orta |
| [cortiz2894/stylized-components](https://github.com/cortiz2894/stylized-components) | 2026-09-29 | MIT | 464 | Kuwahara + boyalı kontur + kâğıt geçişi. R3F. | Evet | threejs post | Orta (filtre tek başına yetmez) | Orta |
| [kumi0708/pixel-art-procedural-ik-lab](https://github.com/kumi0708/pixel-art-procedural-ik-lab) | 2026-12-28 | MIT | 0 | Canvas 2D: ışın, adım çemberi, iki kemik IK, 0 px kayma. | Evet | canvas2d gait | Orta (ayak); bacak **çizimi** ayrı | Düşük |
| [loktar00/sprite-stack-animation](https://github.com/loktar00/sprite-stack-animation) | 2026-11-21 | MIT | 98 | Canvas yığın sprite + mesafe gait + iki kemik IK. | Evet | düşük öncelik | Düşük stil uyumu | Düşük |
| [fideliskaruri/procedural-trees](https://github.com/fideliskaruri/procedural-trees) | 2026-11-02 | **lisans yok** | 0 | 2D botanik: iğne/yaprak organ sprite, Bézier iskelet, kabuk. | Evet | canvas2d pine/canopy | Yüksek fikir; lisans belirsiz → kopyalama, sadece fikir | Düşük |
| [cth9191/animate](https://github.com/cth9191/animate) | 2026-10-05 | MIT | 3241 | Canvas film skill; 7 stil. | Evet | skill | Orta | Düşük |
| [jaisurya-dev-art/rigby2d](https://github.com/jaisurya-dev-art/rigby2d) | 2027-01-01 | Apache-2.0 | 871 | 2D iskelet editör + JS runtime. | Evet | charai | Yüksek potansiyel | Orta |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 2027-01-01 | MIT | 123864 | Mevcut 3D runtime. | Evet | threejs, hybrid | Altyapı | Düşük–orta |
| [pixijs/pixijs](https://github.com/pixijs/pixijs) | 2026-12-23 | MIT | 49422 | Hızlı 2D sahne grafiği. | Evet | yeni adaptör gerekmez; fikir | Düşük tek başına | Düşük |
| [paperjs/paper.js](https://github.com/paperjs/paper.js) | 2027-01-02 | MIT (`LICENSE.txt`) | 15282 | Vektör yol; illüstrasyon. | Evet | canvas2d yardımcı | Düşük–orta | Düşük |
| [jonobr1/two.js](https://github.com/jonobr1/two.js) | 2026-12-30 | MIT | 9267 | 2D çizim API. | Evet | düşük öncelik | Düşük | Düşük |
| [pmndrs/react-postprocessing](https://github.com/pmndrs/react-postprocessing) | 2026-12-29 | MIT | 2050 | Kuwahara efekti. R3F; biz vanilla Three.js’teyiz. | Evet | fikir, R3F şart değil | Orta | Orta |
| [feitangyuan/doodle-anim](https://github.com/feitangyuan/doodle-anim) | 2026-08-29 | MIT | 53 | Canvas 2D prosedürel karakter; tohum; `pose=f(t)`. Push pencere öncesi. | Evet | canvas2d | Orta | Düşük |
| [anzal1/hand-drawn-film](https://github.com/anzal1/hand-drawn-film) | 2026-09-25 | MIT | 8 | Canvas el çizimi film skill; soğan zarı inceleme. | Evet | skill | Orta | Düşük |
| [castavridis/washes-js](https://github.com/castavridis/washes-js) | 2026-12-11 | README MIT; API lisans alanı boş | 10 | Curtis 1997 suluboya sim. | Evet | arka plan yıkaması; her kare sim ağır | Orta | Orta–yüksek |
| [cyanheads/paintscript](https://github.com/cyanheads/paintscript) | 2027-01-01 | Apache-2.0 | 7 | Fırça kılı simülasyonu; dolgu yok, her form stroke. Still/timelapse. | Evet Node | **offline katman boyası**, canlı kare değil | Yüksek still | Yüksek canlı |
| [Blueemi/fablepaintings](https://github.com/Blueemi/fablepaintings) | 2026-11-16 | **lisans yok** | 7 | Kıl şerit fırça, kuru fırça, orman tablosu. | Evet | fikir; lisans yok | Yüksek fikir | Still ~dakika |

**Kullanılabilir GitHub (adaptöre takılabilir, model-siz, yerel): 22** — yukarıdaki tabloda lisansı net ve işe yarar olanlar. Lisansı olmayanlar fikir olarak durur, kopyalanmaz.

### 2.2 Reddedilen veya tavanı aşan

| Repo | Neden |
|---|---|
| [Leonxlnx/afterglow-painted-day](https://github.com/Leonxlnx/afterglow-painted-day) | Lisans yok. 4K Kuwahara + dünya fırçası; ilk yük 20–60 sn. Fikir: yapı tensörü + dünya-yapışık stroke. |
| [Leonxlnx/beautiful-wonderland](https://github.com/Leonxlnx/beautiful-wonderland) | Lisans yok. Aynı aile. |
| [SamG-Coder/ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) | MIT ama Scots pine ~335k üçgen / 41k yaprak. Orman runtime’ı olamaz. |
| [Sayandeep1013/dawn-line](https://github.com/Sayandeep1013/dawn-line) | Lisans yok; Blender ile dünya/kamera. |
| [rullerzhou-afk/liaozhai-multiplane](https://github.com/rullerzhou-afk/liaozhai-multiplane) | AGPL; plakalar AI animatic’ten. |
| [wzwow/paint-sim](https://github.com/wzwow/paint-sim) | Lisans yok; etkileşimli boya sim. |
| [ka0786/pigment-paint](https://github.com/ka0786/pigment-paint) | Python boya motoru; canlı film için ağır. |
| [davemaynard/painterly](https://github.com/davemaynard/painterly) / [philipfweiss/autoportrait](https://github.com/philipfweiss/autoportrait) | Fotoğrafı fırçalar; bizim sahnede kaynak foto yok. |
| [dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree) (eski tree-js) | Three.js ağaç mesh; son push 2026-07; oyuncak 3D riski. |

---

## 3. Diğer web kaynakları

| Kaynak | Tarih | Teknik | Uygulanabilir | Hedef | Kalite | Maliyet |
|---|---|---|---|---|---|---|
| [Three.js toon + outline](https://threejsresources.com/guides/toon-shading-outlines) | sayfa “Updated Dec 2026” | `MeshToonMaterial` + `NearestFilter` gradient; inverted hull; Sobel derinlik/normal. | **Evet** | `three_stage.html` | Orta (oyuncak 3D’yi cel yapar; boya değil) | Düşük |
| [GameCrew foliage atlas](https://gamecrew.ai/techniques/three/seeded-procedural-world-weather) | 2026-12-18 (sayfa) | Canvas’a iğne kümesi atlası; izole PRNG; taç ışık şaftı. | **Evet** | threejs `makeForestTree` | Yüksek | Düşük (atlas bir kez) |
| [Maxime Heckel painterly shaders](https://blog.maximeheckel.com/posts/on-crafting-painterly-shaders/) | 2024-10-29 (pencere dışı, temel teknik) | Anizotropik Kuwahara. | **Evet, hafif yarıçap** | threejs/hybrid post | Orta | Orta |
| [Zen bonsai needle tufts](https://art.fazleyrabbi.xyz/art/zen-bonsai-tree/) | tarih sayfada yok | Radyal iğne yelpazesi, uçta güneş rengi. | **Kısmen** — tarih doğrulanmadı; fikir `paintNeedleFan` ile örtüşür. | `cinema.js` | Orta | Düşük |
| nikuscs/painterly README (yukarıda) | repo 2026-11-13 | `load` 0.3–0.5 kuru kenar. | Evet | canvas2d | Yüksek | Düşük |

---

## 4. Soruna göre teknik eşlemesi

| Görsel sorun | İşe yarayan teknik | Kaynak |
|---|---|---|
| Kâğıt kukla insan | 7 kafa, sivrilen uzuv, form gölgesi, iç ton; eşit kalın kontur yok | painterly figür; Y18 sivrilen çizgi |
| Kurt bacağı oval boncuk | Kapsül yerine sivrilen et + diz/hock kırığı + kürk yönü; IK tek başına yetmez | painterly `tube`/uzuv; mevcut `paintLimb` yetersiz |
| Oyuncak çam | Dal iskeleti + iğne kartı/atlas; pancake blob yığını bırak | afterglow atlas; papercraft slotted pine; GameCrew iğne kartı |
| Düz 3D set | Az ton, boyalı kart, katman gölgesi, hafif Kuwahara; PBR kutu değil | painted-valley; paper-fox; toon kılavuz |
| Düz zemin | Eğim yönünde fırça izi, yakın/uzak ölçek | painted-valley meadow; nijimi yıkama |

---

## 5. Önerilen deney planı (üretim modeli yok)

Sıra, en yüksek görsel kazanç / en düşük risk.

### Deney A — Canvas 2D guaj + sivrilen rig (önce bu)

- **Adaptör:** `visual-canvas2d` (`cinema.js` + `cinematic.html` sonraki turda).  
- **Kombinasyon:** `nikuscs/painterly` fırça yükü + kâğıt dişi; Y18 sivrilen çizgi ve form; `nijimi` orman yıkaması yalnızca uzak katmanda.  
- **Ne değişir (sonraki tur):** `paintMass` dolgu yerine yükü azalan stroke; `drawHuman`/`drawWolf` uzuvları sivrilir; kurt bacağı boncuk olmaz; `paint.pine` dal iskeleti + iğne kartı.  
- **Başarı:** P01 çam oyuncak değil; P03 kurt bacağı et; insan kâğıt değil. 1280×640’da kare süresi mevcut turun ~2 katını aşmasın (katman cache).  
- **Yapma:** Tam p5.brush suluboya her kare; 1.5M stroke.

### Deney B — Three.js / hybrid boyalı çam atlası

- **Adaptör:** `visual-threejs` sonra `visual-hybrid`.  
- **Kombinasyon:** `lucascent/afterglow` atlas+çapraz kart fikri; atlası mevcut `Cinema.paint.pine` ile boya (pancake billboard değil, iğne siluet); `MeshToon` + ince inverted hull; Kuwahara yarıçap 2–3.  
- **Başarı:** v12-threejs pancake çam kaybolur; zemin boyalı; kız canvas2d’den daha hacimli veya hybrid’de 2D boyalı kalır.  
- **Yapma:** ProcThreeTree 40k yaprak; 80k ağaç; RTX 4090 fırça alanı.

### Deney C — Papercraft / paper-fox derinlik (yedek veya B ile)

- **Adaptör:** `visual-hybrid` veya `visual-charai`.  
- **Kombinasyon:** `paper-fox` katman gölgesi + `papercraft` kesik kenar/menteşe; CharAI kukla yerine boyalı kart.  
- **Başarı:** set kutu değil, katmanlar birbirine gölge düşürür.  
- **Yapma:** papercraft’ın isteğe bağlı görüntü üretim yolu.

CharAI tek başına öncelik değil: v12 karesi hâlâ kukla. İskelet (Rigby2D) ancak boyalı parça olduktan sonra.

---

## 6. Doğrulanamayanlar

- YouTube `yhk6syKcKrk`: mürekkep işinin kodla mı üretildiği sayfada yok.  
- `jungrok5/motion-skills`: GitHub 404.  
- `washes-js`: README MIT diyor, API lisans alanı boş.  
- `painted-valley` / `lemo-opuscar` / `paper.js`: API `NOASSERTION`; README veya LICENSE metni MIT diyor.  
- GitHub HTML görünümü yıldızları 0 gösterdi; sayılar API’den.  
- Hiçbir depoyu bu makinede klonlayıp kare üretmedim; kalite kazancı README + mevcut v12 kare karşılaştırmasına dayanır.  
- Blendi 1.5M stroke kaynak kodu (`patch.gg/blendi/oil-paint`) ayrıca doğrulanmadı.

---

## 7. 2027-01-02 ek tarama (güncel teknik & kör eleştiri döngüsü)

- **`NM512/kuwahara-filter-js`** (standalone JS Kuwahara): R3F bağımlılığı olmadan Three.js / Canvas2D sonrası hafif yağlıboya yumuşatma geçişi referansı.
- **Normal-bending foliage cards (`threejsresources.com`)**: Çapraz çam kartlarında düz kart ışığı yerine tepe merkezinden dışarı bükülen vertex normalleri; `three_stage.html` `makeForestTree` için sonraki deney adayı.
- **2-kemik IK + sinüs adım kavisi**: `Cinema.gaitQuadruped` mevcut; görsel kalite darboğazı matematikte değil, tek parça organik kurt silueti ve yönlü kürk fırçasında (`v16f–v16h` kör eleştiri bulgusu).
- **Kör eleştiri puan tabanı (`PB-004`):** `v16f-stills` **3.30 / 10** → `v16g-stills` **4.00 / 10** → `v16h-stills` **3.75 / 10** (`character_scale` ve `character_stance` dahil).
