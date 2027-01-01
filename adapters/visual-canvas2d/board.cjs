'use strict';
const h=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
module.exports=(p,video)=>`<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${h(p.title)} · Sinematik Planlar</title>
<style>
*{box-sizing:border-box}body{background:#10161d;color:#ebeee9;margin:auto;max-width:1340px;padding:3.5vw;font:16px/1.5 system-ui,sans-serif}
a{color:#ffca89;text-decoration-thickness:1px;text-underline-offset:4px}nav{display:flex;gap:18px;flex-wrap:wrap;margin:14px 0 24px;row-gap:8px}small,b{letter-spacing:.09em;text-transform:uppercase;font:600 12.5px/1.4 system-ui;color:#f9b578}
h1,h2{font:normal clamp(34px,5.5vw,76px)/1.08 Georgia,serif;margin:.25em 0}h2{font-size:clamp(26px,3vw,40px)}
p{max-width:82ch;color:#c9d3d8;margin:.4em 0}.refs,.frames{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(195px,100%),1fr));gap:12px;margin:18px 0}
img,video{display:block;width:100%}.refs img{background:#e4e2db;aspect-ratio:4/3;object-fit:contain;border-radius:6px}.frames img{border-radius:6px}
section{border-top:1px solid #2b3a46;padding:28px 0}figure{margin:0}figcaption{color:#aabcc6;margin:6px 0;font-size:13.5px}
dl{display:grid;grid-template-columns:138px 1fr;gap:7px;margin:14px 0}dt{color:#8ba3af}dd{margin:0}
details{margin:10px 0}summary{cursor:pointer;color:#ffca89;font-size:15px}
.players{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr));gap:14px;margin:16px 0}
.pbox{background:#090d13;border:1px solid #2b3a46;border-radius:10px;overflow:hidden}.pbox label{display:block;padding:7px 12px;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#f9b578;background:#141b24;border-bottom:1px solid #2b3a46}
video{max-width:100%;aspect-ratio:${p.width} / ${p.height};background:#080d14}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.chip{font-size:12px;padding:3px 9px;border-radius:99px;background:#1a2430;border:1px solid #2e4050;color:#d6e2e8}
table{width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;background:#131a23;border:1px solid #2b3a46;border-radius:8px;overflow:hidden}
th,td{padding:9px 12px;text-align:left;border-bottom:1px solid #222e39}th{color:#f9b578;font-size:12px;letter-spacing:.06em;text-transform:uppercase;background:#17202b}tr:last-child td{border-bottom:none}
.handoff{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin:14px 0;background:#131a23;border:1px solid #2b3a46;border-radius:8px;padding:12px 14px;font-size:13.5px}
.handoff strong{display:block;color:#ffca89;margin-bottom:2px;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
main{padding:12px 0}strong{color:#fcf6e8}a:hover{color:#fff}
@media(max-width:600px){dl{grid-template-columns:1fr}body{padding:5vw}}
@media print{body{background:white;color:#222}p,dd,dt,small,a,figcaption,strong{color:#222}section{break-inside:avoid}nav,video,iframe{display:none}}
</style>
<main id="top"><small>Sinematik Animatik · ${p.shots.length} plan · ${p.width} × ${p.height} · ${p.fps} fps · ${+(p.frames/p.fps).toFixed(3)} sn${p.hasAudio?' · Sesli':''}</small>
<h1>${h(p.title)}</h1><p><strong>${h(p.intent)}</strong></p><p>${h(p.source)}</p>
<nav><a href="film.html">Canlı önizleme</a>${video?'<a href="film.mp4">Film · MP4</a>':''}${p.subtitles?'<a href="'+h(p.subtitles)+'">Altyazı · SRT</a>':''}<a href="manifest.json">Plan verileri</a>${p.shots.map(s=>'<a href="#'+s.id+'">'+s.id+'</a>').join('')}</nav>
<div class="players">
  ${video?`<div class="pbox"><label>${p.hasAudio?'Sesli Final Film · MP4':'Sessiz Film · MP4'}</label><video src="film.mp4" controls playsinline preload="metadata"></video></div>`:''}
  <div class="pbox"><label>Canlı 2D Animatik · HTML5 Canvas</label><iframe title="Canlı animatik" src="film.html" allowfullscreen style="display:block;width:100%;border:0;aspect-ratio:${p.width}/${p.height}"></iframe></div>
</div>
${Array.isArray(p.dialogue)&&p.dialogue.length?`<h2>Diyalog ve ses zaman çizelgesi</h2><table><thead><tr><th>Süre</th><th>Konuşan</th><th>Replik</th></tr></thead><tbody>${p.dialogue.map(d=>`<tr><td>${(d.start/p.fps).toFixed(2)}–${(d.end/p.fps).toFixed(2)} sn</td><td><strong>${h(d.speaker)}</strong></td><td>“${h(d.text)}”</td></tr>`).join('')}</tbody></table>`:''}
<h2>Görsel referanslar</h2><p>${h(p.axis)}</p>
<div class="refs">${p.refs.map(r=>`<figure><a href="refs/${r.id}.png"><img src="refs/${r.id}.png" alt="${h(r.title)}"></a><figcaption>${h(r.title)} · <a href="refs/${r.id}.txt">Komut</a></figcaption></figure>`).join('')}</div>
<div class="handoff">
  <div><strong>1 · Kimlik Kilidi</strong>Önce <code>refs/*.png</code> ve <code>refs/*.txt</code> ile görüntü modelinde karakter görünüşünü sabitleyin.</div>
  <div><strong>2 · Plan Karesi (Görüntü)</strong>Tek kareli modelde <code>in.png</code>, çift kareli modelde <code>in.png + out.png</code> ve <code>image.txt</code> kullanın.</div>
  <div><strong>3 · Hareket (Video)</strong>Her planı ayrı gönderin: <code>guide.mp4</code> + <code>motion.txt</code>. Tüm filmi tek kesmesiz komutta üretmeyin.</div>
</div>
</main>
${p.shots.map(s=>`<section id="${s.id}"><small>${s.id} · kare ${s.start}–${s.end-1} · ${+s.duration.toFixed(3)} sn</small><h2>${h(s.title)}</h2><p>${h(s.intent)}</p>
<div class="frames">${[['Giriş',s.files.first,s.start],['Ana poz',s.files.hero,s.hero],['Çıkış',s.files.last,s.end-1]].map(([label,url,f])=>`<figure><a href="${url}"><img src="${url}" alt="${label}"></a><figcaption>${label} · ${f}</figcaption></figure>`).join('')}</div>
${s.lighting?`<div class="chips">${[['Ana Işık',s.lighting.key],['Dolgu',s.lighting.fill],['Kenar',s.lighting.rim],['Gölge',s.lighting.shadowDir],['Renk Isısı',s.lighting.colorTemp]].filter(([,v])=>v).map(([k,v])=>`<span class="chip"><b>${k}:</b> ${h(v)}</span>`).join('')}</div>`:''}
<dl>${[['Kadraj',s.camera.scale+' · '+s.camera.lensMm+' mm · '+s.camera.angle],['Kamera',s.camera.move],['Netlik',s.camera.focus],['Işık',s.light],['Devamlılık',s.continuity],['Referanslar',s.refs.join(' / ')]].map(([k,v])=>'<dt>'+k+'</dt><dd>'+h(v)+'</dd>').join('')}</dl>
${Array.isArray(s.dialogue)&&s.dialogue.length?`<p><strong>Diyalog:</strong> ${s.dialogue.map(d=>`${h(d.speaker)}: “${h(d.text)}”`).join(' · ')}</p>`:''}
<details><summary>Model komutlarını göster</summary><p>${h(s.image)}</p><p>${h(s.motion)}</p>${s.direction?`<p>${h(s.direction)}</p>`:''}</details>
<nav>${video?'<a href="'+s.files.clip+'">Planı izle (MP4)</a>':''}${s.files.contact?'<a href="'+s.files.contact+'">3’lü şerit</a>':''}<a href="${s.files.image}">Görsel komutu</a><a href="${s.files.motion}">Hareket komutu</a><a href="#top">Başa dön</a></nav></section>`).join('')}</html>`;
