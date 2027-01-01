---
name: Media Engine
description: "Çıktı odaklı yerel medya çalışma konsolu"
colors:
  canvas: "#101414"
  bar: "#141919"
  panel: "#181e1e"
  inset: "#131818"
  raised: "#202828"
  line: "#303b39"
  line-strong: "#465552"
  text: "#edf6f2"
  muted: "#a6b6b1"
  accent: "#99e8c7"
  accent-ink: "#132b22"
  accent-soft: "#213b31"
  error: "#ffb2ab"
  warning: "#f1ce8d"
typography:
  body:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  heading:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 650
    lineHeight: 1.2
  label:
    fontFamily: "Segoe UI, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  sm: "8px"
  md: "10px"
  lg: "14px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: "8px 12px"
    height: "44px"
  panel:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: "0"
---
# Design System: Media Engine

## Overview
**Creative North Star: "Sakin Operatör Konsolu"**

Arayüz, medya çıktılarının ve iş durumlarının hızlıca tarandığı yerel bir çalışma yüzeyidir. Koyu tonlar içerik için sakin bir zemin kurar; mint vurgu etkin gezinmeyi, ana eylemi ve klavye odağını birlikte işaretler. Bölümler tanıdık panel yapısını korur; süs yerine dosya, durum ve eylem görünürlüğü öne çıkar.

**Key Characteristics:**
- Çıktı galerisi ve işler ana çalışma alanını oluşturur.
- Girdi paneli aynı ekranda dosya yükleme ve mikrofon kaydı sunar.
- Türkçe arayüzde protokol içeriği kaynak metniyle gösterilir.

## Colors
Koyu yeşil-gri yüzeyler, açık metin ve tek mint vurgu ile okunaklı bir konsol kurar.
### Primary
- **Mint vurgu** (`#99e8c7`): Birincil eylem, seçili gezinme ve görünür klavye odağı.
### Neutral
- **Tuval** (`#101414`): Sayfa zemini.
- **Üst çubuk** (`#141919`), **panel** (`#181e1e`), **iç yüzey** (`#131818`) ve **yükseltilmiş yüzey** (`#202828`): İç içe içerik katmanları.
- **Metin** (`#edf6f2`) ve **ikincil metin** (`#a6b6b1`): Ana ve destekleyici içerik.
- **Çizgi** (`#303b39`) ve **güçlü çizgi** (`#465552`): Bölüm sınırları ve ikincil düğme kenarı.
- **Hata** (`#ffb2ab`) ve **uyarı** (`#f1ce8d`): Hata ve devam eden/kuyruktaki iş durumları.

## Typography
**Display / Body / Label-Mono Fonts:** Segoe UI, system-ui, sans-serif. Sistem yazı tipi arayüzü yerel ve işlevsel tutar; Consolas, monospace yalnızca ayrıntı içindeki protokol/metin bloklarında kullanılır.
### Hierarchy
- **Display** (650, `clamp(2rem, 4vw, 3.15rem)`, 1.12, `-.038em`): Sayfa başlığı.
- **Title** (650, 18px, `-.014em`): Panel başlığı.
- **Body** (400, 15px, 1.55): Varsayılan metin.
- **Label** (600, 14px, 1.25): Düğme, satır başlığı ve kısa denetim metni.
- **Meta** (400, 13px): Sayaç, durum ve yardımcı bilgi; sayısal değerlerde tabular rakam.

## Layout
Masaüstünde içerik 1248 px üst sınırla ortalanır; çalışma alanı esnek ana sütun ile 280–320 px girdi sütununu 24 px aralıkla eşler. Üst çubuk 72 px asgari yüksekliğe sahiptir. `800px` altında tek sütuna geçilir ve girdiler ilk sıraya alınır; `520px` altında yatay boşluk 16 px olur. Yerleşimde 4/8 px temel adım; 16 ve 24 px panel içi/kolon aralıkları kullanılır. Galeri kartları esnek 200 px alt sınırını, dar ekranda iki sütunu izler.

## Elevation & Depth
Gölge kullanılmaz. Tuval, panel, iç ve yükseltilmiş tonlar; 1 px çizgi sınırlarıyla düz katmanlama sağlar. Modal arka planı `rgb(4 9 8 / .78)` ile çevresinden ayrılır.

## Shapes
Panel köşesi 14 px; düğme ve gezinme yüzeyi 8 px; kart 10 px yuvarlaktır. İnce çizgiler panel sınırlarını tanımlar. Görsel kartları 16:9 oranını korur, medya ayrıntı penceresinde alana sığar. Odak halkası 2 px mint çizgidir ve 3 px dışarı taşar.

## Components
- **Gezinme:** 42 px asgari yükseklikte ikon ve kısa etiket; seçili sayfa mint metin ve yumuşak mint yüzeyle belirtilir. Dar ekranda 44 px olur.
- **Panel ve galeri:** 65 px başlıklı panel, çizgiyle ayrılan içerik; boş galeri merkezlenmiş özel dalga işareti ve açıklama taşır. Dar ekranda başlık 56 px'e iner.
- **Birincil düğme:** 44 px, mint dolgu ve koyu yazı; hover'da `#b6f4dc` olur.
- **İkincil düğme:** Şeffaf/koyu yüzey, güçlü çizgi ve açık metin; hover'da yükseltilmiş yüzeye geçer.
- **İş ve katalog satırı:** 65 px asgari yükseklik, ince ayraç, esnek metin ve sağda durum/eylemler; durum rengi tamamlandı, hata ve bekleyen/çalışan ayrımını taşır.
- **Kayıt önizlemesi:** Yerel `audio` kontrolleri, ekle ve sil eylemlerinden önce gelir; kayıt zamanı tabular rakamla gösterilir.
- **Ayrıntı penceresi:** 760 px üst sınır, çizgili başlık/altbilgi; medya en fazla pencere yüksekliğinin yüzde 58'ini kullanır.

## Do's and Don'ts
### Do:
- **Do** ana eylemde mint (`#99e8c7`) ve koyu mürekkep (`#132b22`) eşlemesini koru.
- **Do** klavye odağını 2 px mint dış çizgi ve 3 px boşlukla görünür tut.
- **Do** iş durumlarını metin ve renkle birlikte göster.
### Don't:
- **Don't** gölge ekleyerek mevcut düz katmanlamayı değiştirme.
- **Don't** girdi ekleme ve mikrofon kaydını tek belirsiz eylemde birleştirme.

