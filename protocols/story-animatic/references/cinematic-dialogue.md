# Sinematik Işık, Diyalog ve Dudak Senkronu (v2.1)

Bu rehber, 2D HTML5 Canvas animatiğini **büyük görüntü ve video modellerine doğrudan verilebilecek stüdyo düzeyinde bir yönetmenlik paketine** taşır.

## 1) Hollywood düzeyi için plan başına zorunlu kararlar

Her planda (`shots[]`) `camera` ve `light` alanlarına ek olarak isteğe bağlı ama önerilen `lighting` nesnesini doldurun:

```json
"lighting": {
  "key": "Warm amber wood-oven fire, screen left low (2200K)",
  "fill": "Cool dusk bounce from stone walls (5200K)",
  "rim": "Soft warm rim along hair bun and shoulders",
  "shadowDir": "Soft long shadows toward screen right",
  "colorTemp": "Warm 2400K interior vs cool 5600K shadow falloff"
}
```

- **Üç gölge katmanı:**
  1. *Biçim gölgesi* karakterin yüzü ve gövdesiyle birlikte döner.
  2. *Düşen gölge* ışığın tam karşı yönüne uzanır ve sahne boyunca aynı açıdadır.
  3. *Temas gölgesi* ayak/el/nesne yüzeye değdiği noktada en koyu ve dardır.
- **Eksen ve devamlılık:** Diyalogda ve aksiyonda 180° eksen kilidini koruyun; kesmeler arası bakış yüksekliğini ve ışık yönünü asla rastgele çevirmeyin.
- **Lens gramatiği:** `24–32 mm` mekân ve geniş nefes, `35–55 mm` doğal diyalog ve ilişki, `65–100 mm` yüz ifadesi, sessiz düşünce ve makro nesne (ör. anahtar).

## 2) Ücretsiz Türkçe seslendirme ve dudak senkronu

Hiçbir dış video veya ücretli ses modeli gerekmez:

1. Replikleri `edge-tts` ile ayrı ayrı üretin:
   - Sıcak anlatıcı / yaşlı kadın: `tr-TR-EmelNeural`
   - Erkek / çocuk (pitch ayarıyla): `tr-TR-AhmetNeural` (`--pitch=+18Hz`)
2. FFmpeg ile replikleri doğru saniyeye (`adelay`) yerleştirin, çok hafif ortam sesi (ör. ateş çıtırtısı veya yağmur) ekleyin ve **`loudnorm=I=-14:TP=-1.5:LRA=11`** ile dengeleyin.
3. Her konuşmacı için `24 fps` hızında **gerçek ses şiddeti zarfı (RMS 0..1)** çıkarıp `film.html` içine küçük bir dizi (`ENV.nene = [...]`, `ENV.ali = [...]`) olarak gömün.
4. Çizimde ağız yüksekliğini ve şeklini bu zarftan sürün:
   - `env < 0.08` → kapalı / tebessüm (nefes ve durak)
   - `0.08..0.35` → yarı açık (`E/I`)
   - `0.35..0.65` → açık (`A`)
   - `env > 0.65` → yuvarlak vurgulu (`O/U`)
   Buna eşlik eden göz kırpma (`blink`), kaş hareketi ve baş vurgusu eklendiğinde 2D karakter gerçekten *konuşuyormuş* gibi okunur.

## 3) Sesli dışa aktarım ve teslim paketi

```powershell
node adapters/visual-canvas2d/export.cjs film.html --skills=onay.json teslim-yeni --video --audio=mix.wav
```

Üretilenler:
- `film.mp4` — sesli, H.264, `faststart`
- `subtitles.srt` — `plan.dialogue` dizisinden otomatik üretilir
- `refs/*.png` + `refs/*.txt` — kimlik/dekor/nesne referansları
- `P01..P06/in.png`, `hero.png`, `out.png`, `contact.png`, `guide.mp4` (o planın ses dilimiyle!), `image.txt`, `motion.txt`, `plan.json`
- `index.html` — hem sesli `film.mp4` oynatıcı, hem canlı `film.html`, hem diyalog tablosu, hem ışık/kamera/model devir kartları
