---
name: cinematic-pipeline
description: "Modüler 3D (visual-threejs), El Çizimi Boyalı Karakter (visual-charai) ve Karma 2.5D (visual-hybrid) sinematik film üretim hattı. Özel karakterler (people), per-shot görünürlük, masal aksesuarları (actorProps), yaratıklar (creatures) ve otomatik ses/dudak senkronlu (dialogue) job.json hazırlamak için kullan."
---

# Sinema Hattı · v2.1 (`visual-charai` · `visual-threejs` · `visual-hybrid`)

## 1. Zorunlu `job.json` Zarfı (`node core/cli.mjs run job.json onay.json`)

Çok planlı MP4 için media-video içindeki continuityLedger örneğini kullan. Her kayıt için byShot uzunluğu plan sayısına eşit olmalı.

CLI her zaman kök düzeyde `{ title, steps: [...] }` zarfı bekler:

```json
{
  "title": "Film Başlığı",
  "steps": [
    {
      "id": "render",
      "adapter": "visual-hybrid",
      "operation": "render",
      "params": {
        "format": "mp4",
        "allowNetwork": true,
        "scene": {
          "title": "Film Başlığı",
          "duration": 18.0,
          "fps": 24,
          "width": 1280,
          "height": 720,
          "ambience": "forest",
          "backdrop": "forest_path",
          "world": { "preset": "forest_path", "timeOfDay": "morning", "weather": "motes" },
          "people": { ... },
          "actorProps": {
            "Kiz": { "hoodColor": "#b81d2b", "basket": true }
          },
          "actors": {
            "stage": { "width": 1280, "height": 720, "zoom": 185, "at": 700, "ground": 610 },
            "visible": { "Nene": [13.5, 18.0] },
            "script": [
              "film \"Film\" 18s",
              "actor Kiz = painted kirmizi at 180 facing right",
              "actor Nene = painted nene at 1010 facing left",
              "0.0 Kiz: walk(to=510)",
              "11.8 Kiz: walk(to=860)",
              "14.8 Nene: wave()"
            ],
            "planeWidth": 10.6,
            "planeHeight": 5.96,
            "planeZ": 0.15
          },
          "creatures": [
            {
              "id": "kurt", "kind": "wolf", "talkActor": "Kurt", "scale": 1.05,
              "keyframes": [
                { "t": 0.0, "x": 1160, "y": 610, "facing": -1, "alpha": 0, "moving": 0 },
                { "t": 3.4, "x": 1080, "y": 610, "facing": -1, "alpha": 0, "moving": 0 },
                { "t": 4.2, "x": 960, "y": 610, "facing": -1, "alpha": 1, "moving": 1 },
                { "t": 5.6, "x": 815, "y": 610, "facing": -1, "alpha": 1, "moving": 0 },
                { "t": 12.6, "x": 815, "y": 610, "facing": -1, "alpha": 1, "moving": 0 },
                { "t": 13.3, "x": 860, "y": 610, "facing": -1, "alpha": 0, "moving": 0 }
              ]
            }
          ],
          "dialogue": [
            { "id": "L1", "actor": "Kurt", "speaker": "Kurt", "text": "...", "start": 5.8, "maxEnd": 9.3, "voice": "tr-TR-AhmetNeural", "rate": "+6%", "pitch": "-16Hz", "style": "firm" },
            { "id": "L2", "actor": "Kiz", "speaker": "Kırmızı Başlıklı Kız", "text": "...", "start": 9.7, "maxEnd": 12.4, "voice": "tr-TR-EmelNeural", "rate": "+4%", "pitch": "+8Hz", "style": "calm" },
            { "id": "L3", "actor": "Nene", "speaker": "Anneanne", "text": "...", "start": 14.8, "maxEnd": 17.4, "voice": "tr-TR-EmelNeural", "rate": "-4%", "pitch": "-6Hz", "style": "calm" }
          ],
          "continuityLedger": [ ... ],
          "shots": [ ... ]
        }
      }
    }
  ]
}
```

## 2. Kritik Kurallar ve Güvenli Parametreler

1. **Aktör Görünürlüğü (Sahne Mantığı):**
   - Hikâyenin başında sahnede olmaması gereken karakterleri (ör. ormandaki anneanne!) **MUTLAKA** `actors.visible: { "Nene": [13.5, 18.0] }` veya ilgili planda `shot.hideActors: ["Nene"]` ile gizle!
   - `actors.script` içindeki diyalog sonrası yürüyüş komutları (`11.8 Kiz: walk(to=860)`) artık motor tarafından otomatik kronolojik sıraya dizilir — kurdu geride bırakma ve kulübeye yürüyüşü gerçekten oynat!
2. **Özel Karakter (`people`) & Aksesuarlar (`actorProps`):**
   - Her karakter objesinde `"name"` alanı anahtar adıyla aynı ve küçük harf olmalıdır (`"name": "kirmizi"`).
   - `wear.skirt` için `length` ver (`0.9..1.75`, ör. çocuk için `1.15`, yaşlı için `1.65`; unutulsa bile motor `1.25` atar).
   - `wear.hood`, `wear.cloak`, `wear.strap`, `wear.bag` düz `#rrggbb` string'dir. `wear.shawl` ise `{ "color": "#...", "trim": "#..." }` objesidir. `hood`/`shawl`/`cowl` alanlarından en fazla biri kullanılır.
   - Masal başlığı (kafayı saran gerçek kukuleta) ve elde sallanan hasır sepet için **`actorProps: { "Kiz": { "hoodColor": "#b81d2b", "basket": true } }`** ekle!
3. **Diyalog & Dudak Senkronu (`dialogue`):**
   - Geçerli `style` değerleri: `"calm" | "excited" | "whisper" | "firm" | "conv" | "plain"`.
   - Motor ses başı/sonu sessizliğini kırpar, her repliği kendi `shot.t1` (veya `maxEnd`) sınırına otomatik sığdırır, üst üste binmeyi önler ve 50Hz ses-kapılı vizem (`CharTracks`) enjekte eder.
   - `actors.script` içine ayrıca elle `say(...)` YAZMA.
4. **Güvenli Kamera Kadrajı (`shots`, kafa kesilmemesi ve lead-room için):**
   - `actors.stage.at = 700`, `zoom = 185`, `ground = 610`. Sahnedeki `x_stage` değerinin 3B dünya karşılığı yaklaşık `worldX = (x_stage - 700) / 120.7` metredir (`x=180 → -4.3`, `x=510 → -1.57`, `x=815 → +0.95`, `x=1010 → +2.57`).
   - **Geniş plan (yürüyüş / kuruluş):** `camZ = 10.6..11.8`, `camY = 1.8..2.0`, `lookY = 1.45..1.65`, `lens = 35..38`.
   - **Orta karşılaşma planı:** `camZ = 7.4..8.4`, `camY = 1.65`, `lookY = 1.45`, `lens = 45`.
   - **Yakın konuşma planı (Kafa asla kesilmesin!):** `camZ = 4.8..5.6`, `camY = 1.55`, `lookY = 1.45` (çocuk için `1.35`, kurt için `1.10`, yetişkin için `1.55`), `lens = 50..56`.
   - **Bakış boşluğu (Lead Room):** Sağa bakan karakteri ekranın hafif soluna (`lookX = actorWorldX + 0.5`), sola bakan karakteri ekranın hafif sağına (`lookX = actorWorldX - 0.5`) yerleştir!
   - Farklı mekan geçişlerinde `shot.worldPreset` kullan: `"forest_path"` → `"twilight_cottage"` (diğer presetler: `"street_rain"`, `"interior_hearth"`, `"historic_square"`).
