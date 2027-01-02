import {test} from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
const run = vm.runInNewContext(readFileSync('engines/canvas2d/cinema.js','utf8')+'\nCinema.gaitStones')
const opts = {scale:0.62,legLen:82,clearance:14}
test('reject impossible walking gaps before first step',()=>{
  assert.throws(()=>run([[520,508],[646,490]],0,opts),/Unreachable/)
})
test('P06 planted feet stay put and both ankle targets fit the leg at every substep',()=>{
  const source=readFileSync('examples/kirmizi-baslikli-kiz/cinematic.html','utf8')
  const path=vm.runInNewContext(source.slice(source.indexOf('const COTTAGE_STONES'),source.indexOf('const COTTAGE_GROUND_TABLE'))+'COTTAGE_PATH')
  let last
  for(let n=0;n<=(path.length-1)*100;n++){
    const g=run(path,n/100,opts)
    assert.ok(g.nearFoot.contact || g.farFoot.contact)
    for(const [key,side] of [['nearFoot',4],['farFoot',-4]]){
      const f=g[key]
      assert.ok(Math.hypot(f.x-g.hip[0]-side*g.scale,f.y-g.hip[1]-14*g.scale)<=g.legLen-13*g.scale)
      if(f.contact && last?.[key].contact) assert.deepEqual(f,last[key])
    }
    last=g
  }
  assert.ok(last.arrived)
})

import {createRequire} from 'node:module'
import {documents} from '../core/skills.mjs'
const {validateDialogue}=createRequire(import.meta.url)('../adapters/visual-canvas2d/export.cjs')
test('film callers receive the four mandatory quality gates',()=>{
  const docs=documents({steps:[{adapter:'visual-canvas2d',operation:'film'}]})
  for(const [kind,heading] of Object.entries({
    common:'Üç ölçekte oran sözleşmesi',image:'Mekân ve sanat yönetimi kapısı',
    video:'Senaryo ve süreklilik kapısı',audio:'Söz, kimlik ve akustik süreklilik kapısı'
  })) assert.ok(docs.find(d=>d.file==='protocols/media-'+kind+'/SKILL.md')?.text.includes(heading))
})
test('dialogue identity and overlap are checked independently of ordering',()=>{
  const a={id:'one',start:0,end:20,speaker:'Kız',text:'Merhaba'}
  const b={...a,id:'two',start:10,end:22,speaker:' KIZ '}
  assert.throws(()=>validateDialogue([b,a],24),/overlapReason/)
  assert.throws(()=>validateDialogue([a,{...a,start:20,end:21}],24),/kimliği/)
  validateDialogue([a,{...b,speaker:'Yolcu'}],24)
  validateDialogue([a,{...b,overlapReason:'Anıdaki iç ses'}],24)
  validateDialogue([a,{...b,start:20}],24)
})
