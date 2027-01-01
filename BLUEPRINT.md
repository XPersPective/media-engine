# Media Engine — Adaptör Tabanlı Çok Modlu Üretim Motoru (Mimari Plan & Master Prompt)

> **Tarih:** 1 Ocak 2027  
> **Amaç:** Yeni bir Git reposuna doğrudan taşınacak, **kurgu stüdyosu değil** bir **frontier medya modeli arayüzü** gibi çalışan, tamamen ücretsiz/yerel, adaptörleri her gün değiştirilip yükseltilebilen üretim motoru şartnamesi.

---

## 1. Yeni repoya verilecek Master Prompt (birebir kopyala-yapıştır)

```text
Bu repoda bir video kurgu programı (NLE) DEĞİL, ön yüzü tek bir çok modlu prompt
arayüzü olan, arkasında tak-çıkar adaptörlerle çalışan yerel bir "Medya Üretim
Motoru" (düşük/orta kaliteli ön üretim ve devir modeli) kuracağız.

Temel çalışma mantığı:
1. TEK ARAYÜZ, ÇOK MODLU GİRDİ/ÇIKTI:
   - Girdiler (biri, birkaçı veya hepsi birden): serbest metin (prompt),
     bir/birden çok görsel, video ve ses dosyası.
   - Çıktılar (prompt'taki talebe ve sayıya göre):
     • Görsel (PNG/JPG/WebP) — 1 adetten 300+ adede kadar toplu üretim.
     • Çok açılı obje / karakter döndürme (front, left, right, 3/4, back, top, close-up).
     • Video'dan kare ve izole edilmiş obje/karakter PNG çıkarımı (numaralandırılmış).
     • İstenen uzunluk, çözünürlük ve fps'te video (MP4/WebM) — metinden, görselden,
       videodan veya hepsinin birleşiminden; ayrıca "aynı hareket/aynı yapı" ve
       "benzer varyasyon" modları.
     • Ses — yalnızca metinden ses (TTS), ortam/efekt (SFX), mevcut bir videoyu
       seslendirme (dub/sync) ve adaptör destekliyorsa referans sesten klonlanmış
       ses üretimi.

2. ORKESTRATÖR = FRONTIER LLM:
   - Kullanıcı serbest metinle istediği şeyi söyler (örn. "şu videodaki bütün
     objeleri çıkar, her birini ön/yan/arka açıdan numaralandırıp PNG ver" veya
     "şu görseli Three.js adaptörüyle 12 sn sinematik yağmurlu video yap,
     ardından sesi edge-tts adaptörüyle senkronla").
   - Frontier LLM bu isteği yapılandırılmış bir JobGraph (JSON) haline getirir
     ve kayıtlı adaptörleri doğru sırayla çağırır.

3. TAK-ÇIKAR ADAPTÖR MİMARİSİ (ADAPTER REGISTRY):
   - Çekirdek hiçbir zaman tek bir motora kilitlenmeyecek.
   - Her adaptör aynı arayüz sözleşmesini (manifest + healthcheck + execute) uygular.
   - İlk sürüm adaptörler (tümü ücretsiz/yerel, dış difüzyon modeli zorunlu değil):
     • visual-canvas2d  → core.js + studio.js + cels.js (hızlı 2D çizim / el çizimi)
     • visual-charai    → CharAI / CharPainted (hazır iskelet, hayvan, doğal insan)
     • visual-threejs   → Three.js WebGL (3D perspektif, yağmur, ışık, serbest kamera)
     • visual-blender   → Blender 5.3 EEVEE (gerçek gölge, DoF, AgX final)
     • audio-edgetts    → edge-tts (doğal Türkçe/çok dilli TTS)
     • audio-piper      → Piper (çevrimdışı açık kaynak TTS)
     • audio-foley      → prosedürel Python/WebAudio ortam ve efekt sentezi
     • audio-clone      → (opsiyonel slot) açık kaynak ses klonlama adaptörü
     • analysis-ffmpeg  → FFmpeg/ffprobe (kare ayırma, mux, loudnorm, doğrulama)
   - Yarın yeni bir adaptör (ör. yeni bir yerel model, ComfyUI, bulut API veya
     daha iyi bir 3D motoru) yalnızca `adapters/<yeni-ad>/` klasörü eklenerek
     çekirdeğe dokunmadan sisteme bağlanabilmelidir.

4. PROTOKOL / ŞABLON KATALOĞU (`protocols/`):
   - Sistemin içinde "skill içinde skill" gibi çalışan, yeniden kullanılabilir
     iş protokolleri deposu olacak (örn. `four-view-turnaround`,
     `video-to-numbered-assets`, `cinematic-shot-handoff`, `dialogue-lipsync`).
   - Kullanıcı serbest prompt verebilir VEYA "X protokolüne göre işle" diyebilir.
   - Protokoller yeni bir kurgu programı değil, parametreli üretim talimatlarıdır.

5. SİNEMATİK DEVİR STANDARTLARI (HOLLYWOOD HAZIRLIĞI):
   - Üretilen her varlık ve plan, büyük görsel/video modellerinin işini
     kolaylaştıracak şekilde şu üst verileri taşıyabilir:
     • Kamera: scale, lensMm, angle, move, focus/DoF, 180° eksen kilidi.
     • Işık & gölge: key, fill, rim, shadowDir, colorTemp + 3 gölge katmanı
       (biçim, düşen, temas).
     • Referans & devamlılık: kimlik PNG'leri, boş dekor, prop, `in/hero/out`,
       `contact.png` (3'lü şerit), ayrıştırılmış `image.txt` ve `motion.txt`,
       `subtitles.srt` ve `24 fps` RMS dudak senkronu zarfı JSON'u.

6. SINIRLAR VE DÜRÜSTLÜK:
   - Kod tabanlı adaptörler difüzyon modeli değildir: dışarıdan gelen gerçek bir
     fotoğraf verildiğinde fotogerçekçi piksel üretmez; LLM görseli okuyup
     stilize parametrik ikizini (2D/3D) kurar veya görseli düzlem üzerinde
     ışık/kamerayla hareketlendirir.
   - Kurgu (NLE timeline) bu sistemin işi değildir. Çıktılar deterministik,
     `ffprobe`-doğrulamalı ve kullanıcının kendi stüdyosuna/büyük modellerine
     aktarmaya hazır ham medya + manifest paketleridir.

İlk görev: Bu mimariyi kur, Bölüm 5'teki gömülü `cels.js` ile hizalan,
adaptör arayüzünü, JobGraph şemasını, protokol kataloğunu ve tek bir
web prompt arayüzünü oluştur. Önce çalışan en küçük uçtan uca dilimi
(1 prompt → 1 obje 4 açılı PNG + 1 kısa video + 1 ses) doğrula.
```

---

## 2. Mimari plan

```mermaid
flowchart TB
  UI["Tek Prompt Arayüzü (Web / CLI)<br/>metin + görsel + video + ses"] --> ORCH["Orkestratör (Frontier LLM)<br/>JobGraph derleyici + Protokol seçici"]
  PROT["protocols/<br/>(skill-içi-skill kataloğu)"] --> ORCH
  ORCH --> REG["Adapter Registry<br/>(manifest + healthcheck + execute)"]

  subgraph VA["Görsel / Video Adaptörleri"]
    C2D["visual-canvas2d<br/>core + studio + cels.js"]
    CHR["visual-charai<br/>CharAI / CharPainted"]
    T3D["visual-threejs<br/>WebGL 3D kamera & ışık"]
    BLD["visual-blender<br/>Blender 5.3 EEVEE"]
    EXT["+ Gelecek Adaptörler<br/>(yerel/bulut modeller)"]
  end

  subgraph AA["Ses Adaptörleri"]
    ETTS["audio-edgetts"]
    PIP["audio-piper (offline)"]
    FOL["audio-foley"]
    CLN["audio-clone (slot)"]
  end

  subgraph AN["Analiz / Paketleme"]
    FF["analysis-ffmpeg<br/>(frame, mux, loudnorm, ffprobe)"]
  end

  REG --> VA
  REG --> AA
  REG --> AN
  VA --> OUT["Çıktı Paketi<br/>PNG/JPG/WebP · MP4/WebM · WAV/SRT<br/>manifest.json · contact.png · RMS JSON"]
  AA --> OUT
  AN --> OUT
```

### Önerilen repo klasör yapısı

```text
media-engine/
├── README.md
├── package.json
├── core/
│   ├── schema/
│   │   ├── job-request.schema.json    # Girdi sözleşmesi (text/image/video/audio/options)
│   │   ├── job-graph.schema.json      # LLM'in ürettiği yürütülebilir adım grafiği
│   │   ├── adapter.schema.json        # Tak-çıkar adaptör manifest sözleşmesi
│   │   └── asset-manifest.schema.json # Çıktı envanteri (numaralı objeler, açılar, ışık)
│   ├── registry.ts                    # Adaptör keşfi, yetenek eşleştirme, sağlık kontrolü
│   ├── runner.ts                      # JobGraph yürütücü (paralel batch, cache, retry)
│   ├── verify.ts                      # ffprobe kare sayısı, çözünürlük, saydamlık, determinizm
│   └── lighting.ts                    # Ortak ışık/gölge/lens şeması
├── engines/
│   └── canvas2d/
│       ├── core.js                    # Mevcut story-animatic/assets/core.js
│       ├── studio.js                  # Mevcut story-animatic/assets/studio.js
│       └── cels.js                    # Bölüm 5'teki birebir gömülü dosya
├── adapters/
│   ├── visual-canvas2d/               # adapter.json + run.mjs
│   ├── visual-charai/                 # CharAI + CharPainted (235 klasik + 16 painted)
│   ├── visual-threejs/                # WebGL 3D sahne + 2.5D kart düzlemi
│   ├── visual-blender/                # Blender 5.3 EEVEE headless Python
│   ├── audio-edgetts/                 # Ücretsiz bulut TTS (Türkçe Emel/Ahmet)
│   ├── audio-piper/                   # Çevrimdışı açık kaynak TTS
│   ├── audio-foley/                   # Prosedürel ortam/efekt sentezi
│   ├── audio-clone/                   # İsteğe bağlı açık kaynak ses klonlama slotu
│   └── analysis-ffmpeg/               # Kare ayırma, concat, apad, loudnorm, ffprobe
├── protocols/                         # "Skill içinde skill" protokol kataloğu
│   ├── _schema.md
│   ├── four-view-turnaround/          # Tek objeden front/left/right/back + close-up
│   ├── video-to-numbered-assets/      # Videodaki her objeyi çıkar, numaralandır, açılı ver
│   ├── cinematic-shot-handoff/        # Hollywood kamera/ışık/eksen + in/hero/out + prompts
│   └── dialogue-lipsync/              # TTS → -14 LUFS → 24fps RMS zarf → viseme ağız
├── ui/                                # Tek prompt girişli web arayüzü (LLM chat değil, model UI)
│   └── index.html                     # Metin + sürükle-bırak görsel/video/ses + adaptör/sayı/protokol seçimi
└── outputs/                           # Her iş için izole, üstüne yazılmayan çıktı klasörü
```

### Örnek `JobRequest` sözleşmesi

```json
{
  "jobId": "job_20270101_001",
  "mode": "v2assets+turnaround",
  "prompt": "Videodaki her objeyi çıkar, numaralandır; önden, soldan, sağdan ve arkadan PNG olarak ver.",
  "protocol": "video-to-numbered-assets",
  "inputs": {
    "text": "...",
    "images": [],
    "videos": ["inputs/ornek.mp4"],
    "audio": []
  },
  "adapters": {
    "visual": "visual-canvas2d",
    "audio": null,
    "analysis": "analysis-ffmpeg"
  },
  "output": {
    "types": ["image", "manifest"],
    "format": "png",
    "transparent": true,
    "count": 40,
    "views": ["front", "left", "right", "back"],
    "width": 1024,
    "height": 1024,
    "fps": 24,
    "durationSec": null
  },
  "lighting": {
    "preset": "neutral_studio",
    "key": "Soft neutral front-left (5500K)",
    "shadowDir": "Minimal ground contact shadow only"
  }
}
```

### Adaptör arayüz sözleşmesi (`adapter.json`)

```json
{
  "id": "visual-canvas2d",
  "kind": "visual",
  "version": "1.0.0",
  "capabilities": ["t2i", "i2i", "t2v", "i2v", "turnaround", "transparent_png"],
  "cost": "free-local",
  "requirements": ["node>=22", "chrome-or-edge", "ffmpeg"],
  "entrypoint": "run.mjs"
}
```

Her adaptör 3 fonksiyon/komut sunar:
1. `healthcheck()` → bağımlılıklar (Chrome, Blender, FFmpeg, Python, GPU) hazır mı?
2. `estimate(job)` → tahmini süre, boyut ve desteklenmeyen parametre uyarıları.
3. `execute(job, ctx)` → deterministik çıktıları `outputs/<jobId>/` içine yazar ve `AssetResult[]` döndürür.

### Ses klonlama (`audio-clone`) notu
- Sistemde hazır bir **slot** bırakılır; ses klonlama için ileride yerel açık kaynak bir motor (ör. `F5-TTS`, `XTTS-v2` / `Chatterbox` vb.) yalnızca `adapters/audio-clone/` olarak takılır.
- Aynı arayüz `referenceAudio` alır ve `wav` + `24 fps RMS lip-sync zarfı JSON` + `.srt` döndürür.

---

## 3. Bu makinede doğrulanmış mevcut varlıklar ve hizalama notları

| Varlık | Konum | Durum / Ders |
|---|---|---|
| `story-animatic` **v2.1** | `C:\Users\rubicon\Documents\Codex\2027-01-01\ben-sana-en-ba-ta-b\outputs\story-animatic\` | `export.cjs` (`--audio`, `apad`, `subtitles.srt`, `contact.png`, `lighting`), `board.cjs`, `cinematic-dialogue.md` hazır |
| `core.js` + `studio.js` + `cels.js` | `...\story-animatic\assets\` | MIT lisanslı (`Alexey Fateev`); deterministik tek dosya Canvas 2D çekirdeği |
| Konuşmalı örnek paket | `...\work\teslim3_anahtar\` | *Eski Fırının Anahtarı*: `20.500 sn`, tam `492 kare`, gerçek Türkçe `edge-tts` + RMS dudak senkronu, `39.2 sn` encode |
| Çift motorlu 3D hat | `C:\Users\rubicon\.gemini\antigravity\scratch\sinema-hatti\` | Tek `scene.json` → `Three.js` (hızlı) + `Blender 5.3.1 EEVEE` (gerçek DoF/gölge) + `CharPainted` |
| Benchmark sonuçları | `C:\Users\rubicon\.gemini\antigravity\scratch\benchmark\` | `10 sn / 240 kare`: Saf Canvas `15.9 sn`, Three.js `13.0 sn`, Animated Shorts tarzı `30.2 sn`, Blender EEVEE `92.5 sn` |

### Yeni repoda mutlaka korunacak dersler (hizalama)
1. **Tam kare kilidi:** FFmpeg mux'ta `-shortest` yerine `-af apad -t <exact_sec>` kullanın (aksi halde 1 kare düşüyor).
2. **Saydam PNG ihracı:** DOM ekran görüntüsü değil, doğrudan `canvas.toDataURL('image/png')` ve `background: transparent` kullanın (siyah dikdörtgen hatasını önler).
3. **Otomatik QA kapısı:** Nihai video/toplu çıktıdan önce mutlaka `contact.png` (3'lü şerit) üretip görsel kontrol yapın.
4. **Diyalog yolu:** Açık ağızda dil/diş klibi (`clip()`) sonrasında **ana ağız yolunu yeniden çizip stroke atın** (çifte halka hatasını önler).
5. **Karakter oranı:** Büyük kafalı chibi yerine doğal oran veya hikâyeye özel çizilmiş tutarlı kimlik (`refs/front + side`) tercih edin; baş eğme (`sad + shiver + sigh`) komutlarını üst üste bindirmeyin.
6. **Hardware GPU:** Headless Chrome'u zorla `SwiftShader`'da çalıştırmayın (`--ignore-gpu-blocklist --enable-webgl`).

---

## 4. Geliştirme yol haritası

| Faz | Hedef | Bitti kriteri |
|---|---|---|
| **Faz 0 — Çekirdek sözleşme** | Şemalar (`job-request`, `job-graph`, `adapter`, `asset-manifest`) + `registry.ts` + `verify.ts` | Boş bir test adaptörüyle JSON doğrulama ve `ffprobe` kontrolü geçiyor |
| **Faz 1 — İlk 3 adaptör** | `visual-canvas2d` (gömülü `cels.js` dahil) + `audio-edgetts` + `analysis-ffmpeg` | Tek prompt → `4 açılı PNG` + `6 sn video` + `ses/SRT/RMS` |
| **Faz 2 — Tek Prompt UI** | Tarayıcıda metin + dosya yükleme (görsel/video/ses) + adaptör/sayı/protokol seçimi | Kullanıcı tek ekrandan iş gönderip çıktıları anında izliyor/indiriyor |
| **Faz 3 — 3D & Oyunculuk** | `visual-charai` + `visual-threejs` + `visual-blender` adaptörleri | Aynı `JobRequest`, adaptör adı değiştirilerek 3 farklı motordan çıkabiliyor |
| **Faz 4 — Protokol Kataloğu & Ses Klonlama** | `protocols/` yükleyici + `video-to-numbered-assets` toplu motor (300+ çıktı) + `audio-clone` slotu | Protokol seçilince toplu numaralandırılmış medya paketi + manifest üretiliyor |

---

## 5. Gömülü referans kod: `cels.js` (birebir mevcut sürüm)

> Kaynak: `outputs/story-animatic/assets/cels.js` (MIT Lisansı — Alexey Fateev).  
> Not: `core.js` ve `studio.js` yüklendikten **sonra** yüklenir (`clamp`, `lerp`, `strokeSeed`, `smoothPts`, `motionPath`, `strokeProfile`, `morphPoints`, `noise1`, `hash` yardımcılarını `core.js` / `studio.js`'ten alır).

```js
'use strict';
// Whole-drawing animation. Load after core.js and studio.js.
// A cel is authored geometry, not a live rig. The exposure sheet chooses a cel;
// drawing time never enters the brush, so holding a drawing also holds its marks.

function exposureSheet(entries, drawings, fps = 24) {
  if (!Number.isInteger(fps) || fps <= 0 || !entries.length) throw new Error('Invalid exposure sheet');
  let end = 0;
  const rows = entries.map(({id, frames}) => {
    if (!Object.hasOwn(drawings, id) || !Number.isInteger(frames) || frames < 1) throw new Error('Exposure needs an existing drawing and positive integer frames');
    const row = {id, start: end, end: end + frames}; end += frames; return row;
  });
  const atFrame = frame => {
    if (!Number.isFinite(frame)) throw new Error('Invalid exposure frame');
    const f = clamp(Math.floor(frame), 0, end - 1);
    const row = rows.find(r => f < r.end);
    return {id: row.id, drawing: drawings[row.id], start: row.start, end: row.end};
  };
  return {rows, frames: end, duration: end / fps, atFrame, at: seconds => atFrame(Math.floor(seconds * fps + 1e-6))};
}

// A stroke's id and point order are semantic correspondence supplied by the artist.
// Occlusion, point count or stroke-order changes need a replacement drawing.
function inbetweenCel(a, b, t) {
  if (!Number.isFinite(t) || t < 0 || t > 1 || a.strokes.length !== b.strokes.length) throw new Error('Incompatible cels');
  const strokes = a.strokes.map((s, i) => {
    const q = b.strokes[i];
    if (s.id !== q.id || s.points.length !== q.points.length || !!s.close !== !!q.close || (s.corner ?? Math.PI) !== (q.corner ?? Math.PI) || JSON.stringify(s.pressure) !== JSON.stringify(q.pressure) || s.color !== q.color) throw new Error('Cel topology/style changed: author a replacement drawing');
    return {...s, points: morphPoints(s.points, q.points, t), width: lerp(s.width ?? 1.5, q.width ?? 1.5, t), opacity: lerp(s.opacity ?? 1, q.opacity ?? 1, t)};
  });
  return {strokes};
}

// Geometry is prepared once per drawing. A sharp beak can keep corners, while
// the back uses long continuous curves. Seed changes belong to new drawings.
function compileCel(cel, {id = 'cel'} = {}) {
  const seen = new Set();
  return {id, strokes: cel.strokes.map(s => {
    if (!s.id || seen.has(s.id)) throw new Error('Each cel stroke needs a unique semantic id');
    if (!s.points?.length || s.points.some(p => p.length !== 2 || !p.every(Number.isFinite)) || !Number.isFinite(s.opacity ?? 1) || (s.opacity ?? 1) < 0 || (s.opacity ?? 1) > 1) throw new Error('Invalid cel stroke');
    seen.add(s.id);
    const seed = strokeSeed(id + '/' + s.id), width = s.width ?? 1.5;
    const points = smoothPts(s.points, !!s.close, 1.2, s.corner ?? Math.PI);
    const p = motionPath(points, {smooth: false, closed: !!s.close});
    if (!(width > 0 && Number.isFinite(width))) throw new Error('Invalid stroke width');
    const pressure = s.pressure ?? [[0,.15],[.18,.85],[.5,1],[.82,.7],[1,.1]];
    if (!pressure.length || pressure.some((v,i) => v.length !== 2 || !v.every(Number.isFinite) || v[0] < 0 || v[0] > 1 || v[1] < 0 || i && v[0] <= pressure[i-1][0])) throw new Error('Invalid cel pressure');
    const n = Math.max(2, Math.ceil(p.length / 1.3));
    const samples = Array.from({length:n+1}, (_,i) => {
      const u=i/n, a=p.at(u); return {...a, u, w:width * strokeProfile(u, pressure)};
    });
    return {...s, seed, width, samples};
  })};
}

// Graphite is deposited as narrow, interrupted passes. There is no opaque
// vector ribbon underneath. The secondary pass shares the drawing gesture.
function drawCel(c, cel, {material = 'pencil', color = '#39332e', opacity = 1} = {}) {
  if (!['pencil','ink'].includes(material)) throw new Error('Cel brush supports pencil or ink');
  c.save(); c.lineCap = material === 'pencil' ? 'butt' : 'round'; c.lineJoin = 'round';
  const inheritedAlpha = c.globalAlpha * opacity;
  for (const s of cel.strokes) {
    c.strokeStyle = s.color ?? color;
    const pencil = material === 'pencil', passes = pencil ? 3 : 1;
    for (let pass=0; pass<passes; pass++) {
      const spread = pencil ? (pass-1) * s.width * .30 : 0;
      const point = a => {
        const drift = (noise1(a.u*5+pass*11, s.seed)*.20 + spread) * Math.sin(Math.PI*a.u);
        return [a.p[0]-a.tangent[1]*drift, a.p[1]+a.tangent[0]*drift];
      };
      for (let i=1; i<s.samples.length; i++) {
        const a=s.samples[i-1], b=s.samples[i], tooth=hash(i*3+pass,s.seed);
        // Short gaps at low pressure, rather than random changes to the silhouette.
        if (pencil && tooth < .08 + .10*(1-Math.min(1,b.w/s.width))) continue;
        const pressure=Math.max(.04, (a.w+b.w)/2);
        c.lineWidth = pencil ? Math.max(.18,pressure*.40) : pressure;
        c.globalAlpha = inheritedAlpha * (s.opacity ?? 1) * (pencil ? .34 + tooth*.30 : .90);
        c.beginPath(); c.moveTo(...point(a)); c.lineTo(...point(b)); c.stroke();
      }
    }
  }
  c.restore();
}
```
