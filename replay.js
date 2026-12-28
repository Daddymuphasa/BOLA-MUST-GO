import {create,track,tick,act} from './sim.js'

export const actions=['left','right','jump','throw','reply']
export const maxFrames=60*60*30
export function inspect(frames,inputs,stats){
  const flags=[]
  if(!Array.isArray(inputs)||!stats)return flags
  const intervals=[]
  for(let i=1;i<inputs.length;i++)intervals.push(inputs[i][0]-inputs[i-1][0])
  if(inputs.length>=24&&intervals.length){
    const mean=intervals.reduce((a,b)=>a+b,0)/intervals.length
    const variance=intervals.reduce((a,b)=>a+(b-mean)**2,0)/intervals.length
    const cv=mean?Math.sqrt(variance)/mean:0
    if(cv<0.08&&mean<=10)flags.push('regular-timing')
    const instant=intervals.filter(n=>n<=1).length
    if(instant/intervals.length>0.85)flags.push('instant-reactions')
    if(inputs.length/(frames/60)>16)flags.push('high-input-rate')
  }
  const [cash,,,,seconds]=stats
  if(seconds>=12&&cash/seconds>22000)flags.push('score-rate')
  return flags
}
export function replay(seed,frames,inputs,elapsed){
  if(!Number.isInteger(frames)||frames<1||frames>maxFrames||frames>elapsed*.06+60||
     !Array.isArray(inputs)||inputs.length>18000)return
  let last=-1,burst=0
  for(const entry of inputs){
    if(!Array.isArray(entry)||entry.length!==2)return
    const [frame,key]=entry
    if(!Number.isInteger(frame)||frame<last||frame<0||frame>=frames||!actions.includes(key))return
    burst=frame===last?burst+1:1
    if(burst>4)return
    last=frame
  }
  const s=create([1],seed),road=track(seed),p=s.players[0]
  s.t=0
  let i=0
  for(let f=0;f<frames;f++){
    if(s.end)return
    while(inputs[i]?.[0]===f)act(s,p,inputs[i++][1])
    tick(s,road)
  }
  if(s.end)return result(s,p)
}
export function result(s,p){
  return [p.score*1000,Math.floor(p.d),p.hits,p.bumps,Math.floor(s.t)]
}
