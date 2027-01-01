# Target Architecture
Status: CONFIRMED
## Goal
Kullanıcı harici frontier modelle konuşacak. Model Media Engine araçlarını kullanarak medya üretip kullanıcıya teslim edecek. Platform içinde model olmayacak. Yönetim basit, kullanıcı dostu ve girişlerde mikrofonlu olacak.
## Target State
### runtime
- Harici ajan MCP/CLI/HTTP ile kataloğu okur, yapılandırılmış işleri başlatır, çıktıyı inceler. Takılabilir adaptörler, sürümlü protokoller, tekrar kullanılabilir varlıklar ve toplu işler.
### console
- Kullanıcı dosya veya mikrofon girdisi ekler, işleri ve sonuçları yönetir.
## Non-Goals
- Dahili planlayıcı, kurgu zaman çizelgesi, gizli ağ çağrıları.
## Open Decisions
- Kullanıcının tercih ettiği harici istemci ve isteğe bağlı ses motoru.
## Success Conditions
- Aynı iş tüm taşıyıcılarda görünür. Gerçek görsel, video, ses, SRT, RMS, teknik kontrol ve tekrar deneme testleri. Dar ekranda erişilebilir panel.
- Risk: Harici modelin sağlayabileceği geometri ve maske kalitesi. Bilinmeyen açıları çıkarılmış gibi gösterme.


## Kişisel istemci
- Kullanıcı ayrı bir web uygulamasında projeler, metin, mikrofon ve dosya girdileriyle CLI Agent Pool, OpenAI, Claude, OpenCode veya OpenRouter kullanabilir. Uygulama Media Engine'e MCP ile bağlanır. Harici istemci kendi bağlamını kullanır ve kişisel istemcinin modelini çağıramaz.
