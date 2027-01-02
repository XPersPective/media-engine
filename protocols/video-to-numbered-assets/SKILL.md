---
name: video-to-numbered-assets
description: "Kaynak videodan numaralı görsel varlıklar çıkar."
---

# Videodan numaralı nesneler · v1
Harici model media_list ile kaynağı seçer. analysis-ffmpeg probe ve frames ile zaman kodlu kareler al. media_preview ile incele. Nesneleri ilk görülme zamanına göre sırala. Tekrarları birleştir, belirsizlikleri bildir. Her kare için crop regions içinde piksel kutusu, subject ve view belirt. Kırpma bir maske değildir. Sadece istenirse four-view-turnaround talimatlarını ayrıca oku. Nesne sayısı ile teslim sayısını ayrı raporla.
