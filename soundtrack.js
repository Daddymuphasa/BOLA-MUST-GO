// One streaming source for the whole session, including replays.
let track
const levels={menu:.36,intro:.17,chase:.56,paused:.21,finish:.82}
let phase='menu',gain,muted=false,speech=false,radio=false,impact=false,timer
function mix(){
  if(!track)return
  const volume=muted||radio||document.hidden?0:
    levels[phase]*(speech?.29:impact?.55:1)
  if(!gain){
    track.muted=volume===0
    track.volume=volume
    return
  }
  const t=gain.context.currentTime
  gain.gain.setTargetAtTime(volume,t,volume<gain.gain.value?.035:.22)
}
function play(){
  if(track&&!muted&&!document.hidden&&!radio&&phase!=='intro'&&track.paused)
    track.play().catch(()=>{}) // Retry on the next user gesture.
}
export const soundtrack={
  unlock(context){
    if(!track){
      track=new Audio('/jagaban.mp3')
      track.loop=true
      if(context)try{
        const output=context.createGain()
        output.gain.value=0
        output.connect(context.destination)
        context.createMediaElementSource(track).connect(output)
        gain=output
      }catch{
        // Some embedded browsers only support native media playback.
      }
      mix()
    }
    play()
  },
  phase(next){phase=next;speech=false;mix();play()},
  duck(value){if(speech!==value){speech=value;mix()}},
  radio(value){if(radio!==value){radio=value;mix();if(!radio)play()}},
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
