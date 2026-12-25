import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,track,tick,act,power} from './sim.js'
import {foley} from './effects.js'
test('all damage values and impact sounds are distinct and finite',()=>{
  assert.equal(new Set(Object.values(power)).size,6)
  const signals=Object.keys(power).map(type=>foley(type))
  for(let samples of signals){
    assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
    assert.ok(samples.some(x=>Math.abs(x)>.3))
  }
  assert.equal(new Set(signals.map(a=>a.reduce((v,n)=>v+n*n,0))).size,6)
})
test('off-lane brick drops 16k and he takes back 4k only once',()=>{
  const s=create([1]),p=s.players[0];s.t=0;s.boss=1;p.item='Brick'
  act(s,p,'throw')
  for(let i=0;i<32;i++)tick(s,[])
  assert.equal(s.cash,12);assert.equal(s.snatched,0)
  assert.equal(s.drops[0].gross,16)
  for(let i=0;i<110;i++)tick(s,[])
  assert.equal(s.cash,12);assert.equal(p.score,12);assert.equal(s.snatched,4)
  assert.equal(s.drops.length,0)
})
test('a teammate interrupts the grab and saves money for the first thrower',()=>{
  const s=create([1,2]),[a,b]=s.players;s.t=0;a.item='Brick';a.x=a.lane=1
  act(s,a,'throw')
  for(let i=0;i<28;i++)tick(s,[])
  act(s,b,'throw')
  for(let i=0;i<50;i++)tick(s,[])
  assert.equal(s.cash,19);assert.equal(s.snatched,0)
  assert.equal(a.score,16);assert.equal(b.score,3);assert.equal(s.drops[0].saved,true)
})
test('all five pickups work and each throw pays once',()=>{
  for(const item of Object.keys(power).slice(0,5)){
    const s=create([1]),p=s.players[0];s.t=0
    tick(s,[{d:.1,type:item,lane:0}])
    assert.equal(p.item,item)
    act(s,p,'throw');act(s,p,'throw')
    for(let i=0;i<60;i++)tick(s,[])
    assert.equal(s.cash,power[item]+3)
    assert.equal(p.hits,1)
  }
})
test('spit needs alignment and the team shares earnings',()=>{
  const s=create([1,2]);s.t=0;s.players[1].lane=s.players[1].x=1
  for(let p of s.players)act(s,p,'throw')
  for(let i=0;i<45;i++)tick(s,[])
  assert.equal(s.cash,3);assert.equal(s.players[1].hits,0)
})
test('jump clears a barrier but not a bus',()=>{
  const s=create([1]),p=s.players[0];s.t=0;act(s,p,'jump')
  for(let i=0;i<25;i++)tick(s,[{d:2,type:'Fence',lane:0},{d:3,type:'Bus',lane:0}])
  assert.equal(p.bumps,1)
})
test('an idle player loses, an active team can win',()=>{
  for(let active of [false,true]){
    const s=create([1,2],45),road=track(s.seed)
    for(let i=0;i<4500&&!s.end;i++){
      if(active)for(let p of s.players){
        if(p.lane!==s.boss)act(s,p,s.boss>p.lane?'right':'left')
        act(s,p,'throw')
      }
      tick(s,road)
    }
    assert.equal(s.end,active?'won':'lost')
  }
})
