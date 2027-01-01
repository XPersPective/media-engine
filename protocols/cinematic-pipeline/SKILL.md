---
name: sinema-hatti
description: Ücretsiz, video modelsiz, çift motorlu (Three.js hızlı + Blender 5.3.1 EEVEE final) sinematik çizgi film üretim hattı. Kullanıcı bir hikâye veya sahne tarifi verdiğinde scene.json yazar, test kareleriyle görsel kontrol (QA) yapar, hızlı Three.js MP4 ve final Blender EEVEE MP4 çıktısını üretir.
---

# Sinema Hattı — Yönetmenlik ve QA iş akışı

Her hikâyede **sabit şablon değil**, hikâyenin duygusundan türeyen atmosfer, ışık, hava durumu ve kamera ritmi üretilir.

## Adımlar (sırayı atlamayın)
1. **Hikâyeyi `scene.json`'a çevirin** (tek gerçek kaynak):
   - **Duygu & ışık (`mood`):** kasvetli yağmur (`#070c18` → `#1d293d`, soğuk sis, sıcak tek lamba), sıcak ocak, şafak sisi vb.
   - **Oyuncular (`actors`):** doğal oranlı `CharPainted` (`wren`, `tilda`, `emil`, `leo`, `mara`, `raj`, `amos`, `oda`, `pip`, `bram`, `suki`, `meera`, `finn`, `rosa`, `amara`, `kofi`).
     - *Kural:* Oyuncuyu sürekli `mood(sad)` + `shiver()` + `sigh()` ile yere baktırmayın! Duyguyu üç çeyrek (`turn(to=threequarter)`) açıda, kısa ve net geçişlerle (`sad` → `surprised` → `happy`, `nod()`, `wave()`) verin.
     - *Not:* Hayvan veya sarılma gerektiren sahnelerde klasik `CharAI` (`char.js`) katmanına geçilebilir.
   - **Kamera (`shots`):** en az 3 farklı plan (geniş giriş → orta plan duygu → yavaş uzaklaşma/kapanış). Her planda net odak ve hareket yönü belirleyin.
2. **Önce test kareleri alın (QA kapısı):**
   ```powershell
   node pipeline.mjs stills
   ```
   `stills/*.jpg` karelerini gözle kontrol edin:
   - Ayaklar ıslak zeminde mi (`ground` hizası doğru mu)?
   - Karakterler kadrajdan kesiliyor mu?
   - Lamba ve karakter ışığı okunaklı mı, yüzler görünüyor mu?
   - Baş eğilmesi doğal mı?
   Sorun varsa **`scene.json`'ı düzeltip tekrar `stills` alın**.
3. **Hızlı önizleme videosu (Three.js, ~15–30 sn, sıfır ara dosya):**
   ```powershell
   node pipeline.mjs fast
   ```
   Çıktı: `out/fast_threejs.mp4`
4. **Final sinema videosu (Blender 5.3.1 EEVEE, gerçek gölge + DoF):**
   ```powershell
   node pipeline.mjs final
   ```
   Çıktı: `out/final_blender_eevee.mp4`
5. **İkisini birden çalıştırmak için:**
   ```powershell
   node pipeline.mjs both
   ```

## Lisans / atıf
- `CharPainted` / `CharAI` hazır karakterleri CC BY 4.0'dır; paylaşılan videolarda açıklamaya ekleyin:
  `Characters: CharAI by riponcm, https://github.com/riponcm/CharAI (CC BY 4.0)`
- Blender (GPL), Three.js (MIT), FFmpeg (LGPL/GPL) — **tümü tamamen ücretsiz, görsel/video yapay zekâ modeli yok.**
