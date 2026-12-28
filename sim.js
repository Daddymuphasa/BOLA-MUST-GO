import {updateTaunt,replyWindow,boostSeconds} from './taunts.js'
import {cityOf} from './cities.js'
export const power={Egg:6,Bottle:12,Stone:10,Stick:8,Brick:16,Spit:3}
export const grabTime=.76
export function impact(type,aligned){
  const damage=power[type]
  const gross=type==='Spit'?(aligned?damage:0):damage+(aligned?3:0)
  const grab=aligned?0:Math.round(gross*.25)
  return {type,damage,gross,grab,amount:gross-grab}
}
export const dt=1/60, lead=6.6, upgradeCash=20,rideHits=5,throwTime=.25
// Time drives the chase even when nobody scores. Cash is in thousands and
// adds a separate boost, so wrecking a vehicle never resets either curve.
export const speedStep=upgradeCash
export function chaseSpeed(cash,seconds=0){
  const t=Math.max(0,seconds)
  return 11+12*(1-Math.exp(-t/62))+2.1*Math.log1p(t/50)
    +5.1*Math.log1p(Math.floor(cash/speedStep)/10)
}
// At sprint speed, lengthen the stride instead of spinning the legs faster.
export const strideRate=speed=>speed<=10?speed/10:1+.56*(1-Math.exp(-(speed-10)/11))

// Rear axle follows a clear corridor. Hold the lane until both the bus
// and the longest vehicle have cleared, then ease towards the next gap.
export function drivingLane(road,d){
  let from=0,start=0
  for(const row of road){
    if(row.clearLane===undefined)continue
    const stop=row.d-4.5
    if(d<stop){
      const u=Math.max(0,Math.min(1,(d-start)/(stop-start)))
      return from+(row.clearLane-from)*u*u*(3-2*u)
    }
    if(d<=row.d+4.5)return row.clearLane
    start=row.d+4.5
    from=row.clearLane
  }
  return from
}
export const vehicle=n=>n===0?'On foot':n===1?'Keke':'Black SUV'
export const multiplier=gap=>gap<4.7?2:gap<5.7?1.5:gap<9?1:.75
export function track(seed){
  const road=[]
  const city=cityOf(seed)
  const swing=[0,1.2,.8,1.7,0][city]
  const busBase=[30,35,76,8,36][city]
  let i=0,d=17,open=0
  const rand=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n)
  road.extend=distance=>{
    while(road.length&&road[0].d<distance-45)road.shift()
    while(d<distance+100){
      const lane=i?rand(3)-1:0
      // Seeded by distance so clients generate identical lanes between snapshots.
      const pressure=1-Math.exp(-Math.max(0,d-145)/1050)
      if(i%2===0)road.push({d,lane,type:Object.keys(power)[(i/2)%5]})
      else if(rand(100)<Math.round(93*pressure)||(city===1&&i%8===5)||(city===3&&i%6===3)){
        // Stagger the exits. Even double buses always leave a clear lane.
        open=open===0?(rand(2)?1:-1):0
        const buses=city===2||(city!==3&&rand(100)<67*pressure)
        for(const x of [-1,0,1])if(x!==open)
          road.push({d,lane:x,clearLane:open,type:buses||(city!==3&&x===0)?'Bus':'Fence'})
      }else{
        if(open===lane)open=lane===0?(rand(2)?1:-1):0
        const busChance=busBase+35*pressure
        road.push({d,lane,clearLane:open,type:rand(100)<busChance?'Bus':'Fence'})
      }
      // Vary the rhythm while preserving at least 16 m between obstacle rows.
      d+=13.5-5.4*pressure+swing*((i+3)%4<2?1:-1)*(1-pressure)
      i++
    }
  }
  road.extend(0)
  return road
}
export function create(ids,seed=Math.floor(Math.random()*1e8)){
  return {seed,t:-3,d:0,level:0,ride:0,escort:0,armor:0,reinforceAt:0,wrecks:0,cash:0,boss:0,next:4,turn:0,drops:[],serial:0,snatched:0,
    rice:null,nextRice:cityOf(seed)===4?2.8:3.5,throws:0,speed:chaseSpeed(0),talkSeed:seed,nextTalk:5+seed%4,talk:null,
    players:ids.map(id=>({id,d:0,speed:chaseSpeed(0),stride:0,recover:0,fatigue:0,slow:0,boost:0,x:0,lane:0,item:'',jump:0,stun:0,cool:0,score:0,hits:0,bumps:0,fallen:false,shot:null,talkHits:0,replyUntil:0,doubleUntil:0}))}
}
export function act(s,p,key){
  if(!p||p.fallen||s.end||s.t<0)return
  if(key==='reply'){
    if(p.replyUntil>s.t){
      p.replyUntil=0
      p.doubleUntil=s.t+boostSeconds
    }
    return
  }
  if(key==='jump'&&p.recover>0&&p.stun<.55&&p.slow<1.53){
    p.fatigue=Math.max(0,p.fatigue-2);p.recover=p.stun=p.slow=0;p.boost=1.65;return
  }
  if(p.stun>0)return
  if(key==='left'||key==='right') p.lane=Math.max(-1,Math.min(1,p.lane+(key==='left'?-1:1)))
  if(key==='jump'&&!p.jump)p.jump=.79
  if(key==='throw'&&!p.cool){
    const type=p.item||'Spit'
    const aligned=Math.abs(p.x-s.boss)<.45
    const hit=impact(type,aligned),mult=multiplier(s.d+lead-p.d)
    for(const k of ['damage','gross','grab'])hit[k]=Math.round(hit[k]*mult)
    hit.amount=hit.gross-hit.grab
    p.shot={t:s.t,x:p.x,target:s.boss,...hit}
    p.cool=p.item?.58:1.55
    p.item=''
  }
}
export function tick(s,road){
  if(s.end)return
  s.t+=dt
  if(s.t<0)return
  updateTaunt(s)
  road.extend?.(s.d)
  const paceBase=chaseSpeed(s.cash,s.t)
  // Hazard intervals must stay positive even as the chase keeps speeding up.
  const pressure=1-Math.exp(-(paceBase-chaseSpeed(0))/8)
  s.speed=paceBase
  s.d+=dt*s.speed
  const ahead=road.filter(o=>!power[o.type]&&o.d-s.d-lead>-.8&&o.d-s.d-lead<Math.min(15,s.speed*.73))
  const blocked=lane=>ahead.some(o=>o.lane===lane)
  if(s.ride)s.boss=drivingLane(road,s.d+lead)
  else if(ahead.some(o=>o.type==='Bus'&&o.lane===s.boss)){
    s.boss=[0,-1,1].filter(l=>!blocked(l)).sort((a,b)=>Math.abs(a-s.boss)-Math.abs(b-s.boss))[0]??s.boss
    s.next=s.t+1.55
  }else if(!ahead.length&&s.t>s.next&&(!s.rice||s.t-s.rice.t>1.3)){
    s.boss=[1,0,-1,0,-1,1,0][s.turn++%7]
    s.next=s.t+3.6-2*pressure
  }
  const active=s.players.filter(p=>!p.fallen)
  if(s.rice&&active.every(p=>p.d>s.rice.d+.65))s.rice=null
  if(active.length&&s.t>=s.nextRice&&!s.rice){
    const target=active[s.throws%active.length]
    // Aim just beyond a blocked landing instead of skipping an attack.
    // The minimum row spacing is 16.2 m, leaving room between two rows.
    const aim=target.d+paceBase*(1.34-.24*pressure)
    const clearance=Math.min(5.5,paceBase*.3)
    const row=road.find(o=>!power[o.type]&&Math.abs(o.d-aim)<clearance)
    const landing=row?row.d+clearance:aim
    // Later throws alternate between the current lane and the exit the
    // runner is likely to take. Lock the aim at wind-up so it can be dodged.
    let lane=target.lane
    if(pressure>.6&&Math.floor(s.throws/active.length)%2){
      for(const o of road){
        if(o.d>target.d&&o.d<landing&&o.clearLane!==undefined&&o.lane===lane)
          lane=o.clearLane
      }
    }
    // One warning at a time. The second SUV takes alternate throws.
    s.rice={t:s.t,lane,d:landing,fromEscort:!!s.escort&&s.throws%2===1}
    const interval=(4.35-2.5*pressure)*(cityOf(s.seed)===4 ? .8 : 1)
    const factor=s.escort ? .58 : s.ride===2 ? .75 : 1
    s.nextRice=s.t+Math.max(1.35,interval*factor)
    s.throws++
  }
  // Only award the secure share up front. A follow-up frees the rest
  // for the original thrower, even when another runner made the save.
  while(s.drops.length && s.t-s.drops[0].t>1.45)s.drops.shift()
  for(const drop of s.drops){
    if(drop.grab&&!drop.saved&&!drop.caught&&s.t-drop.t>=grabTime){
      s.snatched+=drop.grab
      drop.caught=true
    }
  }
  const wrecksBefore=s.wrecks
  for(let p of active){
    const before=p.d,gap=s.d+lead-before
    const pace=p.slow>0?-4.1:p.stun>0?-2.8:p.boost>0?2.45:0
    const desired=paceBase+Math.max(-2,Math.min(2.4,(gap-5.8-p.fatigue)*.55))+pace
    p.speed+=(desired-p.speed)*dt*6
    p.d=Math.min(s.d+lead-3.85,p.d+p.speed*dt)
    p.stride+=dt*strideRate((p.d-before)/dt)
    const laneStep=dt*Math.max(5,paceBase/6)
    p.x+=Math.max(-laneStep,Math.min(laneStep,p.lane-p.x))
    for(let k of ['jump','stun','cool','slow','boost','recover'])p[k]=Math.max(0,p[k]-dt)
    if(s.rice&&before<s.rice.d&&p.d>=s.rice.d&&Math.abs(s.rice.lane-p.x)<.54){
      if(p.jump<.12||p.jump>.7){p.fatigue=Math.min(14,p.fatigue+2);p.crash={type:'Rice',t:s.t};p.slow=1.85;p.recover=1.46;p.boost=0}
      else p.boost=.6
    }
    if(p.shot&&s.t-p.shot.t>=throwTime-1e-8){
      const bonus=p.doubleUntil>s.t?2:1
      for(const field of ['gross','grab','amount'])p.shot[field]*=bonus
      p.result={...p.shot,t:s.t}
      if(p.shot.amount){
        if(s.talk&&s.t<s.talk.end&&p.talkHits<2){
          p.talkHits++
          if(p.talkHits===2)p.replyUntil=s.t+replyWindow
        }
        for(const drop of s.drops){
          if(!drop.grab||drop.caught||drop.saved)continue
          drop.saved=true
          s.cash+=drop.grab
          const owner=s.players.find(r=>r.id===drop.owner)
          if(owner)owner.score+=drop.grab
        }
        if(s.ride){
          p.result.rideHit=true
          s.armor--
          if(s.armor<=0){
            s.escort=s.ride=0
            s.wrecks++
            s.reinforceAt=s.t+5
            s.boss=Math.round(s.boss)
            p.score+=25*bonus;s.cash+=25*bonus
          }
        }
        p.score+=p.shot.amount
        s.cash+=p.shot.amount
        p.hits++
        p.fatigue=Math.max(0,p.fatigue-1);p.boost=.85
        s.drops.push({...p.result,owner:p.id,seq:++s.serial,lane:s.boss})
      }
      p.shot=null
    }
    let dodged=false,collided=false
    for(const o of road){
      if(o.d<=before||o.d>p.d)continue
      if(Math.abs(o.lane-p.x)>.54){
        if(!power[o.type])dodged=true
        continue
      }
      if(power[o.type]){
        if(!p.item)p.item=o.type
      }else if(o.type==='Bus'||p.jump<.12||p.jump>.7){
        if(collided)continue
        collided=true
        p.crash={type:o.type,t:s.t}
        p.fatigue=Math.min(14,p.fatigue+2);p.stun=.85;p.recover=1.21;p.boost=0;p.bumps++;p.item=''
        if(p.bumps>=2){
          p.fallen=true;p.fallTime=s.t
          p.speed=p.jump=p.boost=p.slow=p.recover=p.stun=0
          p.shot=null
          break
        }
      }else {p.boost=.72;p.fatigue=Math.max(0,p.fatigue-1)}
    }
    if(dodged&&!collided&&!p.stun&&!p.slow)p.boost=Math.max(p.boost,.35)
  }
  // Resolve the whole frame before upgrading so the unlocking hit isn't charged twice.
  const earned=Math.floor(s.cash/upgradeCash)
  // Don't buy a replacement with the wreck bounty or same-frame hits.
  if(s.wrecks!==wrecksBefore)s.level=earned
  while(s.t>=s.reinforceAt&&s.level<earned){
    // Consume milestones at capacity. They still boost speed, but aren't
    // reserved as replacement cars after a wreck.
    if(s.escort){
      s.level=earned
      break
    }
    s.level++
    if(s.ride<2){
      if(!s.ride)s.armor=rideHits
      s.ride++
    }else{
      // Reinforcements join behind the current target without healing it.
      s.escort=1
    }
    s.boss=drivingLane(road,s.d+lead)
  }
  if(s.players.every(p=>p.fallen||s.d+lead-p.d>=19))s.end='lost'
}
