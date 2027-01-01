---
name: sinema-hatti
description: "Modüler 3D (Three.js), El Çizimi Boyalı Karakter (CharPainted) ve Karma 2.5D (visual-hybrid) sinematik film üretim hattı. Özel karakterler (people), çoklu dünya dekorları (world), hayvan yaratıklar (creatures) ve otomatik ses/dudak senkronlu (dialogue) scene.json hazırlamak için kullan."
---

# Sinema Hattı · v2.0 (`visual-charai` · `visual-threejs` · `visual-hybrid`)

Bu protokol; `visual-charai` (2D boyalı paralaks + CharPainted), `visual-threejs` (3D modüler sahne + CharPainted) ve `visual-hybrid` (3D derinlik/ışık + CharPainted + Canvas 2D fırça/bokeh/yaratık karması) adaptörlerinin ortak `scene.json` sözleşmesini tanımlar.

## 1. `scene.json` Temel Yapısı

```json
{
  "title": "Film Başlığı",
  "duration": 18.0,
  "fps": 24,
  "width": 1280,
  "height": 720,
  "ambience": "forest",
  "world": { "preset": "forest_path", "timeOfDay": "morning", "weather": "motes" },
  "people": { "kirmizi": { ... }, "nene": { ... } },
  "actors": {
    "stage": { "width": 1280, "height": 720, "zoom": 185, "at": 700, "ground": 610 },
    "script": [
      "film \"Film\" 18s",
      "actor Kiz = painted kirmizi at 220 facing right",
      "0.0 Kiz: walk(to=620)"
    ],
    "planeWidth": 10.6,
    "planeHeight": 5.96,
    "planeZ": 0.15
  },
  "creatures": [
    {
      "id": "kurt", "kind": "wolf", "talkActor": "Kurt", "scale": 1.05,
      "keyframes": [
        { "t": 0.0, "x": 1120, "y": 610, "facing": -1, "alpha": 0, "moving": 0 },
        { "t": 4.2, "x": 920, "y": 610, "facing": -1, "alpha": 1, "moving": 1 },
        { "t": 6.2, "x": 840, "y": 610, "facing": -1, "alpha": 1, "moving": 0 }
      ]
    }
  ],
  "dialogue": [
    { "id": "L1", "actor": "Kurt", "speaker": "Kurt", "text": "...", "start": 6.8, "voice": "tr-TR-AhmetNeural", "rate": "+8%", "pitch": "-16Hz", "style": "firm" },
    { "id": "L2", "actor": "Kiz", "speaker": "Kırmızı Başlıklı Kız", "text": "...", "start": 10.8, "voice": "tr-TR-EmelNeural", "rate": "+4%", "pitch": "+8Hz", "style": "calm" }
  ],
  "shots": [
    { "name": "Geniş orman yürüyüşü", "t0": 0.0, "t1": 4.5, "camFrom": [-2.2, 1.9, 11.4], "camTo": [-0.5, 1.85, 10.0], "lookFrom": [-1.2, 1.65, 0.0], "lookTo": [0.2, 1.65, 0.0], "lens": 35, "worldPreset": "forest_path" },
    { "name": "Alacakaranlık kulübe", "t0": 13.5, "t1": 18.0, "camFrom": [0.2, 1.9, 11.2], "camTo": [1.2, 1.85, 9.6], "lookFrom": [0.6, 1.65, 0.0], "lookTo": [1.6, 1.65, 0.0], "lens": 38, "worldPreset": "twilight_cottage" }
  ]
}
```

## 2. Kritik Kurallar (Hata Yapmamak İçin!)

1. **Modüler Dünya & Plan Bazlı Dekor Değişimi:**
   - Desteklenen `world.preset` / `shot.worldPreset` değerleri: `forest_path`, `twilight_cottage`, `street_rain`, `historic_square`, `interior_hearth`.
   - Bir film içinde farklı planlarda `shot.worldPreset` değiştirerek mekan geçişi yapabilirsin (ör. ormandan alacakaranlık kulübeye kesme!).
2. **Özel Karakter (`people`) Şeması (`CharPainted.check`):**
   - `name`: yalnızca küçük harf/rakam (`/^[a-z][a-z0-9]*$/`, Türkçe karakter yok; ör. `"kirmizi"`, `"nene"`).
   - Zorunlu alanlar: `body` (`age: "child"|"teen"|"adult"|"old"`, `height: 0.9..2.05`, `weight: 0..1`), `manner` (`energy: 0..1`, `weight: 0..1`), `skin` (`"#rrggbb"`), `face` (`eyes: { color: "brown"|"green"|"blue"|"grey" }`), `hair` (`style: "braid"|"bun"|"bob"|"curly"|"long"|"swept"|"crop"|"ponytail"|"messy"|"puffs"`, `color`), `wear`.
   - `wear` kuralları: `shirt` (`{ color, sleeves: "short"|"rolled"|"long" }`) ve `shoes` (`{ style: "boot"|"shoe", color }`) ZORUNLUDUR; ayrıca `trousers` veya `skirt` gerekir. **`cowl`, `shawl`, `hood` alanlarından EN FAZLA BİRİ aynı anda kullanılabilir!** `bag` kullanılırsa `strap` de verilmelidir.
3. **Otomatik Ses ve Kare Hassasiyetinde Dudak Senkronu:**
   - `dialogue` dizisi verildiğinde motor (`core/stage.mjs` + `core/lipsync.mjs`) otomatik olarak Edge TTS sesini üretir, WAV sinyalinden gerçek sessizlik kapılı vizem (`CharTracks`) çıkarır, `CharPainted` aktörüne `say(..., track=...)` enjekte eder, hayvan yaratığın (`creatures[].talkActor`) çenesini senkronlar, altyazıları hizalar ve sesi MP4'e miksler!
   - **ASLA** `actors.script` içine elle `say(...)` yazıp `dialogue` ile çakıştırma; tüm konuşmaları `dialogue` dizisinde tanımla!
   - Replik başlangıç (`start`) saatlerini plan sınırlarına oturt ve iki replik arasında en az `0.4s` nefes boşluğu bırak.
4. **Kamera ve Kadraj Geometrisi (`shots`):**
   - `actors.stage.at` (varsayılan `700`) sahnenin X=0 eksenine denk gelir (`1 metre ≈ 185–200 px` ve `planeWidth ≈ 10.6 m`).
   - Karakterin X konumu `x_stage` ise 3D dünyada yaklaşık `worldX ≈ (x_stage - stage.at) / stage.zoom * (planeWidth / (width / stage.zoom))` yani `x_stage=220` sol taraf (`worldX ≈ -3.6`), `x_stage=700` orta (`worldX = 0`), `x_stage=1080` sağ (`worldX ≈ +2.8`) olur.
   - **Geniş plan:** `camZ = 10.5..12.2`, `lens = 35..38`
   - **Orta plan / İkili karşılaşma:** `camZ = 6.8..8.2`, `lens = 45..50`
   - **Yakın plan (konuşan karakter yüzü):** `camZ = 3.8..4.8`, `lookY = 1.4..1.75` (çocuk için `~1.15`, yetişkin için `~1.55`), `lens = 55..65`
   - `visual-charai` için `backdrop: "forest_path"` (veya `world: { preset: ... }`) ver; aksi hâlde şeffaf arka planlı PNG/sprite modunda çalışır.

## 3. Çalıştırma (CLI)
```powershell
node core/cli.mjs run job.json
```
İş JSON’unda `adapter`: `"visual-charai"`, `"visual-threejs"` veya `"visual-hybrid"`, `operation`: `"render"`, `params`: `{ "format": "mp4", "allowNetwork": true, "scene": { ... } }`.
