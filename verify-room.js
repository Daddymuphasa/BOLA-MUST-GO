import assert from 'node:assert/strict'
import WebSocket from 'ws'
const address=process.env.ROOM_URL||'ws://127.0.0.1:'+(process.env.PORT||4173)+'/api/ws'
const options={origin:new URL(address.replace(/^ws/,'http')).origin}
const host=new WebSocket(address,options)
let guest
const send=(c,kind,fields={})=>c.send(JSON.stringify({kind,...fields}))
function until(c,check){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Room timed out waiting for '+check)),15000)
    const read=data=>{
      const m=JSON.parse(data)
      if(check(m)){clearTimeout(timer);c.off('message',read);resolve(m)}
    }
    c.on('message',read)
  })
}
try{
  await new Promise(resolve=>host.once('open',resolve))
  send(host,'create')
  const {code}=await until(host,m=>m.kind==='lobby')
  guest=new WebSocket(address,options)
  await new Promise(resolve=>guest.once('open',resolve))
  guest.on('message',data=>{if(JSON.parse(data).kind==='error')console.error('Room join rejected')})
  send(guest,'join',{code})
  const lobby=await until(host,m=>m.ids?.length===2)
  assert.equal(lobby.host,true)
  assert.deepEqual(lobby.ready,[lobby.id])
  send(host,'start')
  send(guest,'ready',{ready:true})
  const waiting=await until(host,m=>m.kind==='lobby'&&m.ready.length===2)
  assert.deepEqual(waiting.ready,waiting.ids)
  send(host,'start')
  await until(host,m=>m.s?.t>0)
  send(host,'act',{key:'throw'});send(guest,'act',{key:'throw'})
  const frames=await Promise.all([host,guest].map(c=>until(c,m=>m.s?.cash===6)))
  assert.deepEqual(frames[0].s.players,frames[1].s.players)
  await until(host,m=>m.s?.players[0].item==='Egg')
  send(host,'act',{key:'right'})
  // The faster opening can deliver the egg before the initial throw cools down.
  await until(host,m=>m.s?.players[0].x===1&&m.s.players[0].cool===0)
  send(host,'act',{key:'throw'})
  const grabs=await Promise.all([host,guest].map(c=>until(c,m=>m.s?.snatched>0)))
  for(const frame of grabs){
    assert.equal(frame.s.cash,6+frame.s.drops.at(-1).amount);assert.equal(frame.s.cash,grabs[0].s.cash)
    assert.equal(frame.s.drops.at(-1).caught,true)
  }
  // The cash animation can expire before the first rice attack.
  const attacks=await Promise.all([host,guest].map(c=>until(c,m=>m.s?.rice)))
  assert.deepEqual(attacks[0].s.rice,attacks[1].s.rice)
  assert.equal(attacks[0].s.speed,attacks[1].s.speed)
  console.log('Both players saw the same speed, rice attack, hits, off-lane grab and team total.')
}finally{guest?.close();host.close()}
