# media-engine

Adaptör tabanlı, ücretsiz ve yerel çok modlu medya üretim motoru (kurgu stüdyosu / NLE değil; ön üretim ve büyük model devir arayüzü).

Başlamadan önce **[BLUEPRINT.md](BLUEPRINT.md)** dosyasını okuyun; içinde kopyala-yapıştır **Master Prompt**, mimari akış diyagramı ve **Faz 0 → Faz 4** yol haritası vardır.

## Klasör Yapısı

| Klasör | İçerik |
|---|---|
| `BLUEPRINT.md` | Master Prompt, mimari plan, yol haritası, gömülü `cels.js` |
| `core/schema/` | `job-request.schema.json`, `adapter.schema.json` sözleşmeleri |
| `engines/canvas2d/` | MIT `core.js`, `studio.js`, `cels.js`, `LICENSE` |
| `adapters/visual-canvas2d/` | `export.cjs` (`--video`, `--audio`, `subtitles.srt`, `contact.png`, `lighting`), `board.cjs` |
| `adapters/visual-charai/` | `char.js`, `char-painted.js` (Apache 2.0 + CC BY 4.0 karakterler) |
| `adapters/visual-threejs/` | `three_stage.html` + yerel `vendor/three.module.js` |
| `adapters/visual-blender/` | `blender_render.py` (Blender 5.3.1 EEVEE headless) |
| `adapters/audio-edgetts/` | `make_audio.py` (ücretsiz Türkçe TTS + `-14 LUFS` + `24 fps` RMS zarf) |
| `adapters/audio-piper/` | Çevrimdışı açık kaynak TTS adaptör slotu |
| `adapters/audio-foley/` | Prosedürel ortam/efekt adaptör slotu |
| `adapters/audio-clone/` | İsteğe bağlı açık kaynak ses klonlama adaptör slotu |
| `adapters/analysis-ffmpeg/` | FFmpeg / ffprobe analiz & mux adaptör tanımı |
| `protocols/` | "Skill içinde skill" protokol kataloğu (`story-animatic` v2.1, `cinematic-pipeline`, şablon yuvaları) |
| `examples/` | `eski-firinin-anahtari` (sesli 6 planlık konuşmalı örnek) ve `yagmurun-altinda` (Three.js + Blender `scene.json` hattı) |
| `ui/` | Faz 2 tek prompt web arayüzü alanı |
| `outputs/` | Geçici iş çıktıları (`.gitignore`'dadır) |

## Atıf / Lisanslar
- `engines/canvas2d/` (`core.js`, `studio.js`, `cels.js`): MIT (Alexey Fateev).
- `adapters/visual-charai/` hazır karakterleri: CC BY 4.0 — paylaşılan videolarda açıklamaya ekleyin:
  `Characters: CharAI by riponcm, https://github.com/riponcm/CharAI (CC BY 4.0)`
- Blender (GPL), Three.js (MIT), FFmpeg (LGPL/GPL).
