import {normalizeFeed,rotation} from './bulletins.js'
import {soundtrack} from './soundtrack.js'
const fm=document.createElement('aside')
fm.id='fm'
fm.innerHTML=`
<section hidden>
<small>99.7 • GAME RADIO</small>
<h2>Eko FM</h2>
<div class="newsDesk">
  <small>Naija Speaks / Creator radio</small>
  <select id="stories" aria-label="Creator recording"><option>Loading stories…</option></select>
  <div class="keys"><button id="onAir" class="primary" disabled>Play radio</button><button id="report" disabled>Next story</button></div>
  <div id="credit" aria-live="polite"></div>
  <a id="source" target="_blank" rel="noopener noreferrer" hidden>Original post ↗</a>
</div>
<label>Volume <input type="range" min="0" max="100" value="55"></label>
<div id="song"></div>
<div class="keys"><button id="listen">Play music</button><button id="skip">Next track</button></div>
<label><input type="checkbox" checked> Creator break every 30s of music</label>
<button id="add">Add local music</button>
<input hidden type="file" accept="audio/*" multiple>
</section>
<output hidden></output>
<button id="dial" aria-expanded="false">♫ Eko FM</button>`
document.body.append(fm)
const q=s=>fm.querySelector(s), panel=q('section'), dial=q('#dial'),caption=q('output')
const player=new Audio()
const voice=new Audio(),stories=q('#stories'),onAir=q('#onAir')
voice.preload='none'
const queue=rotation(),songs=rotation(),unavailable=new Set()
let feed=[],air=null,resumeSong=false,loading=false,lastSync=0,captionTimeout,playId=0
// The speech MP3s already carry the broadcast EQ. Use a wider band for music.
let context,musicSource
function tuneReceiver(){
  if(!window.AudioContext)return
  try{
    context??=new window.AudioContext()
    if(context.state!=='running')context.resume().catch(()=>{})
    if(musicSource||context.state!=='running')return
    function filter(type,hz,q,gain=0){
      const node=context.createBiquadFilter()
      node.type=type
      node.frequency.value=hz
      node.Q.value=q
      node.gain.value=gain
      return node
    }
    const bass=filter('highpass',48,.7)
    const body=filter('peaking',175,.8,1.2)
    const presence=filter('peaking',3100,.9,1.4)
    const treble=filter('lowpass',11500,.7)
    const comp=context.createDynamicsCompressor()
    comp.threshold.value=-16
    comp.knee.value=12
    comp.ratio.value=2.4
    comp.attack.value=.012
    comp.release.value=.18
    bass.connect(body).connect(presence).connect(treble).connect(comp).connect(context.destination)
    musicSource=context.createMediaElementSource(player)
    musicSource.connect(bass)
  }catch{
    // Keep the native media path on browsers that cannot attach the receiver.
    if(musicSource)musicSource.connect(context.destination)
  }
}
function credit(item){
  return '@'+item.creator+' · '+item.date+' · '+item.category
}
function showCredit(){
  const item=air||feed.find(row=>row.id===stories.value)
  q('#source').hidden=!item
  if(item)q('#source').href=item.url
  q('#credit').textContent=item?credit(item):'Continuous shuffle · '+feed.length+' stories'
  q('#report').disabled=!feed.length
  onAir.disabled=!feed.length
}
async function refresh(){
  if(loading||document.hidden||Date.now()-lastSync<60000)return
  loading=true
  try{
    const res=await fetch('/broadcast/playlist.json',{cache:'no-store',signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error()
    const rows=normalizeFeed(await res.json())
    if(!rows.length)throw Error()
    const selected=air?.id||stories.value
    feed=rows
    unavailable.clear()
    const choices=air&&!feed.some(row=>row.id===air.id)?[air,...feed]:feed
    stories.replaceChildren(new Option('Shuffle all stories',''),...choices.map(row=>new Option(row.title,row.id)))
    stories.value=choices.some(item=>item.id===selected)?selected:''
    showCredit()
    lastSync=Date.now()
  }catch{
    if(!feed.length){
      stories.replaceChildren(new Option('Creator desk offline',''))
      q('#credit').textContent='Music is still available.'
    }
  }finally{loading=false}
}
function endStory(resume=true){
  if(!air)return
  playId++
  air=null
  voice.pause()
  stories.value=''
  showCredit()
  clearTimeout(captionTimeout)
  caption.hidden=true
  const restart=resumeSong&&resume
  resumeSong=false
  mix()
  if(restart)listen()
}
function nextStory(interlude=false){
  const next=queue.next(feed.filter(item=>!unavailable.has(item.id)))
  if(next)return playStory(next,interlude)
  endStory()
  q('#credit').textContent='No recordings available. Try again.'
}
function storyFailed(){
  if(!air)return
  unavailable.add(air.id)
  nextStory(resumeSong)
}
async function playStory(item,interlude=false){
  tuneReceiver()
  resumeSong=interlude
  player.pause()
  air=item
  stories.value=item.id
  showCredit()
  caption.textContent=item.title+' / '+credit(item)
  caption.hidden=false
  clearTimeout(captionTimeout)
  captionTimeout=setTimeout(()=>{caption.hidden=true},3600)
  voice.src=item.src
  return startVoice()
}
async function startVoice(){
  const id=++playId
  try{await voice.play()}catch(error){
    if(id!==playId||!air||error.name==='AbortError')return
    if(error.name==='NotAllowedError'){
      q('#credit').textContent='Tap Resume to continue listening.'
    }else return storyFailed()
  }
  mix()
}
voice.onplay=voice.onpause=mix
voice.onended=()=>{if(air)return resumeSong?endStory():nextStory()}
voice.onerror=storyFailed
onAir.onclick=()=>{
  if(air)return voice.paused?startVoice():voice.pause()
  unavailable.clear()
  const selected=feed.find(row=>row.id===stories.value)
  return selected?playStory(queue.mark(selected)):nextStory()
}
stories.onchange=()=>{
  if(!air)return showCredit()
  const selected=feed.find(row=>row.id===stories.value)
  if(selected){
    unavailable.delete(selected.id)
    return playStory(queue.mark(selected))
  }
  return nextStory()
}
refresh()
setInterval(refresh,5*60*1000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
const tracks=[{id:0,name:'Lagos Rush • Afrobeats',url:'/lagos.mp3'}]
let ducked=false
let muted=false,nextAt=30,volume=.55
function mix(){
  soundtrack.radio(!player.paused||!voice.paused)
  voice.muted=muted
  voice.volume=volume*(ducked?.18:1)
  player.muted=muted
  player.volume=volume*(ducked?.16:.78)
  q('#listen').textContent=player.paused?'Play music':'Pause music'
  onAir.textContent=air?(voice.paused?'Resume':'Pause radio'):'Play radio'
  dial.textContent=(!voice.paused||!player.paused?'▶ ':'♫ ')+'Eko FM'
}
function tune(track,play=true){
  endStory(false)
  player.src=track.url
  q('#song').textContent=track.name
  nextAt=30
  if(play)listen()
}
async function listen(){
  tuneReceiver()
  endStory(false)
  try{await player.play()}catch{q('#song').textContent='Playback unavailable. Try another track.'}
}
function toggle(open){
  if(open)refresh()
  panel.hidden=!open;dial.setAttribute('aria-expanded',String(open))
  if(!open)dial.blur()
}
dial.onclick=()=>toggle(panel.hidden)
document.addEventListener('pointerdown',e=>{if(!fm.contains(e.target))toggle(false)})
fm.onkeydown=e=>{if(e.key==='Escape')toggle(false)}
q('#listen').onclick=()=>{if(player.paused)listen();else player.pause()}
q('#skip').onclick=()=>tune(songs.next(tracks))
q('#report').onclick=()=>nextStory(resumeSong)
q('[type=range]').oninput=e=>{volume=e.target.value/100;mix()}
const picker=q('[type=file]')
q('#add').onclick=()=>picker.click()
picker.onchange=()=>{
  const start=tracks.length
  for(const file of picker.files)tracks.push({id:tracks.length,name:file.name,url:URL.createObjectURL(file)})
  if(tracks.length>start)tune(songs.next(tracks.slice(start)))
  picker.value=''
}
player.onplay=()=>{tuneReceiver();mix()}
player.onpause=mix
player.onended=()=>tune(songs.next(tracks))
player.ontimeupdate=()=>{
  if(player.currentTime>=nextAt){
    nextAt+=30
    if(q('[type=checkbox]').checked&&!ducked&&!muted&&!document.hidden&&!air&&feed.length)nextStory(true)
  }
}
player.preload='none'
tune(songs.next(tracks),false)
export const radio={
  pauseForIntro(){
    const current=voice.paused?null:air,resume=!player.paused
    if(current)voice.pause()
    player.pause()
    return ()=>{
      if(current&&air===current)startVoice()
      else if(resume&&!air)listen()
    }
  },
  mute(value){muted=value;mix()},
  duck(value){
    if(ducked===value)return
    ducked=value
    mix()
  },
  update(value){if(!value)this.duck(false)}
}
