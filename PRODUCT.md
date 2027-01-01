# Media Engine

Media Engine, yerel araçlarla medya dosyaları üreten bir motor ve bu motor için bir çalışma alanıdır.

## Kullanıcı ve iş akışı

Medya hazırlayan kişi sonuçları görür, açar ve indirir. Yerel dosya seçebilir ya da tarayıcıdan ses kaydedebilir. Kaydı dinledikten sonra girdilere ekleyebilir veya silebilir. Adımlar metin yazmayı gerektirmez.

Harici ajanlar protokolleri kullanarak işleri motora gönderir. Kullanıcı konsoldan işlerin durumunu ve hatalarını görür, uygun işleri iptal eder veya yeniden dener. Adaptör kataloğu hangi araçların kullanılabildiğini gösterir.

## Arayüz ilkeleri

- Sık kullanılan iş akışı üretilen dosyalardan başlar. Girdilere aynı ekrandan erişilir.
- Dosya eklemek ve mikrofon kaydını yönetmek ayrı, doğrudan eylemlerdir.
- İş durumu, boş sonuçlar ve bağlantı sorunları açıkça görünür.
- Konsol Türkçe çalışır. Protokoller kaynak metinleriyle sunulur.
- Konsol tarayıcının yerel medya kontrollerini ve klavyeyle erişilebilir etkileşimleri kullanır.
