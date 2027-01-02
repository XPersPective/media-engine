# Media Engine

Kullanıcı kendi harici modeliyle konuşur. Model işi küçük adımlara ayırır, bu araçları çağırır, sonucu inceler ve kullanıcıya verir. Yerel motorun içinde LLM, doğal dil yönlendiricisi veya sağlayıcı anahtarı yoktur.

## Hemen başla

Node.js 22.13+ (bu çalışma alanında 24.7), FFmpeg ve ffprobe gerekir. Çizim için Chrome veya Edge, final render için Blender 5.3, çevrimiçi konuşma için edge-tts kullanılır. Eksik adaptörler katalogda görünür.

```powershell
npm install
npm start
```

Windows kurulumunda `npm install` (veya `npm run shortcut`) masaüstüne **Medya Stüdyosu** (`4184`) ve **Media Engine Panel** (`4183`) için arka planda sessiz açılan aç/kapa kısayolları oluşturur (`MEDIA_NO_SHORTCUT=1` ile devre dışı bırakılabilir). Her iki arayüzün sağ üstündeki **Kapat** düğmesi sunucuyu ve alt süreçleri temizce sonlandırır.

### Kişisel Medya Stüdyosu (İzole MCP İstemcisi)

Ana çekirdekte LLM yoktur; ancak kendiniz için ayrı bir sohbet arayüzü kullanmak isterseniz `npm run studio` (veya masaüstündeki **Medya Stüdyosu** kısayolu) `127.0.0.1:4184` üzerinde kişisel stüdyoyu başlatır:

- CLI Agent Pool, OpenAI, Claude, OpenCode veya OpenRouter sağlayıcılarıyla her proje için izole MCP oturumu ve ayrı medya deposu açar.
- Harici MCP istemcileri stüdyonun projelerine, API anahtarlarına veya model sağlayıcılarına erişemez.
- Tek tık Türkçe sesli dikte, dosya/ses kaydı ekleme, plan önizleme/onay ve görsel/ses/video oynatma içerir.

### Ortak Yönetim Paneli

[Paneli aç](http://127.0.0.1:4183). **Dosya yükle** veya **Ses kaydet** ile kaynak ekle; galeriden görsel, MP4 video ve WAV/WebM ses dosyalarını doğrudan oynat. Ses kaydı harici model için girdi dosyasıdır. Panel çalışmasa da CLI ve MCP araçları kullanılabilir.

```powershell
node core/cli.mjs state
node core/cli.mjs describe visual-canvas2d
node core/cli.mjs skills examples/jobs/turnaround.json
# Metinleri okuyup aşağıdaki biçimde onay.json hazırlayın.
node core/cli.mjs run examples/jobs/turnaround.json onay.json
node core/cli.mjs skills examples/jobs/rain.json
node core/cli.mjs run examples/jobs/rain.json yagmur-onay.json
node core/cli.mjs status IS_KIMLIGI
node core/cli.mjs zip IS_KIMLIGI sonuc.zip
npm test
```

İlk örnek çizilmiş dört görünüş, 6 saniye video, gürültü tabanlı ses ve birleştirilmiş MP4 üretir. İkinci örnek aynı yağmurlu sahneyi Three.js, Blender ve CharAI ile işler. [Konuşma örneği](examples/jobs/speech.json) ağ izni içerir ve çalıştırılırsa metni Edge TTS'ye gönderir. Tüm süreçlerde `MEDIA_OFFLINE=1` ayarı bu adaptörü kapatır. `CHROME_PATH`, `BLENDER_PATH`, `PIPER_MODEL` mutlak dosya yolu alır. Piper için ayrıca PATH üzerinde piper bulunmalıdır.

## Zorunlu beceriler

Her üretici ve alt ajan planlama öncesi güncel paketi alır. [Ortak anayasa](protocols/media-common/SKILL.md), [imaj](protocols/media-image/SKILL.md), [video](protocols/media-video/SKILL.md) ve [ses](protocols/media-audio/SKILL.md) modüllerinden ilgili olanlar, her kullanılan adaptörün SKILL.md dosyası ve seçilen iş akışı birlikte uygulanır. Canvas film ayrıca story-animatic, direction ve acceptance metinlerini gerektirir. Birleşik işte her dosya bir kez gelir.

MCP üzerinden `media_skills`, HTTP üzerinden `POST /api/skills` veya CLI üzerinden `node core/cli.mjs skills iş.json` çağırın. Tam plan veya şu kapsama denk bir JSON gönderin. Seçili bir protocol varsa iki çağrıda da belirtin.

```json
{"steps":[{"adapter":"audio-foley","operation":"ambience"}]}
```

Her documents öğesindeki tam metni okuyun. Uygulamayı kabul ettiğinizde her receipt değerini aynen kullanın. Örnek yer tutucuları değiştirin. CLI için bu nesne ayrı onay dosyası olabilir. HTTP ve MCP için işin kökündeki `skills` alanının değeridir.

```json
{"accepted":true,"checks":"0,5 s WAV süresini ölç, kesme noktalarında tık ve tepeyi kontrol et.","receipts":["ortak-kod","ses-kodu","adaptör-kodu"]}
```

Kodlar aynı MEDIA_HOME içinde 24 saat ve tek yeni iş için geçerlidir. Onay ve kuyruk kaydı tek işlemdir. Aynı key ve aynı istek tekrarlandığında önceki iş döner. Plan okuması kodları içermez. Yeniden kullanımda yeni paket alın. Belge değişiminde eski veya onaysız bekleyen iş engellenir. Böyle bir işi yeni anahtarla yeniden planlayın. Studio her turda tam metinleri modele iletir ve modelin onayı ile kullanıcının plan onayını ayrı tutar.

Doğrudan Canvas dışa aktarımında `visual-canvas2d/film` kapsamı için onay alın ve `--skills=onay.json` ekleyin. Örnek için önce `npm run pipeline:3d -- fast --read-skills`, ardından aynı modda `npm run pipeline:3d -- fast --skills=onay.json` kullanın. Modlar stills, fast, final ve both. Python build_film.py aynı film onayını, make_audio.py betikleri audio-edgetts/tts onayını ve ayrıca --allow-network iznini ister. Blender betiği visual-blender/render kapsamını ister. Her betik için ayrı paket alın. Yeni adaptöre `adapters/<id>/SKILL.md` ve çalıştırıcıya mevcut `requireWorker` denetimini ekleyin. Yeni işlem aksi kanıtlanana dek üç ortamı da devralır. Daraltmayı yalnız `core/skills.mjs` içinde testle yapın.

Bu mekanizma güncel metinlerin sunulmasını ve açık beyanı denetler. Yerel dosyaları değiştirebilen kod için güvenlik sınırı veya estetik başarı garantisi sağlamaz. Ölçüm ve algısal inceleme ayrıca gereklidir.

### Çok planlı üretim

[Video anayasasındaki](protocols/media-video/SKILL.md) continuityLedger örneğini uygulayın. Çok planlı Canvas filminde PREVIZ içine, özel MP4 render işinde scene içine ekleyin. Her kritik varlığa kimlik, birim, ölçü referansı ve her plan için bir çıkış durumu verin. Gerekçesiz değişiklik ve eksik plan kaydı üretimi durdurur. Bu kontrol beyan edilen kaydı denetler. Görüntü ayrıca incelenmelidir.

[Kaynak karşılaştırması ve incelenen beceriler](protocols/media-common/references/skill-audit.md)

## Harici modele bağla

MCP stdio destekleyen istemciye aşağıdaki sunucuyu ekle. Konum değişirse mutlak yolu güncelle. İstemciyi yeniden bağla. Aynı makinede çalışan güvenilir istemciler için tasarlandı.

```json
{
  "mcpServers": {
    "media-engine": {
      "command": "node",
      "args": ["D:/repositories/media-engine/core/mcp.mjs"]
    }
  }
}
```

TOML kullanan istemci için [örnek](examples/media-engine.toml). MCP aracı görünmüyorsa aynı repoya erişebilen ajan CLI kullanabilir. [Harici model talimatı ve sözleşmeler](BLUEPRINT.md).

## Yerel HTTP

- `GET /api/state` son 25 iş, 100 girdi, adaptörler ve protokoller.
- `GET /api/adapters/{id}`, `GET /api/protocols/{id}?file=SKILL.md`.
- `POST /api/upload?name=ornek.png` ham dosya gövdesi, en fazla 256 MiB.
- `POST /api/jobs` JSON planı. `GET /api/jobs/{id}`, `/plan`, `/zip` ile izle.
- `POST /api/jobs/{id}/cancel` veya `/retry`. Tamamlanmış adımlar korunur.
- `GET /api/assets/{id}` önizleme, `?download` indirme. Bayt aralıklarını destekler.
- `POST /api/shutdown` yerel panel sunucusunu temizce kapatır.

HTTP yalnız 127.0.0.1 üzerinde çalışır. Aynı makinedeki süreçler bu depoya erişebilir. İnternete açma. Varsayılan depo `outputs/` altındadır. Farklı projeleri ayırmak için tüm taşıyıcılara aynı `MEDIA_HOME` mutlak yolunu ver. Dosyalar otomatik silinmez. Yerel SQLite, FFmpeg ve tarayıcı işlemleri kullanıcı hesabının haklarıyla çalışır.

## Lisanslar

Canvas 2D çekirdeği MIT, Alexey Fateev. [Lisans](engines/canvas2d/LICENSE). CharAI içeren paylaşımlara şu atfı ekle.

> Characters: CharAI by riponcm, https://github.com/riponcm/CharAI (CC BY 4.0)

Three.js MIT, Blender GPL, FFmpeg derlemesine göre LGPL/GPL. Eski örnek betiklerinin bazıları makineye özgü yollar içerir. Güncel giriş noktaları `core/` altındadır.
