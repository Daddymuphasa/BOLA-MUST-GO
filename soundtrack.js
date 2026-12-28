// One streaming source for the whole session, including replays.
let track
const levels={menu:.36,intro:.17,chase:.56,paused:.21,finish:.82}
let phase='menu',gain,muted=false,speech=false,radio=false,impact=false,timer
function mix(){
  if(!gain)return
  const volume=muted||radio||document.hidden?0:
    levels[phase]*(speech?.29:impact?.55:1)
  const t=gain.context.currentTime
  gain.gain.setTargetAtTime(volume,t,volume<gain.gain.value?.035:.22)
}
function play(){
  if(gain&&!muted&&!document.hidden&&track.paused)track.play().catch(()=>{})
}
export const soundtrack={
  unlock(context){
    if(!gain){
      track=new Audio('/jagaban.mp3')
      track.loop=true
      gain=context.createGain()
      gain.gain.value=0
      context.createMediaElementSource(track).connect(gain).connect(context.destination)
      mix()
    }
    play()
  },
  phase(next){phase=next;speech=false;mix()},
  duck(value){if(speech!==value){speech=value;mix()}},
  radio(value){if(radio!==value){radio=value;mix()}},
  mute(value){muted=value;mix();if(!value)play()},
  hit(){
    impact=true;mix()
    clearTimeout(timer)
    timer=setTimeout(()=>{impact=false;mix()},350)
  },
  get beat(){return (track?.currentTime||0)*2}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)track?.pause()
  else play()
  mix()
})
