import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {randomInt} from 'node:crypto'
import {create,track,tick,act} from './sim.js'
import {taunts} from './taunts.js'

const files=new Map(['index.html','game.js','style.css','sim.js','scene.js','poster.png','turnaround.png','actors.js','reaction.wav','effects.js','radio.js','lagos.mp3'].map(f=>['/'+f,f]))
files.set('/','index.html')
files.set('/intro.mp3','intro.mp3')
files.set('/taunts.js','taunts.js')
files.set('/gestures.js','gestures.js')
for(const {file,replyFile} of taunts){
  for(const name of [file,replyFile])if(name)files.set('/'+name,name)
}
for(const name of ['three.module.min.js','three.core.min.js'])files.set('/'+name,'node_modules/three/build/'+name)
for(const [font,w] of [['bangers',400],['barlow',700],['barlow-condensed',800]])
  files.set('/'+font+'.woff2','node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+w+'-normal.woff2')
const app=createServer(async(req,res)=>{
  const file=files.get(req.url.split('?')[0])
  if(!file){res.writeHead(404).end();return}
  try{
    const data=await readFile(new URL(file,import.meta.url))
    const ext=file.split('.').pop()
    res.writeHead(200,{'Content-Type':{js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',woff2:'font/woff2',wav:'audio/wav',mp3:'audio/mpeg'}[ext],
      'Cache-Control':/png|woff2|min.js/.test(file)?'public,max-age=86400':'no-cache'})
    res.end(data)
  }catch{res.writeHead(500).end()}
})
const rooms=new Map()
const wss=new WebSocketServer({server:app,maxPayload:512})
function send(c,data){if(c.readyState===1&&c.bufferedAmount<65536)c.send(JSON.stringify(data))}
function lobby(r){
  r.members.forEach((c,i)=>send(c,{kind:'lobby',id:c.id,code:r.code,host:i===0,ready:r.members.filter((m,j)=>!j||m.ready).map(m=>m.id),ids:r.members.map(m=>m.id)}))
}
wss.on('connection',c=>{
  let room
  c.alive=true
  c.on('pong',()=>c.alive=true)
  c.on('message',buf=>{
    let m
    try{m=JSON.parse(buf)}catch{return}
    if(!m)return
    if(!room){
      if(m.kind==='create'){
        let code
        do{code=randomInt(10000,100000).toString()}while(rooms.has(code))
        room={code,members:[]};rooms.set(code,room)
      }else if(m.kind==='join'){
        const r=rooms.get(m.code)
        if(!r||r.s||r.members.length>=4)return send(c,{kind:'error',text:'Room unavailable, full or already running.'})
        room=r
      }else return
      c.id=[1,2,3,4].find(id=>!room.members.some(x=>x.id===id))
      room.members.push(c);lobby(room)
    }else if(m.kind==='ready'&&!room.s&&room.members[0]!==c){
      c.ready=m.ready===true
      lobby(room)
    }else if(m.kind==='start'&&room.members[0]===c&&!room.s&&room.members.length>=2&&room.members.slice(1).every(m=>m.ready)){
      room.s=create(room.members.map(x=>x.id));room.road=track(room.s.seed)
    }else if(m.kind==='act'&&room.s){
      act(room.s,room.s.players.find(p=>p.id===c.id),m.key)
    }
  })
  c.on('close',()=>{
    if(!room)return
    room.members=room.members.filter(x=>x!==c)
    if(!room.members.length)rooms.delete(room.code)
    else if(!room.s)lobby(room)
    else{
      let s=room.s
      s.players=s.players.filter(p=>p.id!==c.id)
    }
  })
})
setInterval(()=>{for(const c of wss.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping()}}},25000)
let last=performance.now(),frame=0
setInterval(()=>{
  const now=performance.now()
  last=Math.max(last,now-200)
  while(now-last>=1000/60){
    last+=1000/60;frame++
    for(const r of rooms.values())if(r.s&&!r.s.end){
      tick(r.s,r.road)
      if(frame%3===0||r.s.end)for(const c of r.members)send(c,{kind:'state',s:r.s})
    }
  }
},8)
app.listen(process.env.PORT||4173,()=>console.log('Bola Must Go on port '+app.address().port))
