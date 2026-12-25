export const power={Egg:6,Bottle:12,Stone:10,Stick:8,Brick:16,Spit:3}
export const grabTime=.76
export function impact(type,aligned){
  const damage=power[type]
  const gross=type==='Spit'?(aligned?damage:0):damage+(aligned?3:0)
  const grab=aligned?0:Math.round(gross*.25)
  return {type,damage,gross,grab,amount:gross-grab}
}
export const finish=620, dt=1/60
export function track(seed){
  const rand=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n)
  let list=[]
  for(let i=0,d=17;d<finish-5;i++,d+=i>22?12:15){
    let lane=i?rand(3)-1:0
    let type=i%2===0?Object.keys(power)[(i/2)%5]:rand(3)?'Fence':'Bus'
    list.push({d,lane,type})
    if(i>10 && i%4===3) list.push({d,lane:lane===1?-1:lane+1,type:'Fence'})
  }
  return list
}
export function create(ids,seed=Math.floor(Math.random()*1e8)){
  return {seed,t:-3,d:0,goal:100*ids.length,cash:0,boss:0,next:4,turn:0,drops:[],serial:0,snatched:0,
    players:ids.map(id=>({id,x:0,lane:0,item:'',jump:0,stun:0,cool:0,score:0,hits:0,bumps:0,shot:null}))}
}
export function act(s,p,key){
  if(!p||s.end||s.t<0||p.stun>0)return
  if(key==='left'||key==='right') p.lane=Math.max(-1,Math.min(1,p.lane+(key==='left'?-1:1)))
  if(key==='jump'&&!p.jump)p.jump=.79
  if(key==='throw'&&!p.cool){
    const type=p.item||'Spit'
    const aligned=Math.abs(p.x-s.boss)<.45
    p.shot={t:s.t,x:p.x,target:s.boss,...impact(type,aligned)}
    p.cool=p.item?.58:1.55
    p.item=''
  }
}
export function tick(s,road){
  if(s.end)return
  s.t+=dt
  if(s.t<0)return
  let before=s.d
  s.d+=dt*(9+s.d*.007)
  if(s.t>s.next){
    s.boss=[1,0,-1,0,-1,1,0][s.turn++%7]
    s.next+=3.8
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
  for(let p of s.players){
    p.x+=Math.max(-dt*5,Math.min(dt*5,p.lane-p.x))
    for(let k of ['jump','stun','cool'])p[k]=Math.max(0,p[k]-dt)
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
        p.score+=p.shot.amount
        s.cash+=p.shot.amount
        p.hits++
        s.drops.push({...p.result,owner:p.id,seq:++s.serial,lane:s.boss})
      }
      p.shot=null
    }
    for(const o of road){
      if(o.d<=before||o.d>s.d||Math.abs(o.lane-p.x)>.54)continue
      if(power[o.type]){
        if(!p.item)p.item=o.type
      }else if(o.type==='Bus'||p.jump<.12||p.jump>.7){
        p.stun=.85;p.bumps++;p.item=''
      }
    }
  }
  if(s.cash>=s.goal)s.end='won'
  else if(s.d>=finish)s.end='lost'
  if(s.end){
    for(const drop of s.drops)if(drop.grab&&!drop.saved&&!drop.caught){
      s.snatched+=drop.grab
      drop.caught=true
    }
  }
}
