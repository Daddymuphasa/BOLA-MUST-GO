import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {once,on} from 'node:events'
import WebSocket from 'ws'
import {cityOf} from './cities.js'

process.env.NODE_ENV='test'
delete process.env.DATABASE_URL
process.env.APP_ORIGIN='https://test.example'
const {default:app}=await import('./server.js')
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
after(()=>app.close())
const url='ws://127.0.0.1:'+app.address().port+'/api/ws'
const connect=origin=>new WebSocket(url,{origin})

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
