import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,track,tick,act,power,chaseSpeed,drivingLane} from './sim.js'
import {foley} from './effects.js'
import {taunts,dialogue,boostSeconds,replyDelay,updateTaunt} from './taunts.js'

test('speech cycles shuffle all recordings without repeats and replay by seed',()=>{
  function order(seed){
    const s=create([1],seed),out=[]
    for(let i=0;i<taunts.length*3;i++){
      s.t=s.nextTalk
      updateTaunt(s)
      assert.notEqual(s.talk.index,out.at(-1))
      out.push(s.talk.index)
      if(out.length%taunts.length===0)assert.equal(new Set(out.slice(-taunts.length)).size,taunts.length)
    }
    return out
  }
  assert.deepEqual(order(42),order(42))
  assert.notDeepEqual(order(42),order(9999))
})
import {statSync} from 'node:fs'
import {cities,citySeed,cityOf,cityRange} from './cities.js'
test('city seeds keep legacy Lagos runs and reproduce five distinct, traversable routes',()=>{
  assert.equal(cityOf(cityRange-1),0)
  assert.equal(citySeed(0,128),128)
  assert.throws(()=>citySeed(-1,30))
  assert.throws(()=>citySeed(5,30))
  const layouts=new Set()
  for(const [id] of cities.entries()){
    const seed=citySeed(id,128)
    assert.equal(cityOf(seed),id)
    const road=track(seed),snapshot=track(seed)
    layouts.add(JSON.stringify(road))
    for(let d=0;d<4500;d+=43){
      road.extend(d)
      snapshot.extend(d+19)
      for(const row of road.filter(o=>o.d>=d&&o.d<d+80)){
        assert.ok(snapshot.some(o=>o.d===row.d&&o.lane===row.lane&&o.type===row.type))
        if(row.clearLane!==undefined)assert.notEqual(drivingLane(road,row.d),row.lane)
      }
    }
  }
  assert.equal(layouts.size,5)
})
test('recorded challenges leave room for the hit cry before the comeback and never restart',()=>{
  for(const [index,q] of taunts.entries()){
    assert.ok(statSync(new URL(q.file,import.meta.url)).size>0)
    const talk={index,start:0,end:q.seconds}
    assert.equal(q.captions[0][0],0)
    const early=1+boostSeconds
    const start=1+replyDelay
    for(const [at,line] of q.captions){
      assert.ok(at<q.seconds)
      assert.deepEqual(dialogue(talk,0,at),{file:q.file,offset:at,line})
    }
    assert.equal(dialogue(talk,0,talk.end).line,'')
    assert.ok(statSync(new URL(q.replyFile,import.meta.url)).size>0)
    const banter={...talk,banter:true}
    assert.ok(statSync(new URL(q.banter.replyFile,import.meta.url)).size>0)
    assert.deepEqual(dialogue(banter,early,start),{file:q.banter.replyFile,offset:0,line:q.banter.reply})
    assert.equal(dialogue(banter,early,start+q.banter.replySeconds+.01).line,'')
    if(q.alternate){
      const alt={...talk,alternate:true}
      assert.ok(statSync(new URL(q.alternate.replyFile,import.meta.url)).size>0)
      assert.equal(dialogue(alt,early,start).file,q.alternate.replyFile)
      assert.equal(dialogue(alt,early,start+q.alternate.replySeconds+.01).line,'')
    }
    assert.deepEqual(dialogue(talk,early,1),{line:'Yé!'})
    assert.deepEqual(dialogue(talk,early,start),{file:q.replyFile,offset:0,line:q.reply})
    assert.deepEqual(dialogue(talk,early,start+q.replySeconds+.01),{line:''})
    const late=talk.end+1
    assert.equal(dialogue(talk,late+boostSeconds,late+replyDelay+.1).line,q.reply)
    assert.equal(dialogue(talk,early,early).line,'')
  }
})
test('all damage values and impact sounds are distinct and finite',()=>{
  assert.equal(new Set(Object.values(power)).size,6)
  const signals=[...Object.keys(power),'Rice','Bus','Fence','Throw','Horn'].map(type=>foley(type))
  for(let samples of signals){
    assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
    assert.ok(samples.some(x=>Math.abs(x)>.3))
  }
  assert.equal(new Set(signals.map(a=>a.reduce((v,n)=>v+n*n,0))).size,signals.length)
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
test('speed ramps early and keeps rising beyond the former 20 m/s ceiling',()=>{
  assert.equal(chaseSpeed(0),11)
  assert.ok(chaseSpeed(20)>11.4)
  assert.ok(chaseSpeed(0,30)>16 && chaseSpeed(0,30)<17)
  assert.ok(chaseSpeed(0,60)>19 && chaseSpeed(0,60)<21)
  assert.ok(chaseSpeed(0,120)>chaseSpeed(0,60))
  assert.ok(chaseSpeed(400,60)>chaseSpeed(0,60)+5)
  assert.ok(chaseSpeed(400)>16)
  assert.ok(chaseSpeed(1000)>20)
  for(const cash of [2000,10000,24000,100000]){
    assert.ok(chaseSpeed(cash+20)>chaseSpeed(cash))
    assert.equal(chaseSpeed(cash+19),chaseSpeed(cash))
  }
})
test('without cash, rice and traffic intensify but every bag can still be jumped',()=>{
  for(const seed of [1,45,117]){
    const s=create([1],seed),p=s.players[0],road=track(seed)
    s.t=0
    let firstHalf=0,firstDistance=0
    for(let i=1;i<=3600;i++){
      const next=road.find(o=>o.clearLane!==undefined&&o.d>p.d)
      if(next&&next.clearLane!==p.lane)act(s,p,next.clearLane>p.lane?'right':'left')
      if(s.rice&&s.rice.d>p.d&&s.rice.d-p.d<p.speed*.36)act(s,p,'jump')
      const count=s.throws
      tick(s,road)
      if(count!==s.throws){
        assert.ok(s.rice.d-p.d>s.speed*.95)
        assert.ok(road.every(o=>power[o.type]||Math.abs(o.d-s.rice.d)>=3.4))
      }
      if(i===1800){firstHalf=s.throws;firstDistance=s.d}
    }
    assert.ok(firstHalf>=8&&s.throws-firstHalf>firstHalf)
    assert.ok(s.d-firstDistance>firstDistance*1.3)
    assert.equal(p.crash,undefined)
    assert.equal(s.ride,0)
  }
})
test('endless road follows cash milestones and stays bounded across 15 minutes',()=>{
  const s=create([1],45),p=s.players[0],road=track(s.seed)
  s.t=0
  for(let i=1;i<=54000;i++){
    s.cash=Math.floor(i/900)*20
    const next=road.find(o=>!power[o.type]&&o.d>p.d)
    if(next){
      const safe=[0,-1,1].find(l=>!road.some(o=>o.d===next.d&&o.lane===l))
      if(safe!==p.lane)act(s,p,safe>p.lane?'right':'left')
    }
    if(p.recover)act(s,p,'jump')
    tick(s,road)
    assert.equal(s.level,Math.floor(i/900))
    assert.equal(s.ride,Math.min(2,s.level))
    assert.equal(s.escort,s.level>=3?1:0)
  }
  assert.equal(s.escort,1);assert.ok(road.length<30);assert.ok(s.d>22000)
  assert.ok(s.speed>32)
  assert.ok(s.nextRice>s.t-5,'rice attacks continue on dense roads at high speed')
})
test('point blank brick removes weakened escort and pays a bounty',()=>{
  const s=create([1]),p=s.players[0]
  s.t=45;s.cash=60;s.level=3;s.ride=2;s.escort=1;s.armor=1;p.d=2.5;p.item='Brick'
  act(s,p,'throw')
  for(let i=0;i<24;i++)tick(s,[])
  assert.equal(s.escort,0);assert.equal(s.cash,123);assert.equal(p.score,63)
})
test('rice slows one player, timed jump recovers and closes the gap',()=>{
  const s=create([1,2]),[a,b]=s.players;s.t=0;b.x=b.lane=1
  s.rice={t:-1,lane:0,d:.1}
  for(let i=0;i<35;i++)tick(s,[])
  assert.ok(a.d<b.d&&a.slow>0&&!b.slow)
  act(s,a,'jump');assert.ok(a.boost&&!a.slow)
  for(let i=0;i<90;i++)tick(s,[])
  assert.ok(a.d>b.d)
})
test('repeated missed recoveries lose the chase',()=>{
  const s=create([1],45),road=track(45)
  for(let i=0;i<3600&&!s.end;i++)tick(s,road)
  assert.equal(s.end,'lost')
})

test('no timed upgrades, every 20k increases speed and 20k unlocks a full keke',()=>{
  const s=create([1,2]),[a,b]=s.players
  s.t=900;s.cash=19
  tick(s,[])
  assert.equal(s.ride,0)
  assert.equal(chaseSpeed(19),chaseSpeed(0))
  for(let i=20;i<=4000;i+=20)assert.ok(chaseSpeed(i)>chaseSpeed(i-1))
  assert.equal(s.speed,chaseSpeed(19,s.t))
  b.item='Stone';act(s,b,'throw')
  for(let i=0;i<23;i++)tick(s,[])
  assert.equal(s.ride,1);assert.equal(s.armor,5)
  a.x=a.lane=1;s.boss=0
  act(s,a,'throw')
  for(let i=0;i<23;i++)tick(s,[])
  assert.equal(s.armor,5)
})
test('every 20k is counted, including multiple thresholds in a single hit',()=>{
  const s=create([1]),p=s.players[0]
  s.t=0;s.cash=20;tick(s,[])
  assert.equal(s.ride,1)
  s.cash=40;tick(s,[])
  assert.equal(s.ride,2)
  assert.equal(s.escort,0)
  s.cash=59;p.d=s.d+3;p.item='Brick'
  act(s,p,'throw')
  for(let i=0;i<14;i++)tick(s,[])
  assert.equal(s.cash,59)
  tick(s,[])
  assert.equal(s.cash,97)
  assert.equal(s.escort,1)
  assert.equal(s.armor,4)
})
test('five team hits dismount the entire convoy and the bounty cannot replace it',()=>{
  const s=create([1,2,3,4])
  s.t=0;s.cash=60;tick(s,[])
  assert.equal(s.escort,1)
  function volley(n){
    for(const p of s.players.slice(0,n)){
      assert.equal(p.cool,0)
      p.d=s.d+3;p.item='Stone'
      act(s,p,'throw')
    }
    for(let j=0;j<36;j++)tick(s,[])
  }
  volley(4)
  assert.equal(s.ride,2);assert.equal(s.escort,1);assert.equal(s.armor,1)
  volley(1)
  assert.equal(s.ride,0);assert.equal(s.escort,0);assert.equal(s.wrecks,1)
  for(let j=0;j<310;j++)tick(s,[])
  assert.equal(s.ride,0)
  s.cash+=20;tick(s,[])
  assert.equal(s.ride,1);assert.equal(s.armor,5)
})
test('solo hits carry through upgrades and further earnings respect the five-second respite',()=>{
  const s=create([1]),p=s.players[0]
  s.t=0;s.cash=20;s.nextRice=100;tick(s,[])
  for(let n=1;n<=5;n++){
    p.d=s.d+3
    land(s,p,n===1?'Egg':'Brick')
    assert.equal(s.armor,5-n)
    if(n===2)assert.equal(s.ride,2)
    if(n===4)assert.equal(s.escort,1)
  }
  assert.equal(s.ride,0)
  s.cash+=20
  for(let i=0;i<270;i++)tick(s,[])
  assert.equal(s.ride,0)
  for(let i=0;i<12;i++)tick(s,[])
  assert.equal(s.ride,1)
  assert.equal(s.armor,5)
})
test('SUVs throw more often and the second car alternates without overlapping bags',()=>{
  function count(ride,escort){
    const s=create([1]),p=s.players[0]
    Object.assign(s,{t:0,ride,escort})
    for(let i=0;i<3600;i++){
      const last=s.rice
      if(last&&last.d>p.d&&last.d-p.d<p.speed*.36)act(s,p,'jump')
      tick(s,[])
      if(s.rice&&s.rice!==last){
        assert.ok(!last||p.d>last.d)
        assert.equal(s.rice.fromEscort,!!escort&&s.throws%2===0)
      }
    }
    assert.equal(p.crash,undefined)
    return s.throws
  }
  const foot=count(0,0),suv=count(2,0),convoy=count(2,1)
  assert.ok(suv>foot&&convoy>suv)
})
test('cash beyond the convoy cap adds speed without healing or banking more cars',()=>{
  const s=create([1])
  s.t=0;s.cash=60;tick(s,[])
  const speed=s.speed
  s.armor=4;s.cash=10000;tick(s,[])
  assert.ok(s.speed>speed)
  assert.equal(s.escort,1)
  assert.equal(s.armor,4)
  assert.equal(s.level,500)
  s.escort=0
  tick(s,[])
  assert.equal(s.escort,0)
})
test('all convoy positions clear buses and fences, including dense double rows',()=>{
  for(let seed=1;seed<=5;seed++){
    const road=track(citySeed(seed-1,seed))
    for(let d=0;d<10000;d+=.5){
      road.extend(d)
      for(let i=0;i<=1;i++){
        const rear=d+6.6+i*5.65,lane=drivingLane(road,rear)
        for(const row of road){
          if(power[row.type]||rear+4.1<row.d||rear>row.d+(row.type==='Bus'?4:.25))continue
          assert.ok(Math.abs(lane-row.lane)>=1)
        }
      }
    }
  }
})

test('late roads tighten and keep a route open on both clients',()=>{
  for(let seed=1;seed<=20;seed++){
    const road=track(seed),client=track(seed)
    let early=0,late=0,pairs=0
    for(let d=0;d<=10000;d+=50){
      road.extend(d)
      client.extend(d+25)
      client.extend(d+50)
      const rows=new Map()
      for(const o of road){
        if(power[o.type]||o.d<d||o.d>=d+50)continue
        if(!rows.has(o.d))rows.set(o.d,[])
        rows.get(o.d).push(o.lane)
      }
      for(const lanes of rows.values()){
        assert.ok(lanes.length<=2)
        assert.equal(new Set(lanes).size,lanes.length)
        if(d<1000)early++
        if(d>=9000){late++;if(lanes.length===2)pairs++}
      }
      road.extend(d+50)
      assert.deepEqual([...road],[...client])
    }
    assert.ok(late>early*1.4 && pairs>late/2)
  }
})

test('second collision ends a solo run or eliminates only the fallen teammate',()=>{
  for(const ids of [[1],[1,2]]){
    const s=create(ids),[p,b]=s.players
    s.t=0
    if(b)b.lane=b.x=1
    tick(s,[{d:.01,lane:0,type:'Bus'}])
    assert.equal(p.bumps,1)
    assert.ok(!s.end&&!p.fallen)
    for(let i=0;i<65;i++)tick(s,[])
    tick(s,[{d:p.d+.01,lane:0,type:'Fence'}])
    assert.ok(p.fallen)
    assert.equal(p.speed,0)
    assert.equal(!!s.end,!b)
    act(s,p,'jump');act(s,p,'throw')
    assert.ok(!p.jump&&!p.shot)
    if(b){
      const before=b.d
      tick(s,[])
      assert.ok(b.d>before)
    }
  }
})

function challenge(){
  const s=create([1,2],123)
  s.t=s.nextTalk=0
  tick(s,[])
  return s
}
function land(s,p,type='Stone'){
  p.item=type
  act(s,p,'throw')
  assert.ok(p.shot)
  const shot={...p.shot}
  for(let i=0;i<36;i++)tick(s,[])
  return shot
}
test('rage bait automatically counters on the second personal hit',()=>{
  const s=challenge(),[p,other]=s.players
  land(s,p)
  act(s,p,'reply')
  assert.equal(p.doubleUntil,0)
  land(s,p)
  assert.equal(p.talkHits,2)
  assert.equal(other.doubleUntil,0)
  const expiry=p.doubleUntil
  assert.equal(expiry,p.result.t+10)
  const before=p.score,shot=land(s,p)
  assert.equal(p.result.damage,shot.damage)
  assert.equal(p.score-before,shot.amount*2)
  act(s,p,'reply')
  assert.equal(p.doubleUntil,expiry)
  s.t=expiry
  const normal=land(s,p)
  assert.equal(p.result.amount,normal.amount)
})
test('missed spit and hits landing after speech do not qualify',()=>{
  const s=challenge(),p=s.players[0]
  s.boss=1
  land(s,p,'')
  assert.equal(p.talkHits,0)
  p.cool=0
  land(s,p)
  s.talk.end=s.t+.1
  land(s,p)
  assert.equal(p.talkHits,1)
  assert.equal(p.doubleUntil,0)
})
test('expired reply cannot activate and next line resets progress without repeating',()=>{
  const s=challenge(),p=s.players[0],first=s.talk.index
  land(s,p)
  land(s,p)
  s.t=p.doubleUntil
  act(s,p,'reply')
  assert.equal(p.doubleUntil,s.t)
  s.t=s.nextTalk
  tick(s,[])
  assert.notEqual(s.talk.index,first)
  assert.equal(p.talkHits,0)
})
