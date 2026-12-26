import {vehicle} from './sim.js'
const fm=document.createElement('aside')
fm.id='fm'
fm.innerHTML=`
<section hidden>
<small>99.7 • GAME RADIO</small>
<h2>Eko FM</h2>
<div id="song"></div>
<div class="keys"><button id="listen" class="primary">Play</button><button id="skip">Next</button><button id="report">News</button></div>
<label>Volume <input type="range" min="0" max="100" value="55"></label>
<label><input type="checkbox" checked> Auto news every 30s</label>
<button id="add">Add local music</button>
<input hidden type="file" accept="audio/*" multiple>
</section>
<output hidden></output>
<button id="dial" aria-expanded="false">♫ Eko FM</button>`
document.body.append(fm)
const q=s=>fm.querySelector(s), panel=q('section'), dial=q('#dial'),caption=q('output')
const player=new Audio(),synth=window.speechSynthesis
const tracks=[{name:'Lagos Rush • Afrobeats',url:'/lagos.mp3'}]
let ducked=false
let index=0,run=null,muted=false,news=false,timeout,nextAt=30,edition=0,volume=.55
function mix(){
  player.muted=muted
  player.volume=volume*(news||ducked?.16:.78)
  q('#listen').textContent=player.paused?'Play':'Pause'
  dial.textContent=(player.paused?'♫ ':'▶ ')+'Eko FM'
}
function tune(i,play=true){
  index=i%tracks.length
  player.src=tracks[index].url
  q('#song').textContent=tracks[index].name
  nextAt=30
  if(play)listen()
}
async function listen(){
  try{await player.play()}catch{q('#song').textContent='Playback unavailable. Try another track.'}
}
function quiet(){
  if(!news)return
  news=false
  clearTimeout(timeout)
  synth?.cancel()
  caption.hidden=true
  mix()
}
function report(){
  quiet()
  const bulletins=[
    'Market news. Egg sellers in Yaba are reporting record sales. Nobody has ordered an omelette.',
    'Traffic update. Yellow buses are blocking the road. Jump the barriers, but steer around the buses.',
    'Sports desk. The Eko runners are training for the cash chase. A straight throw earns a three thousand naira bonus.'
  ]
  const line=run&&run.t>=0?'Chase update. '+run.cash*1000+' naira recovered. '+'Getaway status. '+vehicle(run.ride)+'. Escorts remaining, '+run.escort+'.':bulletins[edition++%bulletins.length]
  news=true;mix()
  caption.textContent='EKO FM • '+line;caption.hidden=false
  timeout=setTimeout(quiet,9300)
  if(synth&&!muted&&volume){
    const u=new SpeechSynthesisUtterance('Eko FM. '+line)
    const voices=synth.getVoices().filter(v=>v.localService&&v.lang.startsWith('en'))
    const voice=voices.find(v=>v.lang==='en-NG')||voices[0]
    if(voice)u.voice=voice
    u.lang=voice?.lang||'en-NG';u.volume=volume
    synth.speak(u)
  }
}
function toggle(open){
  panel.hidden=!open;dial.setAttribute('aria-expanded',String(open))
  if(!open)dial.blur()
}
dial.onclick=()=>toggle(panel.hidden)
document.addEventListener('pointerdown',e=>{if(!fm.contains(e.target))toggle(false)})
fm.onkeydown=e=>{if(e.key==='Escape')toggle(false)}
q('#listen').onclick=()=>{if(player.paused)listen();else{player.pause();quiet()}}
q('#skip').onclick=()=>tune(index+1)
q('#report').onclick=()=>{toggle(false);report()}
q('[type=range]').oninput=e=>{volume=e.target.value/100;mix();if(!volume)quiet()}
const picker=q('[type=file]')
q('#add').onclick=()=>picker.click()
picker.onchange=()=>{
  const start=tracks.length
  for(const file of picker.files)tracks.push({name:file.name,url:URL.createObjectURL(file)})
  if(tracks.length>start)tune(start)
  picker.value=''
}
player.onplay=player.onpause=mix
player.onended=()=>tune(index+1)
player.ontimeupdate=()=>{
  if(player.currentTime>=nextAt){
    nextAt+=30
    if(q('[type=checkbox]').checked&&!ducked&&!news&&!muted&&!document.hidden)report()
  }
}
player.preload='none'
tune(0,false)
export const radio={
  pauseForIntro(){
    const resume=!player.paused
    quiet()
    player.pause()
    return ()=>{if(resume)listen()}
  },
  mute(value){muted=value;if(value)quiet();mix()},
  duck(value){
    if(ducked===value)return
    ducked=value
    if(value&&news)quiet()
    mix()
  },
  update(value){run=value;if(!value)this.duck(false)}
}
