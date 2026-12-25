import {create,track,tick,act,dt,finish,impact,power,grabTime} from './sim.js'
import {soundBank,burst} from './effects.js'
const $=id=>document.getElementById(id)
const panel=$('panel'),canvas=document.createElement('canvas')
document.body.prepend(canvas)
canvas.hidden=true
let s,road,id=1,ws,draw,playing=false,paused=false,muted=false,audio,last,lag,stamp,notice=0,previous={},raf
const amount=n=>'₦'+(n*1000).toLocaleString('en-US')
let best=Number(localStorage.bolaBest)||0
let selected=Number(localStorage.bolaRunner)||0,viewing=false,castId=0,angle=0
let bank,demoHit,demoIndex=0,serial=0,endDelay=0,lastGrab=0
const items=Object.keys(power)
function enableAudio(){
  if(muted||!window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume()
  bank??=soundBank(audio)
}
$('best').textContent=amount(best)
function beep(hz,end,len=.11){
  if(muted||!window.AudioContext)return
  enableAudio()
  const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime
  o.type='triangle';o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(end,t+len)
  v.gain.value=.12;v.gain.exponentialRampToValueAtTime(.001,t+len)
  o.connect(v).connect(audio.destination);o.start();o.stop(t+len)
}
$('audio').onclick=()=>{
  muted=!muted;if(muted)bank?.stop()
  $('audio').querySelector('use').setAttribute('href',muted?'#silent':'#sound');beep(330,690)
}
function modal(title,html,buttons){
  $('inside').innerHTML='<h2>'+title+'</h2>'+html
  buttons.forEach(([label,action,style])=>{
    const b=document.createElement('button');b.textContent=label;b.onclick=action;b.className=style||'';b.disabled=!action
    $('inside').append(b)
  })
  if(!panel.open)panel.showModal()
}
function home(){
  bank?.stop();$('burst').hidden=true
  viewing=false;$('viewer').hidden=true
  playing=false;paused=false;cancelAnimationFrame(raf)
  if(ws){ws.onclose=null;ws.onmessage=null;ws.close();ws=null}
  panel.close();canvas.hidden=$('hud').hidden=true;$('home').hidden=false
}
$('help').onclick=()=>modal('How to play',
  '<p>Recover <b>₦100,000 per runner</b> before Chief Bola escapes at 620 m.</p><p><b>← → or A / D</b> · Collect glowing items and dodge buses. <b>↑ or W</b> jumps barriers. On phones, swipe or use the buttons.</p><p><b>Space or tap</b> · Throw. Empty hands? Spit in his lane.</p><p>'+items.map(k=>k+' '+power[k]).join(' · ')+'</p><p>Each damage point drops ₦1,000. Match his lane with an item for ₦3,000 extra. Otherwise he can grab some back. Hit him again quickly to stop him!</p><p>This chase is fictional political satire.</p>',[['Got it',home,'primary']])
async function prepare(next){
  beep(290,640)
  if(!draw){
    modal('Loading Lagos…','',[])
    try{draw=await (await import('./scene.js')).build(canvas)}
    catch(e){console.error(e);modal('Graphics unavailable','<p>Enable WebGL 2 and hardware acceleration in your browser, then reload.</p>',[['Back',home]]);return}
    if(!panel.open)return
  }
  next()
}
function solo(){prepare(()=>{id=1;begin(create([1]))})}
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
$('crew').onclick=()=>prepare(()=>{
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
  selected=castId-1;localStorage.bolaRunner=selected;home();solo()
}
$('multi').onclick=()=>prepare(multiplayer)
function multiplayer(error=''){
  modal('Multiplayer','<p>Team up with 2–4 runners on this server. Share your room code with friends.</p><p><b>'+error+'</b></p><input id="code" maxlength="5" inputmode="numeric" placeholder="5-digit room code" aria-label="Room code">',
  [['Join room',()=>{let code=$('code').value.trim();if(/^\d{5}$/.test(code))connect(code);else multiplayer('Enter five digits.')},'green'],['Create room',()=>connect(),'primary'],['Back',home]])
}
function connect(code){
  modal('Connecting…','',[['Cancel',home]])
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host)
  ws.onopen=()=>ws.send(JSON.stringify({kind:code?'join':'create',code}))
  ws.onclose=()=>{home();multiplayer('Connection lost. Try again.')}
  ws.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.kind==='error'){home();multiplayer('Room full, missing or already running.');return}
    if(m.kind==='lobby'){
      id=m.id
      modal('Room '+m.code,'<p>Share this code with your crew.</p><p>'+m.ids.map(i=>'Runner '+i+(i===id?' (you)':'')).join(' · ')+'</p>',
      [[m.host?'Start chase':'Waiting for host',m.host&&m.ids.length>1?()=>ws.send('{"kind":"start"}'):null,'primary'],['Leave room',home]])
    }
    if(m.kind==='state'){
      if(!playing)begin(m.s)
      else{s=m.s;stamp=performance.now()}
    }
  }
}
function begin(state){
  serial=lastGrab=endDelay=0
  panel.close();$('home').hidden=true;canvas.hidden=$('hud').hidden=false
  s=state;road=track(s.seed);previous={};notice=0;lag=0;playing=true;paused=false
  $('pause').textContent=ws?'×':'Ⅱ'
  $('label').textContent=ws?'Team':'Recovered'
  $('cash').max=s.goal;$('track').max=finish
  last=stamp=performance.now()
  raf=requestAnimationFrame(loop)
}
function stop(){
  if(!playing||panel.open||s.end)return
  paused=!ws
  modal(ws?'Leave chase?':'Paused',ws?'<p>The team keeps running.</p>':'',[['Continue',resume,'primary'],['Quit to menu',home]])
}
function resume(){panel.close();paused=false;last=performance.now()}
$('pause').onclick=stop
panel.oncancel=e=>{e.preventDefault();playing?resume():home()}
document.onvisibilitychange=()=>{if(document.hidden&&!ws)stop()}
function input(key){
  if(!playing||panel.open||s.t<0)return
  if(ws){if(ws.readyState===1)ws.send(JSON.stringify({kind:'act',key}))}
  else act(s,s.players[0],key)
}
for(const key of ['left','right','jump','throw'])$(key).onpointerdown=e=>{e.preventDefault();input(key)}
document.addEventListener('keydown',e=>{
  if(viewing){
    if(e.code==='Escape')home()
    if(e.code==='ArrowRight')showCharacter(castId+1)
    if(e.code==='ArrowLeft')showCharacter(castId-1)
    return
  }
  if(!playing||e.repeat||panel.open)return
  e.preventDefault()
  if(['Escape','KeyP'].includes(e.code))stop()
  else{
    const key={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',Space:'throw'}[e.code]
    if(key)input(key)
  }
})
canvas.style.touchAction='none'
let start
canvas.onpointerdown=e=>{start=e;canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
  if(viewing&&start){angle+=(e.clientX-start.clientX)*.013;start=e}
}
canvas.onpointercancel=()=>{start=null}
canvas.onpointerup=e=>{
  if(!start)return
  const x=e.clientX-start.clientX,y=e.clientY-start.clientY
  input(Math.max(Math.abs(x),Math.abs(y))<23?'throw':Math.abs(x)>Math.abs(y)?x>0?'right':'left':'jump')
  start=null
}
function say(text,hz,end){
  $('toast').textContent=text;notice=s.t+.87;beep(hz,end,.17)
}
function loop(now){
  if(!playing)return
  raf=requestAnimationFrame(loop)
  if(paused)return
  let elapsed=Math.min(.15,(now-last)/1000);last=now
  if(!ws){
    lag+=elapsed
    while(lag>=dt){tick(s,road);lag-=dt}
  }
  const p=s.players.find(r=>r.id===id)
  if(s.end)endDelay+=elapsed
  const extra=s.end?endDelay:ws?Math.max(0,Math.min(.08,(now-stamp)/1000)):lag
  const spot=draw(s,road,id,s.t+extra,s.d+(s.t>0?extra*(9+s.d*.007):0),elapsed,selected)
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
  const hit=s.drops.at(-1)
  burst($('burst'),hit,hit?s.t+extra-hit.t:0,spot)
  const call=s.t<0?Math.ceil(-s.t):s.t<.55?'Oya!':''
  if(call!==previous.call&&call)beep(call==='Oya!'?750:430,300)
  $('call').textContent=call
  if(p.item&&p.item!==previous.item)say(p.item+' · '+power[p.item]+' DMG',510,1200)
  if(p.stun&&!previous.stun)say('Wahala! Stumbled',150,42)
  if(p.jump&&!previous.jump)beep(220,620)
  if(p.shot&&!previous.shot)beep(480,95)
  if(p.result&&!p.result.amount&&p.result.t!==previous.result?.t)say('Miss! Match his lane',130,65)
  if(s.t>=notice||s.t<0)$('toast').textContent=''
  previous={...p,call}
  $('money').textContent=amount(s.cash)+' / '+s.goal+'k'
  $('cash').max=s.goal;$('cash').value=s.cash
  $('dist').textContent=Math.max(0,Math.ceil(finish-s.d))+' m'
  $('track').value=s.d
  $('throw').textContent=p.cool>0?p.cool.toFixed(1)+'s':p.item||'Spit'
  $('throw').style.opacity=p.cool>0?.64:1
  if(s.end){
    if(hit&&s.t+extra-hit.t<1.17)return
    $('burst').hidden=true
    playing=false;cancelAnimationFrame(raf)
    if(ws){ws.onclose=null;ws.close();ws=null}
    best=Math.max(best,p.score);localStorage.bolaBest=best;$('best').textContent=amount(best)
    beep(s.end==='won'?350:240,s.end==='won'?1080:55,.45)
    modal(s.end==='won'?'Cash recovered!':'He got away!',
      '<p><b>'+amount(s.cash)+'</b> recovered of '+amount(s.goal)+'</p><p>He grabbed back '+amount(s.snatched)+'</p><p>'+Math.floor(s.d)+' m · '+p.hits+' hits · '+p.bumps+' stumbles</p>'+
      s.players.map(r=>'<p>Runner '+r.id+(r===p?' (you)':'')+' · '+amount(r.score)+'</p>').join(''),
      [[$('label').textContent==='Team'?'Multiplayer':'Run again',$('label').textContent==='Team'?()=>multiplayer():solo,'primary'],['Main menu',home]])
  }
}
