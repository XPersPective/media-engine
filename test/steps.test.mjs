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
