import {test} from 'node:test'
import assert from 'node:assert/strict'
import {create,track,tick,act,power,chaseSpeed,drivingLane} from './sim.js'
import {foley} from './effects.js'
test('all damage values and impact sounds are distinct and finite',()=>{
  assert.equal(new Set(Object.values(power)).size,6)
  const signals=[...Object.keys(power),'Rice','Bus','Fence'].map(type=>foley(type))
  for(let samples of signals){
    assert.ok(samples.every(x=>Number.isFinite(x)&&Math.abs(x)<=1))
    assert.ok(samples.some(x=>Math.abs(x)>.3))
  }
  assert.equal(new Set(signals.map(a=>a.reduce((v,n)=>v+n*n,0))).size,9)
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
  assert.equal(chaseSpeed(0),9)
  assert.ok(chaseSpeed(20)>9.7)
  assert.ok(chaseSpeed(400)>16)
  assert.ok(chaseSpeed(1000)>20)
  for(const cash of [2000,10000,24000,100000]){
    assert.ok(chaseSpeed(cash+20)>chaseSpeed(cash))
    assert.equal(chaseSpeed(cash+19),chaseSpeed(cash))
  }
})
test('endless road follows cash milestones and stays bounded across 15 minutes',()=>{
  const s=create([1],45),p=s.players[0],road=track(s.seed)
  s.t=0
  for(let i=1;i<=54000;i++){
    s.cash=Math.floor(i/900)*400
    const next=road.find(o=>!power[o.type]&&o.d>p.d)
    if(next){
      const safe=[0,-1,1].find(l=>!road.some(o=>o.d===next.d&&o.lane===l))
      if(safe!==p.lane)act(s,p,safe>p.lane?'right':'left')
    }
    if(p.recover)act(s,p,'jump')
    tick(s,road)
    assert.equal(s.level,Math.floor(i/900))
    assert.equal(s.ride,Math.min(2,s.level))
  }
  assert.equal(s.escort,58);assert.ok(road.length<30);assert.ok(s.d>25000)
  assert.ok(s.speed>35)
  assert.ok(s.nextRice>s.t-5,'rice attacks continue on dense roads at high speed')
})
test('point blank brick removes weakened escort and pays a bounty',()=>{
  const s=create([1]),p=s.players[0]
  s.t=45;s.cash=1200;s.level=3;s.ride=2;s.escort=1;s.armor=32;p.d=2.5;p.item='Brick'
  act(s,p,'throw')
  for(let i=0;i<24;i++)tick(s,[])
  assert.equal(s.escort,0);assert.equal(s.cash,1263);assert.equal(p.score,63)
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

test('no timed upgrades, every 20k increases speed and 400k unlocks a full keke',()=>{
  const s=create([1,2]),[a,b]=s.players
  s.t=900;s.cash=399
  tick(s,[])
  assert.equal(s.ride,0)
  assert.equal(chaseSpeed(19),chaseSpeed(0))
  for(let i=20;i<=4000;i+=20)assert.ok(chaseSpeed(i)>chaseSpeed(i-1))
  assert.equal(s.speed,chaseSpeed(399))
  b.item='Stone';act(s,b,'throw')
  for(let i=0;i<23;i++)tick(s,[])
  assert.equal(s.ride,1);assert.equal(s.armor,10)
  a.x=a.lane=1;s.boss=0
  act(s,a,'throw')
  for(let i=0;i<23;i++)tick(s,[])
  assert.equal(s.armor,10)
  for(let i=1;i<=10;i++){
    const p=i%2?a:b
    p.cool=0;p.item=i%2?'Brick':'Egg'
    act(s,p,'throw')
    for(let j=0;j<23;j++)tick(s,[])
    assert.equal(s.armor,10-i)
    assert.equal(s.ride,i===10?0:1)
  }
  assert.equal(s.wrecks,1)
  s.cash=799;tick(s,[]);assert.equal(s.ride,0)
  s.cash=800;tick(s,[]);assert.equal(s.ride,1)
})
test('SUV and escort retain damage and downgrade to a ten-hit keke',()=>{
  const s=create([1]),p=s.players[0]
  s.t=0;s.cash=1200;tick(s,[])
  assert.equal(s.escort,1)
  for(let i=1;i<=4;i++){
    p.d=s.d+3;p.cool=0;p.item='Stone';act(s,p,'throw')
    for(let j=0;j<23;j++)tick(s,[])
    assert.equal(s.armor,[0,20,40,20,10][i])
  }
  assert.equal(s.ride,1);assert.equal(s.escort,0)
})
test('all convoy positions clear buses and fences, including dense double rows',()=>{
  for(let seed=1;seed<=5;seed++){
    const road=track(seed)
    for(let d=0;d<10000;d+=.5){
      road.extend(d)
      for(let i=0;i<=10;i++){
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
