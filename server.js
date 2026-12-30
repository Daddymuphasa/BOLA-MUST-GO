import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {WebSocketServer} from 'ws'
import {randomInt,randomUUID} from 'node:crypto'
import account from './api/account.js'
import {isTrustedOrigin,sessionHash,hash} from './auth.js'
import {sql,transact,guardRuntimeRole} from './store.js'
import {result,actions} from './replay.js'
import {create,track,tick,act} from './sim.js'
import {cityRange,citySeed,validCity} from './cities.js'
import {files} from './assets.js'
import config from './vercel.json' with {type:'json'}
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
export const roomCodePattern=/^[A-HJ-NP-Z2-9]{10}$/
function roomCode(){
  let code=''
  for(let i=0;i<10;i++)code+=alphabet[randomInt(alphabet.length)]
  return code
}
function clientIp(req){
  return (process.env.VERCEL?req.headers['x-vercel-forwarded-for']:null)||req.socket.remoteAddress
}
const app=createServer(async(req,res)=>{
  for(const {key,value} of config.headers[0].headers)res.setHeader(key,value)
  if(req.url==='/api/account')return account(req,res)
  const path=req.url.split('?')[0]
  const file=files.get(path)||(/^\/broadcast\/[\w-]{11}\.mp3$/.test(path)?path.slice(1):null)
  if(!file){res.writeHead(404).end();return}
  try{
    const data=await readFile(new URL(file,import.meta.url))
    const ext=file.split('.').pop()
    res.writeHead(200,{'Content-Type':{json:'application/json',js:'text/javascript',html:'text/html',css:'text/css',webp:'image/webp',png:'image/png',woff2:'font/woff2',wav:'audio/wav',mp3:'audio/mpeg'}[ext],
      'Cache-Control':/webp|png|woff2|min.js/.test(file)?'public,max-age=86400':'no-cache'})
    res.end(data)
  }catch{res.writeHead(500).end()}
})
const rooms=new Map()
const arrivals=new Map()
const failedJoins=new Map()
const wss=new WebSocketServer({server:app,path:'/api/ws',maxPayload:512,perMessageDeflate:false,
  verifyClient({req}){
    if(!isTrustedOrigin(req.headers.origin)||wss.clients.size>=400)return false
    const key=hash(String(clientIp(req))),now=Date.now()
    let quota=arrivals.get(key)
    if(!quota||quota.until<=now){
      if(arrivals.size>=5000)return false
      arrivals.set(key,quota={count:0,until:now+60000})
    }
    const fails=failedJoins.get(key)
    if(fails&&fails.until>now&&fails.count>=8)return false
    return ++quota.count<=40
  }
})
setInterval(()=>{
  const now=Date.now()
  for(const [key,q] of arrivals)if(q.until<=now)arrivals.delete(key)
  for(const [key,q] of failedJoins)if(q.until<=now)failedJoins.delete(key)
},60000).unref()
function noteFailedJoin(req){
  const key=hash(String(clientIp(req))),now=Date.now()
  let fails=failedJoins.get(key)
  if(!fails||fails.until<=now)failedJoins.set(key,fails={count:0,until:now+600000})
  fails.count++
}
function send(c,data){if(c.readyState===1&&c.bufferedAmount<65536)c.send(JSON.stringify(data))}
const rounded=n=>Math.round(n*1000)/1000
// Never report a cooldown as ready one tick before act() will accept it.
const timer=n=>Math.ceil(n*1000)/1000
export function snapshot(s){
  // Keep the full precision for collisions and verified saves. Never send
  // scheduling/RNG state or long floating point tails to the renderer.
  const {next,turn,nextRice,throws,nextTalk,talkSeed,talkPool,serial,...state}=s
  state.d=rounded(s.d)
  state.t=rounded(s.t)
  state.speed=rounded(s.speed)
  state.players=s.players.map(p=>({
    id:p.id,ack:p.ack||0,d:rounded(p.d),speed:rounded(p.speed),stride:rounded(p.stride),
    x:rounded(p.x),lane:p.lane,jump:timer(p.jump),item:p.item,cool:timer(p.cool),
    stun:timer(p.stun),boost:timer(p.boost),slow:timer(p.slow),recover:timer(p.recover),
    score:p.score,hits:p.hits,bumps:p.bumps,fallen:p.fallen,fallTime:p.fallTime,
    shot:p.shot||undefined,crash:p.crash,result:p.result&&{t:p.result.t,amount:p.result.amount},
    talkHits:p.talkHits,replyUntil:p.replyUntil,doubleUntil:p.doubleUntil
  }))
  return JSON.stringify({kind:'state',s:state})
}
function broadcast(r){
  const packet=snapshot(r.s)
  for(const c of r.members){
    if(c.readyState!==1)continue
    // Drop stale intermediate frames for a slow peer. A final frame is
    // required even when there will never be another snapshot.
    if(c.bufferedAmount<8192||r.s.end)c.send(packet)
  }
}
function lobby(r){
  r.members.forEach((c,i)=>send(c,{kind:'lobby',id:c.id,code:r.code,city:r.city,host:i===0,ready:r.members.filter((m,j)=>!j||m.ready).map(m=>m.id),ids:r.members.map(m=>m.id)}))
}
wss.on('connection',(c,req)=>{
  c.on('error',()=>c.terminate())
  c.opened=Date.now()
  c.sessionKey=sessionHash(req)
  c.runId=randomUUID()
  let windowStart=Date.now(),messages=0
  let room
  c.alive=true
  c.on('pong',()=>c.alive=true)
  c.on('message',(buf,binary)=>{
    if(binary)return c.close(1003)
    if(Date.now()-windowStart>1000){windowStart=Date.now();messages=0}
    if(++messages>50)return c.close(1008)
    let m
    try{m=JSON.parse(buf)}catch{return}
    if(!m||typeof m.kind!=='string')return
    if(!room){
      if(m.kind==='create'){
        let code
        do{code=roomCode()}while(rooms.has(code))
        const city=m.city===undefined?0:m.city
        if(!validCity(city))return c.close(1008)
        room={code,city,members:[]};rooms.set(code,room)
      }else if(m.kind==='join'){
        const code=typeof m.code==='string'?m.code.trim().toUpperCase():''
        const r=roomCodePattern.test(code)&&rooms.get(code)
        if(!r||r.s||r.members.length>=4){
          noteFailedJoin(req)
          send(c,{kind:'error',text:'Room unavailable, full or already running.'})
          return c.close(1008)
        }
        room=r
      }else return
      c.id=[1,2,3,4].find(id=>!room.members.some(x=>x.id===id))
      room.members.push(c);lobby(room)
    }else if(m.kind==='ready'&&!room.s&&room.members[0]!==c){
      c.ready=m.ready===true
      lobby(room)
    }else if(m.kind==='start'&&room.members[0]===c&&!room.s&&room.members.length>=2&&room.members.slice(1).every(m=>m.ready)){
      room.s=create(room.members.map(x=>x.id),citySeed(room.city,randomInt(cityRange)))
      room.road=track(room.s.seed);room.started=Date.now()
      room.matchId=randomUUID()
      room.expected=room.members.length
      for(const member of room.members)member.started=true
    }else if(m.kind==='act'&&room.s&&actions.includes(m.key)){
      const p=room.s.players.find(p=>p.id===c.id)
      act(room.s,p,m.key)
      if(p&&Number.isSafeInteger(m.seq)&&m.seq>0)p.ack=m.seq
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
setInterval(()=>{for(const c of wss.clients){if(!c.alive||(!c.started&&Date.now()-c.opened>180000))c.terminate();else if(c.readyState===1){c.alive=false;c.ping()}}},25000).unref()
async function saveRoom(c,r,p){
  c.saving=true
  const stats=result(r.s,p)
  try{
    const now=Date.now()
    const key=c.sessionKey
    if(!key){
      send(c,{kind:'unsaved',reason:'session'})
      return
    }
    const [live]=await sql('SELECT player FROM sessions WHERE token=? AND expires>?',key,now)
    if(!live){
      send(c,{kind:'unsaved',reason:'session'})
      return
    }
    const saved=await transact(async q=>{
      const [row]=await q("INSERT INTO runs(id,player,mode,seed,started,finished,cash,distance,hits,bumps,seconds) VALUES(?,?,'team',?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING id",c.runId,live.player,r.s.seed,r.started,now,...stats)
      if(!row)return null
      await q('INSERT INTO team_entries(run_id,match_id,expected) VALUES(?,?,?) ON CONFLICT(run_id) DO NOTHING',c.runId,r.matchId,r.expected)
      return row
    })
    send(c,{kind:saved?'saved':'unsaved',reason:saved?undefined:'session'})
  }catch{send(c,{kind:'unsaved'})}
}
let last=performance.now(),frame=0
const updates=new Set()
setInterval(()=>{
  const now=performance.now()
  last=Math.max(last,now-200)
  updates.clear()
  while(now-last>=1000/60){
    last+=1000/60;frame++
    for(const r of rooms.values())if(r.s&&!r.s.end){
      tick(r.s,r.road)
      for(const c of r.members){
        const p=r.s.players.find(p=>p.id===c.id)
        if(!c.saving&&p&&(p.fallen||r.s.end))saveRoom(c,r,p)
      }
      if(frame%3===0||r.s.end)updates.add(r)
    }
  }
  for(const r of updates)broadcast(r)
},8).unref()
export default app
if(!process.env.VERCEL&&process.env.NODE_ENV!=='test'){
  guardRuntimeRole().then(()=>app.listen(process.env.PORT||4173,()=>console.log('Bola Must Go on port '+app.address().port))).catch(e=>{
    console.error(e.message)
    process.exit(1)
  })
}
