import {soundtrack} from './soundtrack.js'
import {dialogue,boostSeconds} from './taunts.js'
import {api} from './client.js'
import {swipeControls} from './gestures.js'
import {motion} from './room-motion.js'
import {radio} from './radio.js'
import {cities,validCity,citySeed,cityRange,cityOf,cityGoal} from './cities.js'
import {create,track,tick,act,dt,vehicle,multiplier,lead,upgradeCash,rideHits,impact,power,grabTime} from './sim.js'
import {soundBank,burst,hitDuration} from './effects.js'
import {createView} from './street-view.js'
const $=id=>document.getElementById(id)
let profile,recording,frames=0,attempt=0
const identity=api('me').then(({user})=>{
  profile=user
  if(user)$('accountLabel').textContent=user.username?'My runs':'Set name'
}).catch(()=>{})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
const panel=$('panel'),canvas=document.createElement('div')
canvas.id='stage'
document.body.prepend(canvas)
canvas.hidden=true
let s,road,id=1,ws,draw,playing=false,paused=false,muted=false,audio,last,lag,network,notice=0,previous={},raf
const amount=n=>'₦'+(n*1000).toLocaleString('en-US')
// Browser privacy settings and full storage must not interrupt a chase.
const memory=new Map()
function recall(key){
  if(memory.has(key))return memory.get(key)
  try{return Number(localStorage.getItem(key))||0}catch{return 0}
}
function remember(key,value){
  memory.set(key,value)
  try{localStorage.setItem(key,String(value))}catch{}
}
let best=recall('bolaBest')
let selected=recall('bolaRunner'),viewing=false,castId=0,angle=0
if(!Number.isInteger(selected)||selected<0||selected>3)selected=0
let bank,demoHit,demoIndex=0,serial=0,endDelay=0,lastGrab=0
let finale
function endFinale(){
  if(!finale)return
  cancelAnimationFrame(raf)
  soundtrack.phase('menu')
  finale.resume()
  finale=null
  panel.classList.remove('finish')
}
function startFinale(){
  $('hud').hidden=true
  bank?.stop()
  panel.classList.add('finish')
  panel.querySelector('button.primary')?.focus({preventScroll:true})
  panel.scrollTop=0
  const stacked=matchMedia('(max-aspect-ratio: 9/10)')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const stage=finale={start:performance.now(),resume:radio.pauseForIntro()}
  const button=$('finishAudio')
  soundtrack.phase('finish')
  function music(){
    button.textContent=muted?'Sound off':'Sound on'
    button.setAttribute('aria-pressed',String(!muted))
  }
  button.onclick=()=>{$('audio').click();music()}
  music()
  function display(now){
    if(stage!==finale)return
    const beat=(now-stage.start)/500
    draw.finale(reduced.matches ? 6.5 : beat,s.d,stacked.matches)
    if(!reduced.matches)raf=requestAnimationFrame(display)
  }
  display(performance.now())
}
// A touch down is not a playback gesture on every browser. Retry on release
// and after interruptions, without overriding an explicit mute.
for(const event of ['pointerup','touchend','click','keydown'])
  document.addEventListener(event,enableAudio,{capture:true,passive:true})
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&audio)enableAudio()
})
const items=Object.keys(power)
function enableAudio(){
  if(muted)return
  const Context=window.AudioContext||window.webkitAudioContext
  if(Context)try{
    audio??=new Context()
    if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().catch(()=>{})
  }catch{ /* Still allow native music and intro playback. */ }
  soundtrack.unlock(audio)
  if(audio&&!bank)try{bank=soundBank(audio)}catch(e){console.warn('Effects unavailable',e)}
}
$('best').textContent=amount(best)
let cityId=recall('bolaCity')
const cityBest=i=>recall('bolaDistance'+i)
const star=i=>cityBest(i)>=cityGoal(i)?'★ ':''
const cityIcon=i=>'<svg aria-hidden="true" viewBox="0 0 100 60"><use href="#place'+i+'"/></svg>'
function selectCity(i){
  cityId=i
  const city=cities[i]
  $('stamp').innerHTML=cityIcon(i)
  $('levelNo').textContent=star(i)+'Level 0'+(i+1)+' / 05'
  $('levelName').classList.toggle('long',i===2)
  $('levelName').textContent=city.name
  $('chooseCity').setAttribute('aria-label','Choose level · '+city.name)
  $('chooseCity').title=city.route+' · '+city.tip
  $('introCity').textContent=city.name+', Nigeria'
  remember('bolaCity',i)
}
selectCity(validCity(cityId)?cityId:0)
function cycleCity(step){
  selectCity((cityId+step+cities.length)%cities.length)
  beep(430,620+cityId*70,.08)
}
$('cityPrev').onclick=()=>cycleCity(-1)
$('cityNext').onclick=()=>cycleCity(1)
$('chooseCity').onclick=()=>{
  modal('Pick a city','<p class="goalHint">Reach the distance to earn a star. Keep running for a higher score!</p>'+cities.map((city,i)=>
    '<button class="placeRow" aria-pressed="'+(i===cityId)+'"><span class="placeArt">'+cityIcon(i)+'</span><span>'+star(i)+city.name+'<span>'+city.tip+'</span><small>'+cityBest(i)+' / '+cityGoal(i)+' m</small></span></button>'
  ).join(''),[['Back',()=>panel.close()]])
  $('inside').querySelectorAll('.placeRow').forEach((row,i)=>row.onclick=()=>{
    selectCity(i);panel.close();beep(350,760)
  })
}
function beep(hz,end,len=.11){
  if(muted)return
  if(!audio)enableAudio()
  if(!audio||audio.state!=='running')return
  const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime
  o.type='triangle';o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(end,t+len)
  v.gain.value=opening.open?.045:.12;v.gain.exponentialRampToValueAtTime(.001,t+len)
  o.connect(v).connect(audio.destination);o.start();o.stop(t+len)
}
$('audio').onclick=()=>{
  muted=!muted;$('audio').setAttribute('aria-pressed',String(!muted));radio.mute(muted);soundtrack.mute(muted)
  if(muted)bank?.stop()
  else enableAudio()
  $('audio').querySelector('use').setAttribute('href',muted?'#silent':'#sound');beep(330,690)
}
function modal(title,html,buttons){
  endFinale()
  $('inside').innerHTML='<h2 id="dialogTitle">'+title+'</h2>'+html
  buttons.forEach(([label,action,style])=>{
    const b=document.createElement('button');b.textContent=label;b.onclick=action;b.className=style||'';b.disabled=!action
    $('inside').append(b)
  })
  if(!panel.open)panel.showModal()
}
function home(){
  soundtrack.phase('menu')
  endFinale()
  attempt++
  bank?.stop();$('burst').hidden=true
  viewing=false;$('viewer').hidden=true
  radio.update(null);playing=false;paused=false;cancelAnimationFrame(raf)
  if(ws){ws.onclose=null;ws.onmessage=null;ws.close();ws=null}
  panel.close();canvas.hidden=$('hud').hidden=true;$('home').hidden=false
}
$('help').onclick=()=>modal('How to play',`
  <div class="guide">
    <p>Grab items and hit him to recover cash. Stay within <b>19 m</b>. Two collisions with buses or fences end your run.</p>
    <dl>
      <dt>Move</dt><dd>← → or A / D <span>Swipe sideways</span></dd>
      <dt>Jump / recover</dt><dd>↑ or W <span>Swipe up</span></dd>
      <dt>Throw / spit</dt><dd>Space <span>Tap the street</span></dd>
      <dt>Counter</dt><dd>2 hits <span>During speech</span></dd>
    </dl>
    <details><summary>Rice and vehicles</summary>
      <p>Dodge the landing rings. Rice slows you down. Jump when RECOVER appears for a burst of speed.</p>
      <p>Every ₦20,000 speeds up the chase. He gets a keke, then an SUV, then one escort. Both SUVs throw rice. Five team hits put him back on foot for at least five seconds.</p>
    </details>
    <details><summary>Damage and bonus cash</summary>
      <p>Get within 4.7 m for double cash and damage. Each point drops ₦1,000. Hit his lane with an item for ₦3,000 extra. Hit again quickly before he grabs the money back.</p>
      <p><b>Damage</b> · ${items.map(k=>k+' '+power[k]).join(' · ')}</p>
      <p>Land two hits while he speaks to counter automatically and earn double cash for ten seconds.</p>
    </details>
    <details><summary>Sound credits</summary>
      <p>“Seriously?”, “Really?” and “Yes!” are trimmed, levelled excerpts from
      <a href="https://commons.wikimedia.org/wiki/File:Mr_Macaroni_Skit_for_Yoruba_Wikipedia_Video.webm" target="_blank" rel="noopener noreferrer">Mr Macaroni’s skit for Yoruba Wikipedia</a>.
      Credit goes to the Yoruba Wikimedians User Group. The original and edited clips are available under
      <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. No endorsement is implied.</p>
    </details>
    <small>Fictional political satire</small>
  </div>`,[['Choose a runner',()=>chooseRunner()],['Got it',home,'primary']])
$('crew').onclick=()=>modal('Socials',`
  <div class="socialLinks">
    <a href="https://x.com/BOLAMUSTGOOO" target="_blank" rel="noopener noreferrer">X <strong>@BOLAMUSTGOOO ↗</strong></a>
    <a href="https://www.tiktok.com/@angry.youth.9ja" target="_blank" rel="noopener noreferrer">TikTok <strong>@angry.youth.9ja ↗</strong></a>
    <span>#bolamustgo</span>
  </div>`,[['Back',home,'primary']])
const opening=$('opening'),introAudio=$('introAudio')
let introPlayed=false
const speechTimeLeft=()=>Math.max(0,(introAudio.duration||12.68)-introAudio.currentTime)
const lines=[
  [0,'You guys are shouting…'],
  [1.52,'“I must go!”'],
  [3.38,'“I must go!”'],
  [4.98,'“I must go!”'],
  [6.25,'But even when I was not the president…'],
  [10.48,'Did you make it?']
]
function playIntro(){
  introPlayed=true
  enableAudio()
  const restoreRadio=radio.pauseForIntro()
  soundtrack.phase('intro')
  opening.showModal()
  return new Promise(resolve=>{
    let frame,previous=-1,handedOff=false
    // A missing, blocked or stalled clip must not prevent a run.
    const timeout=setTimeout(finish,18000)
    function finish(){
      if(!opening.open)return
      clearTimeout(timeout)
      cancelAnimationFrame(frame)
      introAudio.onended=introAudio.onerror=null
      introAudio.pause()
      if(playing&&introAudio.ended&&s.t<0)s.t=0
      opening.close()
      soundtrack.phase(playing?'chase':'menu')
      opening.classList.remove('countdown')
      restoreRadio()
      resolve()
    }
    function sync(){
      const time=introAudio.currentTime
      const index=lines.findLastIndex(([start])=>time>=start)
      if(index!==previous){
        previous=index
        const phrase=document.createElement('span')
        phrase.textContent=lines[index][1]
        $('quote').replaceChildren(phrase)
        $('quote').classList.toggle('emphasis',index>=1&&index<=3||index===5)
      }
      $('introLine').style.transform='scaleX('+Math.min(1,time/(introAudio.duration||12.68))+')'
      // Let the live countdown take over the picture while the speech continues.
      if(speechTimeLeft()<=3&&!handedOff){
        handedOff=true
        resolve()
      }
      frame=requestAnimationFrame(sync)
    }
    opening.oncancel=e=>{e.preventDefault();finish()}
    $('skipIntro').onclick=finish
    $('muteIntro').onclick=()=>{$('audio').click();finish()}
    introAudio.onended=introAudio.onerror=finish
    introAudio.currentTime=0
    sync()
    introAudio.play().catch(finish)
  })
}
let sceneReady
async function prepare(next,withIntro=false){
  endFinale()
  if(!withIntro)beep(290,640)
  if(!draw)modal('Loading '+cities[cityId].name+'…','',[])
  const intro=withIntro?playIntro():null
  if(!draw){
    try{
      sceneReady??=createView(canvas)
      draw=await sceneReady
    }
    catch(e){sceneReady=null;if(opening.open)$('skipIntro').click();console.error(e);modal('Graphics unavailable','<p>Close unused tabs and reload the game in your browser.</p>',[['Reload',()=>location.reload(),'primary'],['Back',home]]);return}
    if(!panel.open)return
  }
  // Warm the shaders behind the poster before the camera swings into the race.
  if(intro&&opening.open)draw(create([1],citySeed(cityId,0)),[],1,-3,0,0,selected)
  if(intro)await intro
  next()
}
function solo(){
  const current=++attempt
  const city=cityId
  const run=identity.then(()=>current===attempt&&profile?api('start',{city}):null).catch(()=>null)
  prepare(async()=>{
    if(current!==attempt)return
    if(!opening.open)modal('Starting run…','',[['Cancel',home]])
    let timer
    const offline=new Promise(resolve=>{
      timer=setTimeout(()=>current===attempt&&modal('Slow connection','<p>Keep waiting for ranked play or start a local run.</p>',[
        ['Play offline',()=>resolve(null),'primary'],['Cancel',home]
      ]),3500)
    })
    const ticket=await Promise.race([run,offline])
    clearTimeout(timer)
    if(current===attempt&&!playing)startSolo(ticket,city)
  },!muted&&!introPlayed)
}
function startSolo(ticket,city){
  id=1
  begin(create([1],ticket?.seed??citySeed(city,Math.floor(Math.random()*cityRange))))
  if(ticket)recording={id:ticket.id,inputs:[]}
}
$('solo').onclick=solo
function showCharacter(index){
  demoHit=null;$('burst').hidden=true;bank?.stop()
  castId=(index+5)%5;angle=castId?-.31:.39
  $('demo').hidden=!!castId
  $('actorName').textContent=['Chief Bola','Eko','Zee','Tunde','Amara'][castId]
  $('role').textContent=castId?'Solo runner · '+castId+'/4':'The getaway'
  $('pick').textContent=castId?'Run as '+$('actorName').textContent:'Pick a runner'
}
$('demo').onclick=()=>{
  enableAudio()
  const type=items[demoIndex]
  demoHit={...impact(type,type==='Spit'),seq:-1-demoIndex,t:performance.now()/1000}
  if(!muted)bank?.hit(type)
  demoIndex=(demoIndex+1)%items.length
  $('demo').textContent='Test '+items[demoIndex]
}
const chooseRunner=()=>prepare(()=>{
  panel.close();viewing=true;$('home').hidden=true;canvas.hidden=$('viewer').hidden=false
  showCharacter(0)
  function display(now){
    if(!viewing)return
    const time=now/1000,age=demoHit?Math.max(0,time-demoHit.t):0
    if(demoHit?.grab&&age>=grabTime&&!demoHit.caught){
      demoHit.caught=true
      if(!muted)bank?.grab()
    }
    if(age>1.45)demoHit=null
    const spot=draw.preview(castId,time,angle,demoHit)
    burst($('burst'),demoHit,age,spot,true)
    raf=requestAnimationFrame(display)
  }
  raf=requestAnimationFrame(display)
})
$('prev').onclick=()=>showCharacter(castId-1)
$('next').onclick=()=>showCharacter(castId+1)
$('back').onclick=home
$('pick').onclick=()=>{
  if(!castId)return showCharacter(selected+1)
  selected=castId-1;remember('bolaRunner',selected);home();solo()
}
$('multi').onclick=()=>prepare(multiplayer)
function multiplayer(error=''){
  modal('Multiplayer','<p>Host a chase in <b>'+cities[cityId].name+'</b> or enter a code to join a friend’s city. 2–4 players.</p><p><b>'+error+'</b></p><input id="code" maxlength="10" autocapitalize="characters" spellcheck="false" placeholder="10-character room code" aria-label="Room code">',
  [['Join room',()=>{let code=$('code').value.trim().toUpperCase();if(/^[A-HJ-NP-Z2-9]{10}$/.test(code))connect(code);else multiplayer('Enter the 10-character room code.')},'green'],['Create room',()=>connect(),'primary'],['Back',home]])
}
function connect(code){
  modal('Connecting…','',[['Cancel',home]])
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws')
  ws.onopen=()=>ws.send(JSON.stringify(code?{kind:'join',code}:{kind:'create',city:cityId}))
  ws.onclose=()=>{home();multiplayer('Connection lost. Try again.')}
  ws.onmessage=e=>{
    const m=JSON.parse(e.data)
    // The server can finish saving while the fall animation is still running.
    if(m.kind==='saved'||m.kind==='unsaved'){ws.saveResult=m;return}
    if(m.kind==='error'){home();multiplayer('Room full, missing or already running.');return}
    if(m.kind==='lobby'){
      id=m.id
      const ready=m.ready.includes(id)
      const canStart=m.ids.length>1&&m.ready.length===m.ids.length
      const slots=Array.from({length:4},(_,i)=>{
        const runner=m.ids[i]
        if(!runner)return '<li class="empty">Open slot</li>'
        const label=!i?'Host':m.ready.includes(runner)?'Ready':'Waiting'
        return '<li>Runner '+runner+(runner===id?' (you)':'')+'<strong>'+label+'</strong></li>'
      }).join('')
      const action=m.host
        ?[canStart?'Start chase':m.ids.length===1?'Waiting for players':'Waiting for crew',canStart?()=>ws.send('{"kind":"start"}'):null,'primary']
        :[ready?'Cancel ready':'Ready up',()=>ws.send(JSON.stringify({kind:'ready',ready:!ready})),'primary']
      modal('Room '+m.code,'<p><b>'+cities[m.city??0].name+'</b> · '+m.ids.length+'/4 runners</p><ul class="roster">'+slots+'</ul><p>For team rankings, everyone must finish on separate signed-in accounts.</p>',
        [action,['Copy room code',async e=>{
          const button=e.currentTarget
          try{await navigator.clipboard.writeText(m.code);button.textContent='Copied!'}
          catch{button.textContent='Room code '+m.code}
        },'green'],['Leave room',home]])
    }
    if(m.kind==='state'){
      if(!playing)begin(m.s)
      else{
        s=m.s
        network.accept(s,performance.now())
        road.extend(s.d)
      }
    }
  }
}
function begin(state){
  if(!opening.open)soundtrack.phase('chase')
  const index=cityOf(state.seed),city=cities[index]
  $('call').dataset.city=city.name+' · '+cityGoal(index)+' m ★'
  recording=null;frames=0
  gestures.cancel()
  serial=lastGrab=endDelay=0
  panel.close();$('home').hidden=true;canvas.hidden=$('hud').hidden=false
  if(opening.open)opening.classList.add('countdown')
  $('taunt').hidden=true;s=state;road=track(s.seed);previous={};notice=0;lag=0;playing=true;paused=false
  $('pause').textContent=ws?'×':'Ⅱ'
  $('label').textContent=ws?'Team':'Recovered'
  $('standings').hidden=!ws
  $('standings').textContent=''
  $('track').max=upgradeCash
  last=performance.now()
  if(ws){
    network=motion(id)
    network.accept(s,last)
  }
  raf=requestAnimationFrame(loop)
}
function stop(){
  if(!playing||panel.open||s.end)return
  gestures.cancel()
  paused=!ws
  if(paused){cancelAnimationFrame(raf);soundtrack.phase('paused');bank?.stop();radio.duck(false)}
  const index=cityOf(s.seed)
  modal(ws?'Leave chase?':'Paused',ws?'<p>The team keeps running.</p>':'<p>'+cities[index].name+' · '+cities[index].route+'<br>'+Math.floor(s.players[0].d)+' / '+cityGoal(index)+' m ★</p>',[
    ['Continue',resume,'primary'],
    [muted?'Turn sound on':'Mute sound',e=>{
      $('audio').click()
      e.currentTarget.textContent=muted?'Turn sound on':'Mute sound'
    }],
    ['Quit to menu',home]
  ])
}
function resume(){soundtrack.phase('chase');panel.close();if(paused)raf=requestAnimationFrame(loop);paused=false;last=performance.now()}
$('pause').onclick=stop
panel.oncancel=e=>{e.preventDefault();playing?resume():home()}
document.onvisibilitychange=()=>{if(document.hidden&&!ws)stop()}
function renderTaunt(p){
  if(!muted)bank?.prepare(s)
  const card=$('taunt'),talk=s.talk
  const speaking=talk&&s.t<talk.end&&!s.end&&!p.fallen
  const boosted=p.doubleUntil>s.t
  const speech=talk&&!s.end&&!p.fallen?dialogue(talk,p.doubleUntil,s.t):null
  const audible=!!(speech?.file&&!muted&&bank?.talk(speech.file,speech.offset,boosted))
  if(!audible)bank?.stopTalk()
  const hide=!!(s.end||p.fallen||!talk||!(speaking||boosted))
  if(card.hidden!==hide)card.hidden=hide
  if(card.hidden){card.classList.remove('boosted');return}
  const time=end=>Math.ceil(end-s.t)+'s'
  const line=speech.line
  if($('talkLine').textContent!==line)$('talkLine').textContent=line
  const label=boosted?'2× CASH MULTIPLIER · '+time(p.doubleUntil):'Rage bait · Hit '+p.talkHits+'/2 · '+time(talk.end)
  if($('talkLabel').textContent!==label)$('talkLabel').textContent=label
  if(boosted&&!card.classList.contains('boosted'))beep(680,1360,.15)
  card.classList.toggle('boosted',boosted)
  if(boosted)$('bonusTime').value=(p.doubleUntil-s.t)/boostSeconds
}
function input(key){
  if(!playing||panel.open||s.t<0)return
  if(ws){if(ws.readyState===1)ws.send(JSON.stringify(network.input(s,key)))}
  else{
    if(recording&&!s.end){
      if(recording.inputs.length>=18000)recording=null
      else recording.inputs.push([frames,key])
    }
    act(s,s.players[0],key)
  }
}
for(const key of ['left','right','jump','throw'])$(key).onpointerdown=e=>{e.preventDefault();input(key)}
document.addEventListener('keydown',e=>{
  if(opening.open)return
  if(viewing){
    if(e.code==='Escape')home()
    if(e.code==='ArrowRight')showCharacter(castId+1)
    if(e.code==='ArrowLeft')showCharacter(castId-1)
    return
  }
  if(e.target.closest?.("#fm"))return
  if(!$('home').hidden&&!panel.open&&['ArrowLeft','ArrowRight'].includes(e.code)){
    e.preventDefault();cycleCity(e.code==='ArrowRight'?1:-1);return
  }
  if(!playing||e.repeat||panel.open)return
  e.preventDefault()
  if(['Escape','KeyP'].includes(e.code))stop()
  else{
    const key={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',Space:'throw'}[e.code]
    if(key)input(key)
  }
})
const gestures=swipeControls(input)
const hud=$('hud')
hud.classList.toggle('swiping',matchMedia('(pointer: coarse)').matches)
document.addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch')hud.classList.add('swiping')
},true)
let rotation
for(const surface of [canvas,$('taunt')]){
  surface.style.touchAction='none'
  surface.onpointerdown=e=>{
    if(surface!==canvas&&!hud.classList.contains("swiping"))return
    if(viewing){
      rotation=e
      surface.setPointerCapture(e.pointerId)
    }else if(playing&&!panel.open&&s.t>=0){
      gestures.begin(e,surface!==canvas)
    }
  }
  surface.onpointermove=e=>{
    if(viewing&&rotation?.pointerId===e.pointerId){
      angle+=(e.clientX-rotation.clientX)*.013
      rotation=e
    }else gestures.move(e)
  }
  surface.onpointerup=e=>{rotation=null;gestures.end(e)}
  surface.onpointercancel=surface.onlostpointercapture=e=>{rotation=null;gestures.cancel(e)}
}
function say(text,hz,end,duration=.87){
  $('toast').textContent=text;notice=s.t+duration;beep(hz,end,.17)
}
// Keep static HUD text out of layout and accessibility updates between changes.
function writeHud(id,value){
  const el=$(id),text=String(value)
  if(el.textContent!==text)el.textContent=text
}
function loop(now){
  if(!playing||paused)return
  raf=requestAnimationFrame(loop)
  let elapsed=Math.min(.15,(now-last)/1000);last=now
  if(opening.open){
    // Drive the camera, numerals and beeps from the audio clock until "Oya!".
    s.t=-Math.min(3,speechTimeLeft())
  }else if(!ws){
    lag+=elapsed
    while(lag>=dt){
      if(recording&&s.t<0){
        s.t=Math.min(0,s.t+dt)
      }else if(!s.end){
        tick(s,road)
        if(recording)frames++
      }
      lag-=dt
    }
  }
  radio.update(s);const p=s.players.find(r=>r.id===id)
  if(ws&&s.t>=0&&(previous.cash!==s.cash||previous.runners!==s.players.length||previous.stateTime<0)){
    const board=s.players.slice().sort((a,b)=>b.score-a.score||a.id-b.id)
    const standings=board.map((r,i)=>(i+1)+'. '+(r===p?'YOU':'P'+r.id)+'  '+amount(r.score)).join('\n')
    if($('standings').textContent!==standings)$('standings').textContent=standings
  }
  renderTaunt(p)
  if(s.end)endDelay+=elapsed
  const extra=s.end?endDelay:ws?network.time(s,now,elapsed)-s.t:lag
  const spot=draw(s,road,id,s.t+extra,s.d,elapsed,ws?null:selected)
  for(const hit of s.drops){
    if(hit.seq>serial){
      serial=hit.seq
      if(!muted)bank?.hit(hit.type)
      $('toast').textContent=''
    }
    if(hit.caught&&hit.seq>lastGrab){
      lastGrab=hit.seq
      if(!muted)bank?.grab()
    }
  }
  const missed=p.result&&!p.result.amount&&p.result.t!==previous.result?.t
  if(!muted&&!s.end&&!p.fallen){
    if(s.wrecks>previous.wrecks)bank?.crowd(true)
    else if(missed)bank?.crowd()
  }
  const duck=!!bank?.speaking
  soundtrack.duck(duck)
  radio.duck(duck)
  const hit=s.drops.at(-1)
  const crashAge=p.crash?s.t+extra-p.crash.t:Infinity
  if(crashAge<.58)burst($('burst'),{...p.crash,seq:p.crash.t,damage:6,caption:p.fallen?'DOWN!':p.crash.type==='Rice'?'SLOWED':'LAST CHANCE'},crashAge,{x:.48,y:.65})
  else burst($('burst'),hit,hit?s.t+extra-hit.t:0,spot)
  const call=s.t<0?Math.ceil(-s.t):s.t<.55?'Oya!':''
  if(call!==previous.call&&call)beep(call==='Oya!'?750:430,300)
  writeHud('call',call)
  if(p.item&&p.item!==previous.item)say(p.item+' · '+power[p.item]+' DMG',510,1200)
  if(p.bumps>previous.bumps)say(p.fallen?'Down!':'Last chance!',160,55)
  if(p.crash&&p.crash.t!==previous.crash?.t&&!muted)bank?.cue(p.crash.type,.62)
  if(p.jump&&!previous.jump)beep(220,620)
  if(p.shot&&!previous.shot&&!muted)bank?.cue('Throw',.37)
  if(missed)say('Miss! Match his lane',130,65)
  if(s.t>=notice||s.t<0)writeHud('toast','')
  const target=(Math.floor(s.cash/upgradeCash)+1)*upgradeCash
  const upgraded=s.ride>previous.ride||s.escort>previous.escort
  writeHud('upgradeLabel',s.escort?'Speed up':'Upgrade')
  if(previous.cash!==s.cash){
    writeHud('money',amount(s.cash))
    $('track').value=s.cash%upgradeCash
  }
  if(previous.ride!==s.ride||previous.armor!==s.armor){
    $('cash').max=rideHits
    $('cash').value=s.armor
    $('cash').hidden=!s.ride
  }
  writeHud('dist',s.reinforceAt>s.t&&s.level<Math.floor(s.cash/upgradeCash)?'In '+Math.ceil(s.reinforceAt-s.t)+'s':'₦'+target+'k')
  const gap=s.d+lead-p.d
  const danger=s.rice&&s.rice.d>p.d&&Math.abs(s.rice.lane-p.x)<.65
  const ready=p.recover>0&&p.stun<.55&&p.slow<1.53
  if(!muted){
    if(s.rice&&s.rice.t!==previous.riceTime)bank?.cue('Dash',.31)
    if(upgraded){bank?.cue('Motor');if(!duck)bank?.cue('Horn',.31)}
    if(p.boost>1.5&&previous.ready)bank?.cue('Dash')
    if(!p.jump&&!p.stun&&Math.floor(p.stride*4)!==Math.floor(previous.stride*4))bank?.cue('Step',.12)
  }
  if(ready&&!previous.ready)beep(390,980)
  if(p.boost>1.5&&previous.ready)beep(170,1050,.39)
  if(s.wrecks>previous.wrecks)say('Back on foot!',950,180,.45)
  else if(upgraded&&crashAge>.58&&!p.fallen)
    say((s.escort?'Two-car convoy':vehicle(s.ride))+' · '+s.speed.toFixed(1)+' m/s',110,660,.44)
  const status=ready?'RECOVER!':danger?'Rice! Dodge':p.slow?'Slowed':p.stun?'Tripped':p.boost?'Sprint':vehicle(s.ride)
  writeHud('pace',p.fallen?'DOWN · 2/2':(p.bumps?'1/2 · ':'')+status+' · '+gap.toFixed(1)+' m · ×'+multiplier(gap)+(s.ride?(s.escort?' · 1 escort':'')+' · '+s.armor+(s.armor===1?' hit left':' hits left'):''))
  const mode=danger||p.slow||ready?'danger':p.boost?'fast':''
  if($('pace').dataset.mode!==mode)$('pace').dataset.mode=mode
  writeHud('jump',ready?'Recover':'Jump')
  const route=cityOf(s.seed),goal=cityGoal(route)
  if(p.d>=goal&&(previous.d??0)<goal){
    say('★ '+cities[route].name+' cleared!',680,1300)
    if(cityBest(route)<goal)remember('bolaDistance'+route,goal)
    if(cityId===route)selectCity(cityId)
  }
  previous={...p,stateTime:s.t,runners:s.players.length,armor:s.armor,cash:s.cash,riceTime:s.rice?.t,call,ready,ride:s.ride,escort:s.escort,wrecks:s.wrecks}
  if(p.score>best){best=p.score;remember('bolaBest',best);$('best').textContent=amount(best)}
  writeHud('throw',p.cool>0?p.cool.toFixed(1)+'s':p.item||'Spit')
  const opacity=p.cool>0?'0.64':'1'
  if($('throw').style.opacity!==opacity)$('throw').style.opacity=opacity
  if(hud.classList.contains('swiping')){
    writeHud('swipeUp',ready?'↑ Recover':'↑ Jump')
    writeHud('tapThrow',p.cool>0?'Ready in '+p.cool.toFixed(1)+'s':p.item?'Tap to throw '+p.item:'Tap to spit')
  }
  if(s.end||p.fallen){
    if(p.fallen&&s.t+extra-p.fallTime<1.45)return
    if(!p.fallen&&hit&&s.t+extra-hit.t<hitDuration)return
    if(Math.floor(p.d)>cityBest(route))remember('bolaDistance'+route,Math.floor(p.d))
    const nextCity=(route+1)%cities.length
    $('burst').hidden=true
    radio.update(null);playing=false;cancelAnimationFrame(raf)
    const sock=ws
    const team=!!sock
    if(ws){ws.onclose=null;ws.onmessage=null;ws=null}
    best=Math.max(best,p.score);remember('bolaBest',best);$('best').textContent=amount(best)
    beep(s.end==='won'?350:240,s.end==='won'?1080:55,.45)
    modal(p.fallen?'Game over!':s.end==='won'?'Cash recovered!':'He got away!',
      `<div class="tally">
        <small>${cities[cityOf(s.seed)].name} · ${team?(s.end?'Team total':'Team cash so far'):'Cash recovered'}</small>
        <strong>${amount(s.cash)}</strong>
        <p>${p.d>=goal?'★ City cleared!':Math.floor(p.d)+' / '+goal+' m for a star'}${s.snatched?' · He grabbed back '+amount(s.snatched):''}</p>
      </div>
      <div class="stats">
        <span><b>${Math.floor(p.d)} m</b>Distance</span>
        <span><b>${p.hits}</b>Hits</span>
        <span><b>${p.bumps}/2</b>Collisions</span>
      </div>`+
      (team?s.players.slice().sort((a,b)=>b.score-a.score).map(r=>
        '<div class="runnerScore"><span>'+(r===p?'You':'P'+r.id)+'</span><b>'+amount(r.score)+'</b></div>').join(''):'')+
      '<div id="saveNote" role="status"></div><div class="finishLinks"><a href="/ranks.html#'+(team?'squads':'general')+'">Leaderboard ↗</a><button id="finishAudio" aria-label="Toggle sound"></button></div>',
      [[team?'Multiplayer':'Run again',team?()=>multiplayer():solo,'primary'],
       ...(!team&&p.d>=goal?[['Next · '+cities[nextCity].name,()=>{selectCity(nextCity);solo()},'green']]:[]),['Main menu',home]])
    startFinale()
    if(sock){
      const notice=$('saveNote')
      notice.textContent=profile?'Saving team result…':'Sign in to save this team result.'
      let timer
      const finishSave=m=>{
        if(m.kind!=='saved'&&m.kind!=='unsaved')return
        clearTimeout(timer)
        sock.onclose=null
        if(m.kind==='saved')notice.textContent='Your multiplayer score is saved.'
        else if(profile||m.reason!=='session')notice.textContent=m.reason==='session'?'Could not save · sign in again to keep this result.':'Could not save team result.'
        sock.close()
      }
      if(sock.saveResult)finishSave(sock.saveResult)
      else{
        timer=setTimeout(()=>sock.close(),4000)
        sock.onmessage=e=>finishSave(JSON.parse(e.data))
        sock.onclose=()=>{
          clearTimeout(timer)
          if(profile)notice.textContent='Could not confirm the save. Check your run history.'
        }
      }
    }
    if(profile&&!team){
      const notice=$('saveNote')
      notice.textContent=recording?'Verifying run…':'Offline run · saved on this device only'
      if(recording)api('finish',{...recording,frames})
        .then(({cash})=>notice.textContent='Verified · ₦'+Number(cash).toLocaleString('en-US'))
        .catch(()=>notice.textContent='Could not verify · local best only')
    }
  }
}
