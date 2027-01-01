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
node core/cli.mjs run examples/jobs/turnaround.json
node core/cli.mjs run examples/jobs/rain.json
node core/cli.mjs status IS_KIMLIGI
node core/cli.mjs zip IS_KIMLIGI sonuc.zip
npm test
```

İlk örnek çizilmiş dört görünüş, 6 saniye video, gürültü tabanlı ses ve birleştirilmiş MP4 üretir. İkinci örnek aynı yağmurlu sahneyi Three.js, Blender ve CharAI ile işler. [Konuşma örneği](examples/jobs/speech.json) ağ izni içerir ve çalıştırılırsa metni Edge TTS'ye gönderir. Tüm süreçlerde `MEDIA_OFFLINE=1` ayarı bu adaptörü kapatır. `CHROME_PATH`, `BLENDER_PATH`, `PIPER_MODEL` mutlak dosya yolu alır. Piper için ayrıca PATH üzerinde piper bulunmalıdır.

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
