export const power={Egg:6,Bottle:12,Stone:10,Stick:8,Brick:16,Spit:3}
export const grabTime=.76
export function impact(type,aligned){
  const damage=power[type]
  const gross=type==='Spit'?(aligned?damage:0):damage+(aligned?3:0)
  const grab=aligned?0:Math.round(gross*.25)
  return {type,damage,gross,grab,amount:gross-grab}
}
export const dt=1/60, lead=6.6, stageTime=15
export const vehicle=n=>n===0?'On foot':n===1?'Keke':'Black SUV'
export const multiplier=gap=>gap<4.7?2:gap<5.7?1.5:gap<9?1:.75
export function track(seed){
  const road=[]
  let i=0,d=17,open=0
  const rand=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n)
  road.extend=distance=>{
    while(road.length&&road[0].d<distance-45)road.shift()
    while(d<distance+100){
      const lane=i?rand(3)-1:0
      // Seeded by distance so clients generate identical lanes between snapshots.
      const pressure=1-Math.exp(-Math.max(0,d-250)/1520)
      if(i%2===0)road.push({d,lane,type:Object.keys(power)[(i/2)%5]})
      else if(rand(100)<Math.round(93*pressure)){
        // Stagger the exits. Even double buses always leave a clear lane.
        open=open===0?(rand(2)?1:-1):0
        const buses=rand(100)<67*pressure
        for(const x of [-1,0,1])if(x!==open)
          road.push({d,lane:x,type:buses||x===0?'Bus':'Fence'})
      }else road.push({d,lane,type:rand(100)<30+35*pressure?'Bus':'Fence'})
      d+=15-6.9*pressure
      i++
    }
  }
  road.extend(0)
  return road
}
export function create(ids,seed=Math.floor(Math.random()*1e8)){
  return {seed,t:-3,d:0,level:0,ride:0,escort:0,armor:0,wrecks:0,cash:0,boss:0,next:4,turn:0,drops:[],serial:0,snatched:0,
    rice:null,nextRice:5,throws:0,speed:9,
    players:ids.map(id=>({id,d:0,speed:9,stride:0,recover:0,fatigue:0,slow:0,boost:0,x:0,lane:0,item:'',jump:0,stun:0,cool:0,score:0,hits:0,bumps:0,fallen:false,shot:null}))}
}
export function act(s,p,key){
  if(!p||p.fallen||s.end||s.t<0)return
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
  road.extend?.(s.d)
  if(s.t>=(s.level+1)*stageTime-1e-8){
    s.level++
    // Damage reverses vehicle upgrades without rewinding the clock.
    if(s.ride<2)s.ride++
    else s.escort++
    if(s.escort<=1)s.armor=40
  }
  const pressure=1-Math.exp(-s.t/150)
  const paceBase=9+11*(1-Math.exp(-(s.t+32*Math.floor((s.t+1e-8)/30))/400))
  s.speed=paceBase+.56*Math.sin(s.t*1.12)
  s.d+=dt*s.speed
  const ahead=road.filter(o=>!power[o.type]&&o.d-s.d-lead>-.8&&o.d-s.d-lead<s.speed*.73)
  const blocked=lane=>ahead.some(o=>o.lane===lane)
  if(ahead.some(o=>o.type==='Bus'&&o.lane===s.boss)){
    s.boss=[0,-1,1].filter(l=>!blocked(l)).sort((a,b)=>Math.abs(a-s.boss)-Math.abs(b-s.boss))[0]??s.boss
    s.next=s.t+1.55
  }else if(!ahead.length&&s.t>s.next&&(!s.rice||s.t-s.rice.t>1.3)){
    s.boss=[1,0,-1,0,-1,1,0][s.turn++%7]
    s.next=s.t+3.6-2*pressure
  }
  const active=s.players.filter(p=>!p.fallen)
  if(active.length&&s.t>=s.nextRice&&!s.rice){
    const target=active[s.throws%active.length]
    const landing=target.d+paceBase*1.48
    // Keep an approach clear so a jump or sidestep is always possible.
    if(!road.some(o=>!power[o.type]&&Math.abs(o.d-landing)<paceBase*.36)){
      s.rice={t:s.t,lane:target.lane,d:landing}
      s.nextRice=s.t+7.3-4.3*pressure
      s.throws++
    }
  }
  if(s.rice&&active.every(p=>p.d>s.rice.d+3))s.rice=null
  // Only award the secure share up front. A follow-up frees the rest
  // for the original thrower, even when another runner made the save.
  while(s.drops.length && s.t-s.drops[0].t>1.45)s.drops.shift()
  for(const drop of s.drops){
    if(drop.grab&&!drop.saved&&!drop.caught&&s.t-drop.t>=grabTime){
      s.snatched+=drop.grab
      drop.caught=true
    }
  }
  for(let p of active){
    const before=p.d,gap=s.d+lead-before
    const pace=p.slow>0?-4.1:p.stun>0?-2.8:p.boost>0?2.45:0
    const desired=paceBase+Math.max(-2,Math.min(2.4,(gap-5.8-p.fatigue)*.55))+pace
    p.speed+=(desired-p.speed)*dt*6
    p.d=Math.min(s.d+lead-3.85,p.d+p.speed*dt)
    p.stride+=(p.d-before)/10
    p.x+=Math.max(-dt*5,Math.min(dt*5,p.lane-p.x))
    for(let k of ['jump','stun','cool','slow','boost','recover'])p[k]=Math.max(0,p[k]-dt)
    if(s.rice&&before<s.rice.d&&p.d>=s.rice.d&&Math.abs(s.rice.lane-p.x)<.54){
      if(p.jump<.12||p.jump>.7){p.fatigue=Math.min(14,p.fatigue+2);p.slow=1.85;p.recover=1.46;p.boost=0}
      else p.boost=.6
    }
    if(p.shot&&s.t-p.shot.t>=.36){
      p.result={...p.shot,t:s.t}
      if(p.shot.amount){
        for(const drop of s.drops){
          if(!drop.grab||drop.caught||drop.saved)continue
          drop.saved=true
          s.cash+=drop.grab
          const owner=s.players.find(r=>r.id===drop.owner)
          if(owner)owner.score+=drop.grab
        }
        if(s.ride){
          s.armor-=p.shot.damage
          if(s.armor<=0){
            if(s.escort)s.escort--
            else s.ride--
            s.wrecks++
            s.armor=s.ride?40:0
            p.score+=25;s.cash+=25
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
  if(s.players.every(p=>p.fallen||s.d+lead-p.d>=19))s.end='lost'
}
