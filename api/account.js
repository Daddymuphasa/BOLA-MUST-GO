import {randomUUID,randomInt} from 'node:crypto'
import {session,challenge,login,logout,isTrustedOrigin,check,hash,audit} from '../auth.js'
import {sql} from '../store.js'
import {replay,inspect} from '../replay.js'
import {cityRange,citySeed,validCity} from '../cities.js'

async function read(req){
  check(req.method==='POST',405)
  check(isTrustedOrigin(req.headers.origin)&&req.headers['content-type']==='application/json',403)
  const chunks=[]
  let size=0
  for await(const b of req){
    size+=b.length
    check(size<=400000,413)
    chunks.push(b)
  }
  let body
  try{body=JSON.parse(Buffer.concat(chunks).toString())}catch{}
  check(typeof body?.op==='string'&&(body.op==='finish'||size<=10000))
  return body
}

export function slidingEstimate(previous,current,now,span=60000){
  return previous*(1-(now%span)/span)+current
}
async function hit(id,max,span=60000){
  const now=Date.now(),slot=Math.floor(now/span)
  const current=hash(id+':'+slot),prior=hash(id+':'+(slot-1))
  const [prev]=await sql('SELECT uses FROM limits WHERE bucket=?',prior)
  const [row]=await sql('INSERT INTO limits(bucket,uses,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET uses=limits.uses+1 RETURNING uses',current,now+span*2)
  check(slidingEstimate(prev?.uses||0,row.uses,now,span)<=max,429)
}
async function limit(req,type,ipMax,accountMax,account){
  const ip=(process.env.VERCEL?req.headers['x-vercel-forwarded-for']:null)||req.socket.remoteAddress
  await hit(ip+':'+type,ipMax)
  if(account)await hit(account+':'+type,accountMax??ipMax)
  if(randomInt(100)===0){
    const now=Date.now()
    for(const table of ['limits','sessions','challenges'])await sql('DELETE FROM '+table+' WHERE expires<?',now)
    await sql('DELETE FROM runs WHERE finished IS NULL AND started<?',now-7200000)
  }
}
async function handle(req,res){
  const body=await read(req),op=body.op
  if(op==='ranking'){
    check(['general','squads'].includes(body.mode))
    const page=body.page??0
    check(Number.isSafeInteger(page)&&page>=0&&page<1000000)
    const start=page*50
    await limit(req,'ranking',240)
    const viewer=await session(req)
    if(body.mode==='squads'){
      const [participation]=await sql("SELECT count(DISTINCT player) AS total FROM runs WHERE mode='team' AND finished IS NOT NULL")
      const top=await sql(`WITH matches AS (
        SELECT e.match_id,string_agg(r.player,',' ORDER BY r.player) AS roster,
          count(*) AS members,sum(r.cash) AS cash,sum(r.hits) AS hits,max(r.finished) AS finished,
          max(CASE WHEN r.player=? THEN 1 ELSE 0 END) AS mine
        FROM team_entries e JOIN runs r ON r.id=e.run_id
        WHERE r.mode='team' AND r.finished IS NOT NULL
        GROUP BY e.match_id,e.expected
        HAVING count(*)=e.expected AND count(DISTINCT r.player)=e.expected
      ), attempts AS (
        SELECT *,row_number() OVER (PARTITION BY roster ORDER BY cash DESC,finished,match_id) AS attempt FROM matches
      ), ranked AS (
        SELECT *,rank() OVER (ORDER BY cash DESC) AS position,
          count(*) OVER () AS total,row_number() OVER (ORDER BY cash DESC,finished,match_id) AS place FROM attempts WHERE attempt=1
      ) SELECT * FROM ranked WHERE place BETWEEN ? AND ? OR place=(SELECT min(place) FROM ranked WHERE mine=1)
        ORDER BY place`,viewer?.id||'',start+1,start+50)
      return standings(top,start,r=>({name:'Team '+hash('team:'+r.roster).slice(0,8).toUpperCase(),
        members:Number(r.members),mine:Number(r.mine)===1}),Number(participation.total))
    }
    const top=await sql(`WITH personal AS (
      SELECT player,cash,hits,distance,finished,
        row_number() OVER (PARTITION BY player ORDER BY cash DESC,finished,id) AS attempt
      FROM runs WHERE finished IS NOT NULL
    ), ranked AS (
      SELECT *,rank() OVER (ORDER BY cash DESC) AS position,
        count(*) OVER () AS total,row_number() OVER (ORDER BY cash DESC,finished,player) AS place
      FROM personal WHERE attempt=1
    ) SELECT ranked.*,p.username FROM ranked JOIN players p ON p.id=ranked.player
      WHERE place BETWEEN ? AND ? OR player=? ORDER BY place`,start+1,start+50,viewer?.id||'')
    return standings(top,start,r=>({name:r.username||'Runner '+hash('runner:'+r.player).slice(0,8).toUpperCase(),
      mine:r.player===viewer?.id,distance:Number(r.distance)}))
  }
  if(op==='me')return {user:await session(req),google:process.env.GOOGLE_CLIENT_ID||null}
  if(op==='logout'){await logout(req,res);return {ok:true}}
  if(op==='challenge'||op==='login'){
    await limit(req,op,40)
    return op==='challenge'?challenge(req,res,body):login(req,res,body)
  }
  const user=await session(req)
  check(user,401)
  if(op==='username'){
    await limit(req,'username',60,10,user.id)
    const name=body.username
    check(typeof name==='string'&&/^[A-Za-z][A-Za-z0-9_]{2,15}$/.test(name),400)
    try{
      await sql('UPDATE players SET username=? WHERE id=?',name,user.id)
    }catch(e){
      if(e.code==='23505'||e.errcode===2067)check(false,409)
      throw e
    }
    return {username:name}
  }
  if(['walletChallenge','register','removeWallet','wallets'].includes(op)){
    await limit(req,'wallet',60,30,user.id)
    if(op==='walletChallenge')return challenge(req,res,body,user)
    if(op==='register')return login(req,res,body,user)
    if(op==='removeWallet'){
      check(['bsc','solana'].includes(body.network))
      await sql('DELETE FROM reward_wallets WHERE player=? AND network=?',user.id,body.network)
      audit('wallet.removed',user.id)
    }
    return {wallets:await sql('SELECT network,address,verified FROM reward_wallets WHERE player=? ORDER BY network',user.id)}
  }
  if(op==='history'||op==='admin')await limit(req,'reads',180,90,user.id)
  const now=Date.now()
  if(op==='start'){
    const city=body.city===undefined?0:body.city
    check(validCity(city),400)
    await limit(req,'start',60,20,user.id)
    await sql("DELETE FROM runs WHERE player=? AND mode='solo' AND finished IS NULL",user.id)
    const id=randomUUID(),seed=citySeed(city,randomInt(cityRange))
    await sql("INSERT INTO runs(id,player,mode,seed,started) VALUES(?,?,'solo',?,?)",id,user.id,seed,now)
    return {id,seed}
  }
  if(op==='finish'){
    await limit(req,'finish',60,20,user.id)
    check(typeof body.id==='string'&&body.id.length===36)
    const [run]=await sql("SELECT seed,started FROM runs WHERE id=? AND player=? AND finished IS NULL AND mode='solo'",body.id,user.id)
    check(run&&now-run.started<7200000,409)
    const result=replay(run.seed,body.frames,body.inputs,now-run.started)
    check(result,422)
    const flagged=inspect(body.frames,body.inputs,result).join(',')||null
    const [saved]=await sql('UPDATE runs SET cash=?,distance=?,hits=?,bumps=?,seconds=?,finished=?,flagged=? WHERE id=? AND player=? AND finished IS NULL RETURNING cash,flagged',...result,now,flagged,body.id,user.id)
    check(saved,409)
    return saved
  }
  const fields='mode,cash,distance,hits,bumps,seconds,finished,flagged'
  if(op==='history')return {runs:await sql('SELECT '+fields+' FROM runs WHERE player=? AND finished IS NOT NULL ORDER BY finished DESC LIMIT 25',user.id)}
  if(op==='admin')audit(user.admin?'admin.read':'admin.denied',user.id)
  check(op==='admin'&&user.admin,403)
  if(body.view==='airdrop'){
    const rows=await sql(`SELECT w.player,w.network,w.address,w.verified,
      max(CASE WHEN r.mode='solo' THEN r.cash END) AS solo_best,
      max(CASE WHEN r.mode='team' THEN r.cash END) AS multiplayer_best,
      max(CASE WHEN r.flagged IS NOT NULL AND r.flagged<>'' THEN 1 ELSE 0 END) AS flagged
      FROM reward_wallets w LEFT JOIN runs r ON r.player=w.player AND r.finished IS NOT NULL
      GROUP BY w.player,w.network,w.address,w.verified ORDER BY w.player,w.network LIMIT 10001`)
    check(rows.length<=10000,413)
    return {generated:new Date().toISOString(),unit:'game naira',rows}
  }
  check(Number.isInteger(body.page)&&body.page>=0&&body.page<1000000)
  const [stats]=await sql('SELECT (SELECT count(*) FROM players) AS players,count(*) AS games,coalesce(max(cash),0) AS best,coalesce(sum(cash),0) AS total_cash FROM runs WHERE finished IS NOT NULL')
  if(body.view==='players'){
    const search=body.search??''
    check(typeof search==='string'&&search.length<=254)
    const pattern='%'+search.trim().toLowerCase().replace(/[!%_]/g,'!$&')+'%'
    const rows=await sql("SELECT * FROM player_summary WHERE lower(label) LIKE ? ESCAPE '!' OR id=? ORDER BY best DESC,id LIMIT 26 OFFSET ?",pattern,search.trim(),body.page*25)
    return {stats,rows}
  }
  const player=body.player||''
  check(typeof player==='string'&&player.length<=36)
  const rows=await sql('SELECT p.label,p.provider,'+fields+' FROM runs r JOIN players p ON p.id=r.player WHERE finished IS NOT NULL'+(player?' AND p.id=?':'')+' ORDER BY finished DESC,r.id LIMIT 26 OFFSET ?',...player?[player]:[],body.page*25)
  const [summary]=player?await sql('SELECT * FROM player_summary WHERE id=?',player):[]
  return {stats,rows,summary}
}
function standings(top,start,describe,players){
  const rows=[]
  let mine=null
  for(const r of top){
    const entry={...describe(r),rank:Number(r.position),cash:Number(r.cash),hits:Number(r.hits)}
    if(entry.mine&&!mine)mine=entry
    if(Number(r.place)>start&&Number(r.place)<=start+50)rows.push(entry)
  }
  return {rows,mine,players,total:Number(top[0]?.total||0)}
}
export default async function account(req,res){
  res.setHeader('Cache-Control','private, no-store')
  res.setHeader('Content-Type','application/json')
  res.setHeader('X-Content-Type-Options','nosniff')
  try{res.end(JSON.stringify(await handle(req,res)))}
  catch(e){
    res.statusCode=[400,401,403,405,409,413,422,429].includes(e.status)?e.status:503
    if(res.statusCode===503){
      const reason=/tenant|user not found/i.test(e.message)?'pooler routing':
        /authenticat|password/i.test(e.message)?'database authentication':
        /timeout/i.test(e.message)?'timeout':'dependency'
      console.error('Account service unavailable',e.code||e.name,reason)
    }
    const reason=['cookie','expired','google_unavailable','google_verification'].includes(e.reason)?e.reason:undefined
    if(reason&&process.env.NODE_ENV!=='test')console.warn('Google sign-in failed',reason)
    res.end(JSON.stringify({error:res.statusCode,reason}))
  }
}
