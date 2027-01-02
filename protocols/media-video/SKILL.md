---
name: media-video
description: "Hareketli görüntü, kurgu, animasyon ve video dönüşümünde imaj ve ilgili ses kurallarıyla uygula."
---

# Video anayasası

## Anlatı ve kurgu

Amaç, bakış açısı, izleyicinin bilmesi gereken bilgi ve bitiş duygusunu yaz. Öyküde istek, engel, seçim ve sonucu görünür kıl. Açıklamada iddia ile kanıtı, döngüde ilk ve son hareketi eşleştir. Soyut çalışmada ritim ve biçim dönüşümünü tanımla. Her plana bir işlev ver. Kurulum, eylem ve tepkiye okunacak kadar süre bırak. Görüleni gereksizce anlatan sözü, nedensiz tekrarı ve süs geçişini çıkar.

Plan listesine zaman aralığı, özne ve nesne durumu, kadraj, lens, eksen, kamera yolu, aksiyon, ses ve kesme gerekçesi ekle. Kesmenin iki yanında bakış, hareket yönü, eldeki nesne, ışık ve mekânı kontrol et. Eksen geçişini ara görüntü veya görünür hareketle kur. Eylem bir kez gerçekleşsin. Zaman sıçramasını seyirciye okunur kıl. Görüntü kesilirken devam eden konuşmayı bilerek koru.

## Hareket ve sahne

- İmaj kurallarını her kareye uygula. Parça uzunluğu, bağlantı, oran, ayrıntı ve malzeme aynı kimlikte kalsın. Örtülüp yeniden görünen nesneleri ve arka planı izle. Yüzme, titreme, doku kaynaması, tek karelik kırılma ve rastlantısal biçim değişimini reddet.
- Hareketi hazırlık, yük aktarımı, hızlanma, temas, yavaşlama ve devam hareketi olarak incele. Kütle, eklem sınırları, esneme ve ikincil hareket zamanı tutarlı olsun. Temas boyunca bağlı noktaları dünya koordinatında kilitle. Kamera hareketini ayırarak yüzey kaymasını ölç. Dönen parçanın yol ve hızını, tutuşu, çarpışmayı ve ağırlık merkezini kontrol et.
- Kamera hareketi bilgi veya duygu taşısın. Bilinçli sabit kadrajı koru. Pan, dolly, zoom ve odak değişiminin perspektif etkilerini ayır. Yakın ve uzak düzlemlerin paralaksını derinliğe bağla. Hız eğrisini planın temposuna göre seç, kazara duraklama ve kesme sıçramasını önle. Güvenli alanı altyazı ve oynatıcı katmanları açıkken tüm hareket boyunca kontrol et.

## Zaman ve teslim

Tek zaman tabanından kare, örnek, altyazı ve olay zamanlarını türet. Başlangıcı dahil, bitişi hariç aralıklarla boşluk ve çift kareyi önle. Kesilen veya hızlanan planla ona bağlı ses, maske ve yazıları birlikte taşı. Repliği gerçek sesle, ağız kapanışını durakla, etki sesini olayla eşleştir. Bilinçli ses köprüsünü belgele. Altyazıyı anlam birimlerinde böl. Konuşmacı, önemli ses, dil, okuma süresi, kontrast ve güvenli alanı denetle. Hızlı ışık değişimlerini önle.

Gerçek kodlanmış videoda çözünürlük, oran, kare hızı ve sayısı, zaman damgaları, süre, renk dönüşümü ve beklenen ses akışını kontrol et. İlk, orta, son, her kesmenin iki yanı, hızlı hareketler, temas öncesi ve sonrası ile en dar kadrajı kare kare incele. Normal hızda bütünü sesli ve sessiz izle. Sonda biriken eşzaman hatasını, siyah ya da donmuş kareyi, kesik heceyi, yinelenen döngü ucunu ve oynatıcıda arama hatasını reddet. Yalnız örnekleme yaptıysan kapsamını yaz.

## Planlar arası kayıt

Çok planlı üretimde kritik her varlık için continuityLedger listesine bir satır ekle. Filmde PREVIZ, sahne render işleminde scene altında sakla. id sabit kimlik, unit dünya birimi, reference ölçülen eksen ve kaynağı, byShot ise çekim sırasına göre her planın çıkış durumudur. Görünmese de son bilinen durumu sürdür. Bir sahnede başlayan geçişin önceki ve sonraki durumunu olay çizelgesinde belirt. size projeksiyondan bağımsız tasarım ölçüsüdür. Fiziksel birim yoksa tanımlı bir referansa göre oran kullan. Değişen size veya state için aynı satırda change alanında sebep ve olayı yaz. Kesme, kamera hareketi veya uzaklaşma tek başına fiziksel ölçü değişiminin gerekçesi olamaz.

```json
[{"id":"panel","unit":"cm","reference":"Kullanıcı çizimindeki kısa kenar","byShot":[{"size":40,"state":"kapalı"},{"size":40,"state":"açık","change":"İkinci planda menteşe döndü"},{"size":40,"state":"açık"}]}]
```

Motor, desteklenen çok planlı sahne ve film yollarında kaydın varlığını, sayıyı, kimlikleri ve değişim gerekçesini sınar. Kayıtta yer almayan nesneyi veya yazılı açıklamanın fiziksel doğruluğunu çıkaramaz. Çıktıyı ayrıca karşılaştır.

## Hareket ve örtüşme sınaması

Temas noktasını hareketli taşıyıcının kendi koordinatında tanımla. Yaklaşma, yüklenme, tutuş ve ayrılma süresince yön, normal, temas alanı, yüzeye göre kayma ve iç içe geçmeyi ayrı ölç. Tasarlanan toleransı çözünürlük ve ölçeğe bağla. Yakın kırpımı geniş planla karşılaştır. Serbest uçuşta tepe noktası, ivme ve inişte enerjinin nasıl sönümlendiği tutarlı olsun. Döngü sınırında konum ve hız yönünü birlikte karşılaştır. Başlangıç pozunu son kareye gereksizce kopyalama.

Geçişe girecek katmanları ilk göründükleri kareden önce hazırla. Çizim yenileme hızını teslim kare hızından ayır. Kare zamanını doğrudan seçerek baş, çeyrek, orta, üç çeyrek ve son kareyi tara. Sonra en hızlı değişimi, örtüşmeyi ve en uzun beklemeyi yoğun incele. Gerçek hız, yavaş oynatım ve yan yana kareler farklı sorunları gösterir. Son değişiklikten sonra kontrolü yenile.

Açıklayıcı videoda aynı kavramın görsel kimliğini koru. Önce ana iddiayı, ardından ilişkiyi, sonra ayrıntıyı göster. Veri hareketinde ara değer, etiket ve şekli aynı hesapla güncelle. Bilgi okunmadan kaldırma. Başlık ve altyazı bölgesinin hareket boyunca özneyle çakışıp çakışmadığını denetle.

## Poz, ritim ve anlatım biçimi

Önce izleyicinin anlaması gereken değişimi ve kamerada okunacak pozu seç. Kare çizelgesinde ana poz, ara poz, bekleme, ses vurgusu ve geçiş sürelerini kare numaralarıyla belirt. Büyük hareketin iki ucunu arka arkaya oynat. Bir karede fiziksel olarak gerçekleşemiyorsa geçiş hareketini yeniden kur. Süre daraldığında anlaşılması için gerekli ara pozu silmeden önce ikincil eylemleri azalt. Bilinçli ani stil değişimlerini işaretle.

Diyaloglu sahnede jesti sesin vurgusuna, tepkiyi dinleyenin kararına bağla. Sessiz sahnede ağırlık, çevre tepkisi, mekân sesi ve ışık eylemi açıklasın. Dış anlatıcıda söz ile görüntü birbirini tamamlasın. Her kesmede önceki duygunun yeni plana nasıl geçtiğini denetle.

Eksik veya sıçrayan hareketi ayrı ara. Özne dururken yakınlaşma, parçacıklar veya hareketli arka plan oyunculuğu kanıtlamaz. Bilinçli bekleme ile kazara donmayı ayır. Bağımsız izleyiciden açıklama vermeden önce algıladığı olay sırasını iste. Bulguyu ilgili karelerde yeniden üretmeden düzeltmeye dönüştürme.
