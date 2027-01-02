// Node 22+, puppeteer-core. Use only with a trusted, local, self-contained film.
// v2.1: adds optional --audio=<wav|mp3>, dialogue/SRT export, per-shot contact strips, lighting/model metadata (100% v2 compatible).
'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process'),{once}=require('node:events'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');

function fmtSrtTime(sec){
  const ms=Math.max(0,Math.round(sec*1000));
  const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),s=Math.floor((ms%60000)/1000),r=ms%1000;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')},${String(r).padStart(3,'0')}`;
}

function validateDialogue(lines,frames){
 assert(Array.isArray(lines),'Diyalog listesi gerekli');
 const ids=new Set(),last=new Map();
 for(const d of [...lines].sort((a,b)=>a.start-b.start)){
  assert(typeof d.speaker==='string' && d.speaker.trim() && typeof d.text==='string' && d.text.trim(),'Eksik diyalog');
  assert(Number.isInteger(d.start)&&Number.isInteger(d.end)&&d.start>=0&&d.start<d.end&&d.end<=frames,'Geçersiz diyalog aralığı');
  if(d.id!==undefined){
   assert(typeof d.id==='string'&&d.id.trim()&&!ids.has(d.id.trim()),'Geçersiz veya yinelenen replik kimliği');
   ids.add(d.id.trim());
  }
  const key=d.speaker.trim().normalize('NFC').toLocaleLowerCase('tr');
  const until=last.get(key)??0;
  if(d.start<until)assert(typeof d.overlapReason==='string'&&d.overlapReason.trim().length>=4,'Aynı konuşmacının çakışan replikleri için overlapReason gerekli');
  last.set(key,Math.max(until,d.end));
 }
}


function validate(p){
 const int=Number.isInteger,seen=new Set(),refs=new Set(),valid=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,55}$/i.test(id)&&!(/^(aux|com[0-9]|lpt[0-9]|nul|con|prn|refs)$/i.test(id));
 function check(o,list){for(const k of list)assert(typeof o?.[k]==='string'&&o[k].trim(),k+' eksik')}
 check(p,['title','source','intent','axis','style','avoid']);
 assert([2,2.1].includes(p.version)&&[12,24].includes(p.fps)&&int(p.frames)&&p.frames>0);
 assert([p.width,p.height].every(n=>int(n)&&n>0&&n%2===0));
 assert(Array.isArray(p.refs)&&Array.isArray(p.shots)&&p.shots.length);
 for(const ref of p.refs){
  check(ref,['title','role','prompt']);
  assert(['identity','setting','prop','expression'].includes(ref.role),'Geçersiz referans türü '+ref.id);
  assert(valid(ref.id)&&!refs.has(ref.id.toLowerCase()));refs.add(ref.id.toLowerCase())
 }
 let cursor=0;
 for(const q of p.shots){
  assert(valid(q.id)&&!seen.has(q.id.toLowerCase()),'Geçersiz veya yinelenen plan');seen.add(q.id.toLowerCase());
  assert([q.start,q.hero,q.end].every(int)&&q.start===cursor&&q.start<=q.hero&&q.hero<q.end,'Kare aralığı '+q.id);cursor=q.end;
  check(q,['title','intent','light','image','motion','continuity']);check(q.camera,['scale','angle','move','focus']);assert(Number.isFinite(q.camera.lensMm)&&q.camera.lensMm>0);
  assert(Array.isArray(q.refs)&&q.refs.every(id=>p.refs.some(x=>x.id===id)),'Eksik referans '+q.id)
 }
 require('../../core/continuity.mjs').checkContinuity(p.continuityLedger,p.shots.length);
 assert.equal(cursor,p.frames,'Son kare uyuşmuyor');
 for(const c of p.soundCues||[]){
  check(c,['cue']);assert(int(c.start)&&int(c.end)&&c.start>=0&&c.start<c.end&&c.end<=cursor,'Geçersiz ses aralığı')
 }
 validateDialogue(p.dialogue??[],cursor);
 for(const r of p.adaptation||[]){
  check(r,['detail','status']);assert(['verilen','doğrulanan','yorum'].includes(r.status));
  if(r.status==='doğrulanan')check(r,['source']);
  assert(Array.isArray(r.shots)&&r.shots.length&&r.shots.every(id=>p.shots.some(q=>q.id===id)),'Uyarlama kaydında hatalı plan')
 }
 return p
}
module.exports={validate,validateDialogue};

function exec(name,args,cwd){
 const r=spawnSync(name,args,{cwd,encoding:'utf8',windowsHide:true});if(r.error)throw r.error;if(r.status!==0)throw Error(r.stderr);return r.stdout
}
const png=s=>{assert(s.startsWith('data:image/png;base64,'));return Buffer.from(s.split(',')[1],'base64')};

// The exported film must survive being copied out of the repo: relative
// <script src="../../../engines/canvas2d/core.js"> breaks the moment the
// destination directory changes, which silently killed a whole render round.
// Inline the engine files so the artifact is self-contained.
function inlineEngineScripts(html,filmPath){
  return html.replace(/<script\s+src=["']([^"']+)["']\s*><\/script>/g,(m,src)=>{
    if(/^(?:https?:)?\/\//.test(src))return m;
    let abs;
    try{abs=path.resolve(path.dirname(filmPath),src)}catch{return m}
    if(!fs.existsSync(abs)||!abs.toLowerCase().endsWith('.js'))return m;
    const code=fs.readFileSync(abs,'utf8');
    if(code.includes('</script'))return m;
    return '<script>/* inlined from '+src.replace(/\*/g,'')+' */\n'+code+'\n</script>';
  });
}

function loadPuppeteer(){
  const tryList=[
    process.env.PREVIZ_PUPPETEER,
    'puppeteer-core',
    path.join(__dirname,'..','..','node_modules','puppeteer-core'),
  ].filter(Boolean);
  for(const p of tryList){try{return require(p)}catch{}}
  throw Error('puppeteer-core bulunamadı. PREVIZ_PUPPETEER ayarlayın.');
}

function buildLightingLine(q){
  if(!q.lighting) return '';
  const L=q.lighting;
  return [
    L.key?`Key light: ${L.key}`:'',
    L.fill?`Fill: ${L.fill}`:'',
    L.rim?`Rim: ${L.rim}`:'',
    L.shadowDir?`Shadows: ${L.shadowDir}`:'',
    L.colorTemp?`Color temp: ${L.colorTemp}`:''
  ].filter(Boolean).join('. ');
}

// Determinism lint: a frame must be a pure function of its frame index.
// core.js exposes a seeded rng(); Math.random() would make every render differ.
function lintDeterminism(src){
  const bad=[];
  if(/Math\.random\s*\(/.test(src))bad.push('Math.random() — tohumlanmamış rastgelelik (core.js rng(seed) kullan)');
  if(/Date\.now\s*\(|performance\.now\s*\(/.test(src)&&!/requestAnimationFrame/.test(src))bad.push('Date.now()/performance.now() — kare determinizmi bozulur');
  return bad;
}

async function run(){
 const rawArgs=process.argv.slice(2);
 let stills,video=false,audioFile=null,approval;const pos=[];
 for(const a of rawArgs){
   if(a.startsWith('--skills=')) approval=a.slice('--skills='.length);
   else if(a.startsWith('--stills=')) stills=a.slice(9).split(',').map(Number);
   else if(a==='--video') video=true;
   else if(a.startsWith('--audio=')) audioFile=path.resolve(a.slice('--audio='.length));
   else pos.push(a);
 }
 const {authorizeExport}=await import('../../core/engine.mjs');
 const proof=approval ? JSON.parse(fs.readFileSync(approval==='-'?0:approval,'utf8')) : null;
 authorizeExport([{adapter:'visual-canvas2d',operation:'film'}],proof);
 let [film,dest]=pos;
 assert(film&&dest,'node export.cjs film.html yeni-klasor [--video] [--audio=ses.wav]');
 film=fs.realpathSync(film);dest=path.resolve(dest);assert(!fs.existsSync(dest),'Yeni bir çıktı dizini seçin.');
 const detViolations=lintDeterminism(fs.readFileSync(film,'utf8'));
 if(detViolations.length)throw Error('Determinism ihlali: '+detViolations.join(' | '));
 if(audioFile){assert(fs.existsSync(audioFile),'Ses dosyası bulunamadı: '+audioFile);assert(video,'--audio için --video gereklidir.')}
 const pp=loadPuppeteer();
 const chrome=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].find(f=>f&&fs.existsSync(f));
 assert(chrome,'CHROME_PATH ayarlayın');if(video){exec('ffmpeg',['-version']);exec('ffprobe',['-version'])}
 const browser=await pp.launch({executablePath:chrome,headless:true,args:['--disable-background-networking','--mute-audio']});
 try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',err=>errors.push(err.message));await page.setOfflineMode(true);
 await page.goto(pathToFileURL(film).href+'?still',{timeout:120000,waitUntil:'load'});
 await page.waitForFunction(()=>window.__ready||window.__error,{timeout:90000}).catch(e=>{throw Error(errors.length?errors.join('\n'):e.message)});
 const [plan,n,fps,w,h,err]=await page.evaluate(()=>[window.PREVIZ,window.__NDRAW,window.__fps,document.querySelector('#c').width,document.querySelector('#c').height,window.__error]);
 assert(!err,err);validate(plan);assert.deepEqual([plan.frames,plan.fps,plan.width,plan.height],[n,fps,w,h]);
 const save=(f,data)=>fs.writeFileSync(path.join(dest,f),data);
 const frame=async i=>png(await page.evaluate(i=>{window.__drawFrame(i);return document.getElementById('c').toDataURL('image/png')},i));
 if(stills){
  assert(!video && stills.length<=64 && stills.every(i=>Number.isInteger(i)&&i>=0&&i<n),'Invalid still preview');
  fs.mkdirSync(dest,{recursive:true});
  for(const i of stills)save('frame-'+i+'.png',await frame(i));
  assert.equal(errors.length,0,errors.join('\n'));
  save('preview.json',JSON.stringify({previewOnly:true,stills,fps,w,h}));
  return;
 }
 fs.mkdirSync(path.join(dest,'refs'),{recursive:true});
 save('film.html',inlineEngineScripts(fs.readFileSync(film,'utf8'),film));
 save('film.source.html',fs.readFileSync(film,'utf8'));
 for(const r of plan.refs){
  save('refs/'+r.id+'.png',png(await page.evaluate(id=>window.__ref(id),r.id)));save('refs/'+r.id+'.txt',r.prompt+'\n');
 }
 // Export SRT subtitles when dialogue is present
 if(Array.isArray(plan.dialogue)&&plan.dialogue.length){
   const srt=plan.dialogue.map((d,idx)=>`${idx+1}\n${fmtSrtTime(d.start/fps)} --> ${fmtSrtTime(d.end/fps)}\n${d.speaker}: ${d.text}\n`).join('\n');
   save('subtitles.srt',srt);
   plan.subtitles='subtitles.srt';
 }
 const clips=[];let ticks=0;
 for(let q of plan.shots){
  let folder=path.join(dest,q.id);fs.mkdirSync(folder);
  let len=q.end-q.start,s=q.id+'/',first=await frame(q.start);
  save(s+'in.png',first);save(s+'hero.png',await frame(q.hero));save(s+'out.png',await frame(q.end-1));assert(first.equals(await frame(q.start)),q.id+' ileri geri kare tutarsız');
  q.duration=len/fps;q.files={first:s+'in.png',hero:s+'hero.png',last:s+'out.png',image:s+'image.txt',motion:s+'motion.txt'};
  // Compose 3-panel contact strip (in | hero | out) inside browser canvas
  const stripB64=await page.evaluate(([a,b,c])=>{
    const src=document.getElementById('c'),cw=src.width,ch=src.height;
    const tw=Math.min(640,cw),th=Math.round(tw*ch/cw),gap=8;
    const out=document.createElement('canvas');out.width=tw*3+gap*2;out.height=th;
    const ctx=out.getContext('2d');ctx.fillStyle='#080d14';ctx.fillRect(0,0,out.width,out.height);
    [a,b,c].forEach((fi,idx)=>{window.__drawFrame(fi);ctx.drawImage(src,idx*(tw+gap),0,tw,th);
      ctx.fillStyle='rgba(0,0,0,.62)';ctx.fillRect(idx*(tw+gap)+8,8,72,22);
      ctx.fillStyle='#ffefcf';ctx.font='600 12px system-ui';ctx.fillText(['IN','HERO','OUT'][idx]+' '+fi,idx*(tw+gap)+14,23);});
    return out.toDataURL('image/png').split(',')[1];
  },[q.start,q.hero,q.end-1]);
  save(s+'contact.png',Buffer.from(stripB64,'base64'));q.files.contact=s+'contact.png';

  const dlg=(plan.dialogue||[]).filter(d=>d.end>q.start&&d.start<q.end);
  if(dlg.length) q.dialogue=dlg;

  let ref=q.refs.map(id=>'refs/'+id+'.png'),avoid=plan.avoid,lightLine=buildLightingLine(q);
  let imgLines=[
    plan.style,
    q.image,
    q.camera.lensMm+' mm lens feel. '+plan.width+' by '+plan.height+'.',
    q.direction||[q.camera.angle,q.camera.scale,q.camera.focus,q.light].join('. '),
    lightLine,
    avoid
  ].filter(Boolean);
  save(q.files.image,imgLines.join('\n')+'\n');

  let dlgLine=dlg.length?'Dialogue/lip-sync cues: '+dlg.map(d=>`${d.speaker} (${((Math.max(d.start,q.start)-q.start)/fps).toFixed(2)}s-${((Math.min(d.end,q.end)-q.start)/fps).toFixed(2)}s): "${d.text}"`).join(' | '):'';
  let motLines=[
    q.motion,
    q.duration.toFixed(3)+' s, '+fps+' fps reference. Single shot.',
    q.direction||[q.camera.move,q.camera.focus,q.light,q.continuity].join('. '),
    lightLine,
    dlgLine,
    avoid
  ].filter(Boolean);
  save(q.files.motion,motLines.join('\n')+'\n');

  if(video){
    let now=Date.now();
    const enc=spawn('ffmpeg',['-v','error','-f','image2pipe','-framerate',String(fps),'-c:v','mjpeg','-i','-','-an','-c:v','libx264','-vf','format=yuv420p','-bf','0','-threads','4','-preset','veryfast','-crf','16','-movflags','+faststart','guide_raw.mp4'],{cwd:folder,windowsHide:true,stdio:['pipe','ignore','inherit']});
    enc.stdin.on('error',()=>{});let done=once(enc,'exit');
    try{
     for(let j=q.start;j<q.end;j+=6){
       const list=await page.evaluate(([j,z])=>{let ret=[];for(let f=j;f<z;f++){window.__drawFrame(f);ret.push(document.getElementById('c').toDataURL('image/jpeg',.955).split(',')[1])}return ret},[j,Math.min(j+6,q.end)]);
       for(const str of list){assert(!enc.stdin.destroyed,'FFmpeg durdu');if(!enc.stdin.write(Buffer.from(str,'base64')))await Promise.race([once(enc.stdin,'drain'),done])}
     }
    } finally{enc.stdin.end()}
    assert.equal((await done)[0],0);
    if(audioFile){
      exec('ffmpeg',['-v','error','-y','-i','guide_raw.mp4','-ss',(q.start/fps).toFixed(4),'-t',(len/fps).toFixed(4),'-i',audioFile,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','160k','-ar','48000','-af','apad','-t',(len/fps).toFixed(4),'-movflags','+faststart','guide.mp4'],folder);
      fs.unlinkSync(path.join(folder,'guide_raw.mp4'));
    } else {
      fs.renameSync(path.join(folder,'guide_raw.mp4'),path.join(folder,'guide.mp4'));
    }
    q.files.clip=s+'guide.mp4';clips.push("file '"+q.files.clip+"'");
    ticks+=Date.now()-now;
  }
  save(s+'plan.json',JSON.stringify({...q,refs:ref},null,2));console.log(q.id,q.start,q.end-1)
 }
 if(video){
   save('clips.txt',clips.join('\n')+'\n');
   if(audioFile){
     exec('ffmpeg',['-v','error','-y','-f','concat','-safe','1','-i','clips.txt','-i',audioFile,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','192k','-ar','48000','-af','apad','-t',(n/fps).toFixed(4),'-movflags','+faststart','film.mp4'],dest);
     plan.hasAudio=true;
   } else {
     exec('ffmpeg',['-v','error','-y','-f','concat','-safe','1','-i','clips.txt','-c','copy','-movflags','+faststart','film.mp4'],dest);
   }
   for(const [file,count] of [['film.mp4',n],...plan.shots.map(q=>[q.files.clip,q.end-q.start])]){
    let s=JSON.parse(exec('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=nb_read_frames,width,height,duration','-of','json',file],dest)).streams[0];
    assert.deepEqual([+s.nb_read_frames,s.width,s.height],[count,w,h]);assert(Math.abs(+s.duration-count/fps)<2/fps,file)
   }
   console.log('encode_ms',ticks)
 }
 assert.equal(errors.length,0,errors.join('\n'));save('manifest.json',JSON.stringify(plan,null,2));
 // Quality gate: a mediocre film must NOT ship as "done".
 const gate=path.join(path.resolve(__dirname,'..','..'),'scripts','quality-gate.mjs');
 if(video){
   const {inspectMotion}=await import('../../core/motion-review.mjs');
   save('motion-review.json',JSON.stringify(await inspectMotion(path.join(dest,'film.mp4'),plan),null,2));
   const gr=spawnSync(process.execPath,[gate,dest],{encoding:'utf8',windowsHide:true});
   console.log(((gr.stdout||'')+(gr.stderr||'')).trim());
   if(gr.status!==0) throw Error('KALİTE KAPISI: film reddedildi.')
 }
 save('index.html',require('./board.cjs')(plan,video));console.log('OK',dest)
 } finally {await browser.close()}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1})
