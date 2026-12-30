import {taunts,updateTaunt,reactions,crowd,responseFor} from './taunts.js'
import {power} from './sim.js'
export const hitDuration=.44

// Render a small bank once on the first input. The transients play locally
// even when several players land hits in the same server frame.
const cues={
  Bus:['BAM!','#ff5341'], Fence:['CRACK!','#ffb126'], Rice:['POOF!','#fff3c8'],
  Egg:['SPLAT!','#ffcf17'], Bottle:['KRAASH!','#37eeb6'],
  Stone:['KONK!','#ff8d31'], Stick:['WHACK!','#ffd22d'],
  Brick:['KABOOM!','#ff463c'], Spit:['PTUI!','#54d9ff']
}
export function foley(type,rate=32000){
  const out=new Float32Array(Math.round(rate*.63))
  let seed=2981
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function tone(start,freq,end,len,amp){
    let phase=0
    for(let i=0,k=Math.floor(rate*start);i<rate*len&&k<out.length;i++,k++){
      const u=i/(rate*len)
      phase+=Math.PI*2*(end+(freq-end)*(1-u)**3)/rate
      out[k]+=amp*Math.sin(phase)*Math.min(1,i/14)*Math.exp(-5*u)
    }
  }
  function noise(start,len,amp,cut,low=120){
    let a=0,b=0
    const h=1-Math.exp(-6.283*cut/rate),l=1-Math.exp(-6.283*low/rate)
    for(let i=0,k=Math.floor(rate*start);i<rate*len&&k<out.length;i++,k++){
      a+=h*(2*rand()-1-a);b+=l*(a-b)
      out[k]+=amp*(a-b)*Math.min(1,i/12)*Math.exp(-5*i/(rate*len))
    }
  }
  switch(type){
    case 'Egg':
      noise(0,.068,.73,11000,1500);tone(.007,288,62,.23,.64)
      noise(.012,.28,1.3,2100)
      for(let j=0;j<18;j++)tone(.018+rand()*.16,510+rand()*1200,164,.064,.175)
      break
    case 'Bottle':
      tone(0,395,118,.13,.67);noise(0,.21,.65,14000,1800)
      for(let j=0;j<26;j++){
        const f=1250+rand()*4550,t=.012+rand()**2*.31
        tone(t,f,f*.985,.12+rand()*.16,.17*(1-t*2));noise(t,.027,.19,12400,2400)
      }
      break
    case 'Stone':
      noise(0,.096,.93,6900);tone(0,480,215,.15,.68)
      for(const f of [627,981,1538])tone(.005,f,f*.93,.129,.19)
      tone(.09,460,380,.097,.14);noise(.09,.06,.24,4200)
      break
    case 'Stick':
      noise(0,.06,.95,12500,900);tone(0,388,328,.19,.63)
      tone(0,878,818,.145,.32);tone(.014,170,114,.117,.52)
      noise(.046,.103,.38,4200);tone(.048,475,363,.13,.17)
      break
    case 'Brick':
      noise(0,.14,.95,7200);tone(0,244,56,.48,.88);tone(.016,137,90,.32,.44)
      noise(.013,.48,1.65,780)
      for(let j=0;j<12;j++)noise(.06+rand()*.21,.086,.36,3600)
      break
    case 'Spit':
      noise(0,.089,.37,9200,3200);tone(.014,1270,326,.091,.47)
      noise(.051,.128,.85,3600)
      for(let j=0;j<7;j++)tone(.047+rand()*.047,380+rand()*450,182,.07,.17)
      break
    case 'Rice':
      noise(0,.27,1.3,790);tone(0,148,44,.34,.8)
      for(let i=0;i<60;i++)noise(.04+rand()*.32,.019,.15,7500)
      break
    case 'Bus':
      tone(0,155,37,.48,1);noise(0,.27,1.3,1260)
      for(const hz of [398,633,975])tone(.014,hz,hz*.83,.35,.21)
      break
    case 'Fence':
      noise(0,.1,1.45,6800);tone(.01,315,72,.19,.85)
      for(let i=0;i<8;i++)noise(.06+i*.029,.061,.55-i*.05,3900)
      break
    case 'Trip':
      noise(0,.32,.82,2700);tone(.02,190,47,.23,.6);noise(.145,.26,.68,1300)
      break
    case 'Throw':
      for(let j=0;j<6;j++)noise(.018*j,.075,.09+.4*Math.sin(j*.6),1300+j*880,420)
      tone(.012,510,118,.14,.12)
      break
    case 'Horn':
      for(const t of [0,.15])for(const f of [389,489]){
        tone(t,f+12,f,t?.4:.23,.32);tone(t,2*f,2*f,.19,.09)
      }
      break
    case 'Dash':
      for(let i=0;i<8;i++)noise(i*.026,.22,.11+i*.05,900+700*i)
      break
    case 'Step':
      noise(0,.083,.46,1600);tone(0,156,64,.082,.48);break
    case 'Motor':
      for(let i=0;i<19;i++){tone(i*.022,112+i*7,60,.107,.33);noise(i*.022,.06,.24,860)}
      break
    case 'Snatch':
      for(const t of [0,.054,.092])noise(t,.095,.34,8400,1700)
      tone(.055,870,270,.109,.24)
      break
    default:throw new Error('Unrecognized impact')
  }
  for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]*1.55)*Math.min(1,(out.length-i)/240)
  return out
}

export function soundBank(ctx){
  const bank={},bus=ctx.createGain(),active=new Set()
  const limit=ctx.createDynamicsCompressor()
  limit.threshold.value=-6;limit.knee.value=6;limit.ratio.value=8;limit.attack.value=.002;limit.release.value=.12
  bus.connect(limit).connect(ctx.destination)
  // Keep the dialogue intelligible on small speakers without boosting the impacts.
  const speech=ctx.createGain(),lowCut=ctx.createBiquadFilter(),presence=ctx.createBiquadFilter()
  lowCut.type='highpass';lowCut.frequency.value=90
  presence.type='peaking';presence.frequency.value=2600;presence.Q.value=.85;presence.gain.value=2.5
  speech.connect(lowCut).connect(presence).connect(bus)
  for(const type of [...Object.keys(power),'Snatch','Dash','Rice','Bus','Fence','Trip','Step','Motor','Throw','Horn']){
    const samples=foley(type)
    bank[type]=ctx.createBuffer(1,samples.length,32000)
    bank[type].copyToChannel(samples,0)
  }
  const clips=new Map(),pending=new Set(),failed=new Map()
  async function load(file){
    if(!file||bank[file]||clips.has(file)||pending.has(file)||failed.get(file)>Date.now())return
    pending.add(file)
    try{
      const response=await fetch('/'+file,{signal:globalThis.AbortSignal?.timeout?.(12000)})
      if(!response.ok)throw Error('Audio unavailable')
      const clip=await ctx.decodeAudioData(await response.arrayBuffer())
      if(reactions.includes(file)||crowd.includes(file)){bank[file]=clip;return}
      if(clips.size>=6)clips.delete(clips.keys().next().value)
      clips.set(file,clip)
    }catch{failed.set(file,Date.now()+15000)}
    finally{pending.delete(file)}
  }
  reactions.forEach(load)
  crowd.forEach(load)
  let prepared
  let speaker,replying=false
  function stopTalk(){speaker?.stop();speaker=null;replying=false}
  let voiceEnd=0,previousHit=-1,variation=0
  let spectator,missIndex=0,quietUntil=0
  function hush(){spectator?.stop();spectator=null}
  function play(key,volume,delay=0){
    if(!bank[key])return
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    gain.gain.value=volume;src.buffer=bank[key]
    src.connect(gain).connect(bus);active.add(src);src.onended=()=>active.delete(src)
    src.start(ctx.currentTime+delay)
    return src
  }
  return {
    prepare(s){
      if(!Number.isFinite(s.nextTalk)||s.nextTalk-s.t>7||prepared===s.nextTalk)return
      prepared=s.nextTalk
      // Predict one line without consuming the simulation's replay state.
      const copy={...s,t:s.nextTalk,players:[],talkPool:s.talkPool?.slice()}
      updateTaunt(copy)
      const line=taunts[copy.talk.index]
      load(line.file)
      load(responseFor(copy.talk).replyFile)
    },
    stopTalk,
    talk(file,offset,reply=false){
      const clip=clips.get(file)
      if(!clip){load(file);return false}
      if(offset>=clip.duration)return false
      if(speaker?.buffer!==clip){
        hush()
        stopTalk()
        replying=reply
        speaker=ctx.createBufferSource()
        speaker.buffer=clip
        speaker.connect(speech)
        speaker.start(0,offset)
      }
      return true
    },
    get speaking(){return !!speaker||!!spectator||ctx.currentTime<voiceEnd},
    crowd(wreck=false){
      const now=ctx.currentTime
      if(speaker||(!wreck&&(spectator||now<quietUntil||now<voiceEnd)))return
      const file=crowd[wreck?2:missIndex%2]
      if(!bank[file]){load(file);return}
      if(!wreck)missIndex++
      hush()
      // Give the hit cry priority when the vehicle breaks.
      const src=spectator=play(file,.82,Math.max(0,voiceEnd-now))
      src.onended=()=>{active.delete(src);if(spectator===src)spectator=null}
      quietUntil=now+5
    },
    hit(type){
      hush()
      const now=ctx.currentTime
      play(type,(now-previousHit<.07?.13:.31)*(type==='Spit'?.8:1))
      previousHit=now
      if(now<voiceEnd)return
      // Leave the initial crack clear. Several simultaneous hits share one shout.
      const next=reactions[variation++%reactions.length]
      if(!bank[next])load(next)
      const voice=bank[next]?next:reactions.find(file=>bank[file])
      if(!voice)return
      play(voice,replying?.36:.92,.035)
      voiceEnd=now+.035+bank[voice].duration
      if(!replying){
        speech.gain.cancelScheduledValues(now)
        speech.gain.setTargetAtTime(.42,now,.018)
        speech.gain.setTargetAtTime(1,voiceEnd-.09,.035)
      }
    },
    cue(type,volume=.45){play(type,volume)},
    grab(){play('Snatch',.55)},
    stop(){
      stopTalk();hush();for(const src of active)src.stop()
      speech.gain.cancelScheduledValues(ctx.currentTime)
      speech.gain.setValueAtTime(1,ctx.currentTime)
      voiceEnd=quietUntil=0;previousHit=-1
    }
  }
}

export function burst(el,hit,age,screen,preview=false){
  const duration=hit?.caption ? .58 : hitDuration
  if(!hit||age<0||age>=duration){el.hidden=true;return}
  const [word,color]=cues[hit.type]
  const caption=hit.caption?hit.caption:preview?hit.damage+' DMG':
    (hit.rideHit?'1 HIT':hit.damage+' DMG')+'  ·  +₦'+(hit.saved?hit.gross:hit.amount)+',000'
  const token=hit.seq+word+caption
  if(el.dataset.event!==token){
    el.dataset.event=token
    el.firstElementChild.textContent=word
    el.lastElementChild.textContent=caption
    el.style.setProperty('--flash',color)
  }
  el.hidden=false
  const pop=1+.13*Math.sin(Math.min(1,age/.1)*Math.PI)
  const scale=pop*(preview?1:.76+Math.min(20,hit.damage)*.004)
  const x=screen.x*innerWidth,y=screen.y*innerHeight
  const w=el.offsetWidth,h=el.offsetHeight
  const side=preview||x>innerWidth*.51?-1:1
  const anchor=preview&&innerWidth<620?innerWidth*.5:x+side*(w*.61+innerWidth*(preview?.115:.055))
  const dx=Math.max(w*.53,Math.min(innerWidth-w*.53,anchor))
  const dy=preview&&innerWidth<620?innerHeight*.66:Math.max(Math.min(innerHeight*.23,126)+h*.21,y-h*.28-62*age)
  el.style.opacity=Math.min(1,(duration-age)/.13)
  el.style.transform='translate3d('+(dx-w/2)+'px,'+(dy-h/2)+'px,0) rotate('+(-side*9)+'deg) scale('+scale+')'
}
