import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {once,on} from 'node:events'
import WebSocket from 'ws'
import {cityOf} from './cities.js'
import {motion} from './room-motion.js'
import {create,tick,track,act} from './sim.js'

process.env.NODE_ENV='test'
delete process.env.DATABASE_URL
process.env.APP_ORIGIN='https://test.example'
const {default:app,snapshot}=await import('./server.js')
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
after(()=>app.close())
const url='ws://127.0.0.1:'+app.address().port+'/api/ws'
const connect=origin=>new WebSocket(url,{origin})

test('predicted actions respond immediately and reconcile exactly once',()=>{
  const host=create([1,2],123)
  host.t=1
  const view=()=>JSON.parse(snapshot(host)).s
  const local=motion(1),a=view()
  local.accept(a,0)
  const first=local.input(a,'right')
  const second=local.input(a,'jump')
  assert.equal(a.players[0].lane,1)
  assert.ok(a.players[0].jump>0)
  assert.equal(host.players[0].lane,0)
  assert.equal(host.players[0].jump,0)
  const delayed=view()
  local.accept(delayed,75)
  assert.equal(delayed.players[0].lane,1)
  assert.ok(delayed.players[0].jump>0)
  host.players[0].ack=first.seq
  const corrected=view()
  local.accept(corrected,100)
  assert.equal(corrected.players[0].lane,0)
  assert.ok(corrected.players[0].jump>0)
  host.players[0].ack=second.seq
  const synced=view()
  local.accept(synced,120)
  assert.deepEqual(synced,view())
  local.input(synced,'throw')
  assert.equal(synced.cash,host.cash)
  assert.equal(synced.players[0].score,0)
})

test('presentation clock absorbs packet jitter and stops during a long stall',()=>{
  const net=motion(1),s=create([1,2])
  s.t=2
  net.accept(s,0)
  let time=net.time(s,0,0)
  for(let i=1;i<=40;i++){
    if(i===7||i===8){s.t+=.05;net.accept(s,i*16)}
    const now=net.time(s,i*16,.016)
    assert.ok(now>=time&&now<=s.t+.15)
    time=now
  }
  assert.equal(time,s.t+.15)
})

test('four-runner snapshots preserve scores with a smaller payload',t=>{
  const state=create([1,2,3,4],7),road=track(state.seed)
  let before=0,after=0
  for(let i=0;i<720&&!state.end;i++){
    if(i%70===0)for(const p of state.players)act(state,p,'throw')
    tick(state,road)
    if(i%3||state.t<0)continue
    before+=Buffer.byteLength(JSON.stringify({kind:'state',s:state}))
    const packet=snapshot(state)
    after+=Buffer.byteLength(packet)
    const view=JSON.parse(packet).s
    assert.equal(view.cash,state.cash)
    assert.deepEqual(view.players.map(p=>p.score),state.players.map(p=>p.score))
    assert.deepEqual(view.players.map(p=>!p.cool),state.players.map(p=>!p.cool))
    assert.ok(Math.abs(view.d-state.d)<.001)
  }
  t.diagnostic('Per connection: '+before+' → '+after+' bytes')
  assert.ok(after<before*.9)
})

test('room handshake requires the configured game origin',async()=>{
  for(const origin of [undefined,'https://different.example']){
    const c=connect(origin)
    await assert.rejects(once(c,'open'),/403|401/)
  }
})

test('room codes have ten characters and the host controls starting',async t=>{
  const host=connect(process.env.APP_ORIGIN)
  const guest=connect(process.env.APP_ORIGIN)
  t.after(()=>{host.terminate();guest.terminate()})
  await Promise.all([once(host,'open'),once(guest,'open')])
  const receive=async c=>JSON.parse((await once(c,'message'))[0])
  host.send(JSON.stringify({kind:'create',city:2}))
  const {code}=await receive(host)
  assert.match(code,/^[A-HJ-NP-Z2-9]{10}$/)
  guest.send(JSON.stringify({kind:'join',code,city:4}))
  const first=await receive(guest)
  assert.equal(first.host,false)
  assert.equal(first.city,2)
  assert.equal(first.ids.length,2)
  guest.send(JSON.stringify({kind:'ready',ready:true}))
  assert.equal((await receive(guest)).ready.length,2)
  guest.send(JSON.stringify({kind:'start'}))
  guest.send(JSON.stringify({kind:'ready',ready:false}))
  assert.equal((await receive(guest)).kind,'lobby')
  guest.send(JSON.stringify({kind:'ready',ready:true}))
  assert.equal((await receive(guest)).city,2)
  const state=async socket=>{
    for await(const [data] of on(socket,'message',{signal:AbortSignal.timeout(5000)})){
      const m=JSON.parse(data)
      if(m.kind==='state')return m.s
    }
  }
  const both=Promise.all([state(host),state(guest)])
  host.send(JSON.stringify({kind:'start'}))
  const [a,b]=await both
  assert.equal(a.seed,b.seed)
  assert.equal(cityOf(a.seed),2)
})

test('unknown room codes are rejected',async t=>{
  const guest=connect(process.env.APP_ORIGIN)
  t.after(()=>guest.terminate())
  await once(guest,'open')
  guest.send(JSON.stringify({kind:'join',code:'ZZZZZZZZZZ'}))
  const message=JSON.parse((await once(guest,'message'))[0])
  assert.equal(message.kind,'error')
})
