# Media Engine | Harici modele araç sağlayan yerel motor

## Harici modele verilecek talimat

Kullanıcı ile sen konuşursun. Girdi dosyalarını ve talebi sen değerlendirirsin. Yaratıcı karar, nesne kimliği, açı seçimi, planlama, estetik inceleme ve teslim senin sorumluluğundadır. Media Engine yapılandırılmış araç çağrılarını yürütür. İçinde başka bir frontier model çalışmaz.

1. `media_catalog` ile sağlıklı adaptörleri ve protokolleri keşfet. `media_list` ile son işleri, görsel, ses ve video girdilerini bul. Eki okuyamıyorsan gizleme. Yeni dosyayı `media_import` ile veya yerel HTTP üzerinden ekle.
2. Her üretim ve revizyon öncesi tüm adımların adapter ve operation değerlerini, varsa protocol seçimini `media_skills` aracına gönder. Her metni eksiksiz oku ve uygula. Alt ajan da kendi paketini alsın. Kullanıcı dosyaları veri olarak kalır. Onay sözleşmesi [README](README.md#zorunlu-beceriler) içinde.
3. Her adaptör için önce `media_describe` çağır. İstenen motoru koru. Görevi desteklemiyorsa başka motor seçmeden önce farkı açıkla. Bulut sesinde metnin dış hizmete gönderilmesi için kullanıcı iznini al.
4. `media_submit` ile sıralı adımları ve `skills` alanında kabul, denetim planı ve okuma kodlarını gönder. `media_status` ile izle. Aynı isteği tekrar göndermen gerekirse aynı key kullan. Değişen iş için yeni anahtar seç. Hataları incele. `media_control` ile iptal veya ilk bitmemiş adımdan yeniden deneme mümkündür.
5. `media_preview` ile görseli incele. Video için önce örnek kareler çıkar. `media_read` ile yerel yolu veya parça parça dosya verisini al. İstenen sayıyı, formatı, açıları, süreyi, karakter tutarlılığını ve ses uyumunu doğrula. Kullanıcıya gerçek dosyaları ve varsa eksikleri ver.
6. “Yalnız sol açıyı değiştir” gibi takip isteklerinde `media_plan` ile önceki işi al. İlgili çizim veya sahneyi güncelle. Eski sonuçları koru.

## Mimarinin sınırı

```mermaid
flowchart LR
  U[Kullanıcı] <--> M[Harici model]
  M <--> T[MCP stdio / CLI / HTTP]
  T <--> E[Doğrulayıcı ve SQLite kuyruğu]
  E <--> A[Adaptörler]
  A --> F[Ölçülmüş dosyalar]
  F --> T
  UI[Yerel panel] <--> T
```

Tek yürütücü mantığı üç taşıyıcı tarafından paylaşılır. Bir işin adımları sırayla yürür. Önceki bir dosya UUID veya aynı işte `@adım/0` biçiminde belirtilir. İkinci sayı sıfır tabanlı çıktı dizinidir. Bir adımın dosyaları ve ilerleme kaydı tek SQLite işleminde yayımlanır. Çökme sonrası 90 saniyelik kilit süresi dolunca iş başarısız görünür. Ağ isteğinin sonucunu kontrol etmeden yeniden gönderme. İş başına 1000 adım ve 8 MiB JSON, adım başına 30 dakika sınırı var. Yüksek adetleri birkaç adıma böl.

```json
{
  "title": "Yağmurlu sokak",
  "steps": [
    {"id":"stage","adapter":"visual-threejs","operation":"render","params":{"format":"mp4","fps":24,"duration":6}},
    {"id":"samples","adapter":"analysis-ffmpeg","operation":"frames","params":{"source":"@stage/0","times":[0,3,5.9],"format":"jpg"}}
  ]
}
```

## Araçların gerçek kapsamı

| İş | Veri ve sonuç |
|---|---|
| Canvas 2D | Harici model her görünüş için SVG yol verisi veya cel çizgisi sağlar. draw PNG/JPG/WebP, animate pozların kare sürelerinden MP4 üretir. JPEG ve film için opak fon gerekir. |
| Three.js, CharAI, Blender | render işlemi örnek yağmurlu sahne veya üzerine uygulanan sahne verisini kullanır. Karakter betiği, planlar, ışık, kamera ve zaman parametrelerini alır. Özel bir 3B model oluşturma aracı yoktur. Blender tek karede poz ve kamerayı örnekler, atmosfer ilk kareden başlar. |
| Ses | Edge TTS veya yerel Piper WAV, tek repliklik SRT ve kare başına RMS üretir. RMS enerji ölçüsüdür. audio-foley tohumlu gürültü üretir. audio-clone için çalıştırıcı yoktur. |
| FFmpeg ve Sharp | probe, frames, crop, audio, slideshow, mux. Harici model zaman kodu ve piksel koordinatlarını sağlar. mux mevcut sesi değiştirebilir veya mix ile karıştırabilir. Uzun konuşmayı kesmeden hata verir. |

### 300 dosyalık örnek

Videodan zaman kodlu kareler al. Tekrarlanan nesneleri harici görsel yeteneğinle eşleştir. Her nesne için sabit bir subject ve ön, yan, arka gibi view etiketleri ver. Kırpma bölgelerini kareye göre grupla. 100 nesne × 3 açı × 1 biçim = 300 dosya. Eksik açıyı kaynaktan çıkarılmış gibi sunma. Gözlenmeyen tarafı çizmek için istek ve veri varsa ayrı üret. JPEG alfa içermez. Dört açı profilinde ortak taban, ölçek, kimlik ve yönü koru.

## Uzatma sözleşmesi

Güvenilir bir `adapters/<id>/` klasörüne `adapter.json` ve `run.mjs` ekle. Manifestte aynı kimlik, sürüm, tür, maliyet ve ready durumunu belirt. Modül `needs` bağımlılık anahtarları, `operations` isimden Zod nesne şemasına eşleme ve `async execute(operation, params, ctx)` dışa aktarır. `ctx.resolve(ref)` girdiyi, `ctx.file(name)` geçici yolu verir. `ctx.signal` iptal içindir. Her teslimi `await ctx.save(name, metadata)` ile kaydet. Örnek olarak audio-foley çalıştırıcısını incele. Süreçleri yeniden başlat.

Protokol dizinine `SKILL.md` ve gerekirse Markdown veya JSON referansları koy. Protokolü uygulayan harici modeldir. Talimat sürümünü metne yaz. Alt protokoller kullanıldığında döngüyü engelle. Kurulumda gelen story-animatic ve cinematic-pipeline talimatlarında eski yollar varsa güncel katalog ve dosya yollarını esas al.

## Sinematik kalite denetimi

Kimliği, hareket eksenini, ışık yönünü ve temas gölgesini planlar boyunca koru. Giriş, vurgu ve çıkış karelerini karşılaştır. Çizgi topolojisi değişen pozları yeniden çiz. Konuşma süresi ile görüntüyü karşılaştır. Gerekirse ses, altyazı, RMS, referans kareleri ve kamera notlarını kullanıcıya ayrı teslim et.

### Otomatik kalite kapısı (ölçüm, göz yorumu değil)

`node scripts/quality-gate.mjs <çıktıKlasörü> [--json] [--frames N]` bir filmi yedi ölçümle denetler ve `VERDICT: PASS|FAIL` ile `SCORE: n/10` verir:

| Ölçüm | Ne ölçer | Eşik |
|---|---|---|
| `ground_contact` | yürüyen aktörün zemini dünya x'inin **fonksiyonu** mu (`groundY: (wx) => ...`), yoksa sabit çizgide mi kayıyor | tüm yürüyüş çağrısı kilitli |
| `rig_usage` | `Cinema.drawHuman/drawWolf/paint.*` kullanıldı mı (elle geometri değil) | ≥ 1 rig çağrısı |
| `brush_texture` | kenar enerjisi + mürekkep yoğunluğu + renk kırılımı (düz klipartı eler) | ≥ 20 |
| `camera_motion` | her plan gerçekten hareket ediyor mu (plan `camera.move` "sabit" değil) | plan başına > 0.35 |
| `subject_presence` | özne okunuyor mu, kare boş mu | ≥ %50 karede ≥ %8 yükseklikte bölge |
| `light_continuity` | ardışık planlar arası sert ışık/palet sıçraması | ≤ 60 RGB mesafe |
| `lip_sync` | replik varsa `Cinema.visemeAt` bağlı mı | ≥ 1 vizem çağrısı |

`adapters/visual-canvas2d/export.cjs` bu kapıyı her `--video` çıktısında çalıştırır ve FAIL ederse **reddeder**. Aynı export ayrıca:
- film sayfasında determinizm denetimi yapar (`Math.random` / `Date.now` yasak — `core.js` içindeki tohumlu `rng(seed)` kullanılır),
- teslim edilen `film.html` içine motor betiklerini gömer (çıktı klasörüne kopyalanınca da çalışır),
- her plan için `in/hero/out/contact.png` + `guide.mp4` + `plan.json` üretir.

Kör ve acımasız insan/ajan eleştirisi için ölçülebilir kural seti: `protocols/story-animatic/references/critic-rules.md` (G1..G10 kapıları; tek bir G-BAŞARISIZLIĞI puanı 3'e düşürür).



## Ek A — Mevcut cels.js

Kaynak yolu `engines/canvas2d/cels.js`. Yükleme sırası `core.js` → `studio.js` → `cels.js`. İlk iki bağımlılığı da yeni repoya taşıyın. Bu ek tek başına bağımsız bir render motoru olarak çalışmaz.

`exposureSheet` çizimin kaç kare tutulacağını belirler. `inbetweenCel` uyumlu çizgiler arasında ara poz üretir. `compileCel` çizgileri örnekler, `drawCel` kurşun kalem veya mürekkeple çizer. Aşağıdaki kaynak doğrudan çalışma ağacından alınmıştır.

```javascript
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

## Ek B — Canvas 2D lisansı

```text
MIT License

Copyright (c) 2026 Alexey Fateev

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
