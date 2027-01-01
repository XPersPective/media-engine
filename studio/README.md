# Kişisel Medya Stüdyosu

Bu klasör ayrı bir web uygulamasıdır. Paylaşılan Media Engine sunucusunu veya 4183 numaralı paneli başlatman gerekmez. Proje kökünde ilk kurulumda `npm ci`, sonraki açılışlarda `npm run studio` çalıştır. Terminalde gösterilen özel `open.html` bağlantısını tarayıcıda aç. Windows üzerinde dosya kullanıcı profilindeki `.media-engine-studio` klasöründedir. Bağlantıyı paylaşma. Her yeniden başlatmada giriş bilgisi yenilenir.

1. **Proje oluştur** ile bir isim ver.
2. Sağ üstten **CLI Agent Pool** veya bir sağlayıcı seç. Varsayılan havuz Ücretsiz, yalnızca ücretsiz modeller açık. Ücretli kullanım için uygun kategoriyi kendin seçip bu kısıtı kaldır. OpenCode için kendi oturumunla `sağlayıcı/model` yaz. OpenAI, Claude ve OpenRouter için model adını seç veya düzenle, kendi API anahtarını gir. Sağlayıcı tercihi proje başına sekme belleğinde tutulur.
3. Metin yaz, dosya ekle veya **Mikrofon** menüsünden Türkçe dikte ya da ses kaydı seç. Dikte tarayıcı desteğine ve mikrofon iznine bağlıdır, ses tarayıcı sağlayıcısına gönderilebilir. Kaydı önce dinleyebilir, silebilir veya ekleyebilirsin. Dosya başına 5 MiB, mesaj başına sekiz ek sınırı vardır.
4. **Gönder** seçtiğin modeli çağırır. Modelin medya planı varsa ayrıntılarını aç ve **Onayla ve çalıştır** ile MCP üzerinden yürüt. Önizleme ve indirme aynı proje içinde kalır.

Örnek istek olarak “Turuncu bir güneş ve iki mavi tepe çiz. Arka plan saydam, 320 × 320 PNG olsun.” yazabilirsin.

## Veriler ve sınırlar

- Yalnızca 127.0.0.1 üzerinde dinler. Varsayılan port 4184, alternatif için STUDIO_PORT ayarla. Her API isteği özel oturum bilgisi ister. Oturum bilgisi adres çubuğundan temizlenir. Yerel kullanıcı hesabına ve cihazına erişimi olanları güvenilir kabul eder. Bu klasörü paylaşma veya ağ geçidine bağlama.
- Kişisel proje veritabanı ve projeye özel medya kullanıcı profilinde kalır. Metinler ve dosyalar otomatik silinmez. Model anahtarları proje veritabanına kaydedilmez. Tarayıcı sekmesini kapatmak girilen API anahtarını temizler. CLI uygulamaları kendi hesaplarını kullanır, geçmiş tutabilir.
- Bir mesaj gönderdiğinde son on proje mesajının kısaltılmış içeriği, seçili eklerin ve proje dosyalarının adları, türleri ve kimlikleri seçtiğin sağlayıcıya gider. Bulut API'lerinde seçili resimler de önizleme olarak iletilir. Ses ve video ekleri medya işlemi girdisidir. Otomatik ses çözümleme veya video anlama yapılmaz. Üretim sağlayıcısını değiştirirken önceki konuşmanın bir bölümünün yeni sağlayıcıya gideceğini dikkate al.
- Model içeren tek bağlantı istemciden seçili sağlayıcıya gider. Kişisel uygulama bir MCP sunucusu değildir. `core/mcp.mjs` yalnızca medya araçlarını sunar. Stüdyo her proje için ayrı bir stdio bağlantısı ve medya dizini açar. Paylaşılan MCP, HTTP veya CLI deposuna erişmez.
- CLI Agent Pool'a yerel RPC ile yalnız metin yanıtı istenir. Windows özel kurulumları için STUDIO_POOL_JS ve STUDIO_OPENCODE değişkenlerine tam dosya yolunu ver. API bağlantıları sabit HTTPS adreslerine gider. Sağlayıcılar arasında otomatik geçiş yoktur.
- Proje geçmişinde modelin önerdiği parametreler saklanır. Yeni model önerisinin doğruluğu garanti edilmez. Uygulamadan çıkarken render işlemlerinin bitmesini bekle.

## Doğrulama

`node --test test/studio.test.mjs` yalıtım, MCP üzerinden gerçek ses üretimi ve sağlayıcı sözleşmelerini sınar. `node studio/verify.mjs` yerel Chrome ve CLI Agent Pool ile, sanal mikrofon ve örnek model yanıtı kullanarak tarayıcı akışını doğrular.
