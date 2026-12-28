import {act,create,track,tick} from '../sim.js'
function steer(s,road){
  const p=s.players[0]
  const row=road.find(o=>o.d>p.d-.4&&o.d<p.d+p.speed*.62&&o.clearLane!==undefined)
  const target=row?.clearLane??Math.round(s.boss)
  if(p.lane!==target)act(s,p,p.lane<target?'right':'left')
  if(p.recover||s.rice&&s.rice.d-p.d>0&&s.rice.d-p.d<p.speed*.4)act(s,p,'jump')
  if(p.item||Math.abs(p.x-s.boss)<.45)act(s,p,'throw')
  if(p.replyUntil>s.t)act(s,p,'reply')
  tick(s,road)
}
export function* runFrames(){
  let s,road
  for(let frame=0;frame<2400;frame++){
    if(frame%240===0||s.end||s.players[0].fallen){
      s=create([1],7341+frame)
      s.t=0
      road=track(s.seed)
      for(let i=0;i<60+(frame%7)*12;i++)steer(s,road)
    }
    const p=s.players[0],stride=Math.floor(p.stride*4),hits=p.hits
    for(let i=0;i<3;i++)steer(s,road)
    yield {frame,s,road,step:!p.jump&&!p.stun&&Math.floor(p.stride*4)!==stride,hit:p.hits>hits?p.result.type:null}
  }
}
