import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {generatePrivateKey,privateKeyToAccount} from 'viem/accounts'
import {ed25519} from '@noble/curves/ed25519.js'
import {base58} from '@scure/base'
import {generateKeyPair,SignJWT} from 'jose'
import {create,track,tick,act} from './sim.js'

process.env.NODE_ENV='test'
delete process.env.DATABASE_URL
process.env.APP_ORIGIN='https://test.example'
process.env.GOOGLE_CLIENT_ID='test-client'
process.env.ADMIN_GOOGLE_EMAIL='test-admin@gmail.com'
const {default:account}=await import('./api/account.js')
const {sql,transact}=await import('./store.js')
const {googleIdentity,useGoogleKeys,isAdmin}=await import('./auth.js')
const {inspect,replay}=await import('./replay.js')
const {slidingEstimate}=await import('./api/account.js')
const {readFile}=await import('node:fs/promises')
const app=createServer(account)
await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
after(()=>app.close())
function browser(){
  const cookies=new Map()
  return async(op,data={},expected=200,origin=process.env.APP_ORIGIN)=>{
    const res=await fetch('http://127.0.0.1:'+app.address().port+'/api/account',{
      method:'POST',headers:{origin,'content-type':'application/json',cookie:[...cookies].map(x=>x.join('=')).join('; ')},
      body:JSON.stringify({op,...data})
    })
    assert.equal(res.status,expected,op)
    for(const c of res.headers.getSetCookie()){
      assert.match(c,/HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/)
      cookies.set(...c.split(';')[0].split('='))
    }
    return res.json()
  }
}
test('one-use wallet challenges, origin, private scores, server replay, admin denial and logout',async()=>{
  const a=browser(),b=browser()
  await a('admin',{},401)
  await a('me',{},403,'https://different.example')
  const eth=privateKeyToAccount(generatePrivateKey())
  const data={provider:'ethereum',address:eth.address,chain:1}
  const {payload}=await a('challenge',data)
  // A Google attempt must neither replace nor consume a pending wallet challenge.
  const google=await a('challenge',{provider:'google'})
  assert.equal(google.expiresIn,300)
  await a('login',{provider:'google',proof:'invalid'},401)
  assert.deepEqual(await sql('SELECT provider FROM challenges WHERE payload=?',google.payload),[])
  const proof=await eth.signMessage({message:payload})
  await b('login',{provider:'ethereum',proof},401)
  await a('login',{provider:'ethereum',proof})
  await a('login',{provider:'ethereum',proof},401)
  await a('admin',{page:0},403)
  assert.equal((await a('me')).user.label,eth.address)
  const key=ed25519.utils.randomSecretKey()
  const sol={provider:'solana',address:base58.encode(ed25519.getPublicKey(key))}
  await b('challenge',sol)
  await b('login',{provider:'solana',proof},401)
  const msg=await b('challenge',sol)
  await b('login',{provider:'solana',proof:Buffer.from(ed25519.sign(Buffer.from(msg.payload),key)).toString('base64')})
  await a('start',{city:5},400)
  await a('start',{city:'1'},400)
  const run=await a('start',{city:3})
  assert.equal(Math.floor(run.seed/100000000),3)
  const s=create([1],run.seed),road=track(run.seed)
  s.t=0
  act(s,s.players[0],'throw')
  let frames=0
  while(!s.end&&frames<100000){tick(s,road);frames++}
  assert.ok(s.end)
  const dataRun={id:run.id,inputs:[[0,'throw']],frames,cash:999999999}
  await b('finish',dataRun,409)
  await a('finish',dataRun,422)
  await sql('UPDATE runs SET started=? WHERE id=?',Date.now()-frames*17,run.id)
  await a('finish',{...dataRun,inputs:[[0,'inventCash']]},422)
  const saved=await a('finish',dataRun)
  assert.equal(saved.cash,s.players[0].score*1000)
  await a('finish',dataRun,409)
  assert.equal((await b('history')).runs.length,0)
  assert.equal((await a('history')).runs.length,1)
  const myId=(await a('me')).user.id
  const anon=browser()
  await anon('walletChallenge',data,401)
  await a('admin',{view:'airdrop'},403)
  const signLink=async client=>{
    const m=await client('walletChallenge',data)
    assert.match(m.payload,/possible future airdrops/)
    return {proof:await eth.signMessage({message:m.payload})}
  }
  const link=await signLink(a)
  await b('register',link,401)
  await a('login',{provider:'ethereum',...link},401)
  await a('register',link)
  await a('register',link,401)
  await b('register',await signLink(b),409)
  assert.equal((await a('wallets')).wallets[0].address,eth.address)
  assert.equal((await b('wallets')).wallets.length,0)
  const solChallenge=await a('walletChallenge',sol)
  await a('register',{proof:Buffer.from(ed25519.sign(Buffer.from(solChallenge.payload),key)).toString('base64')})
  const rank=async (client,mode)=>(await client('ranking',{mode})).rows
  const publicRows=await rank(anon,'general')
  assert.equal(publicRows.length,1)
  assert.equal(publicRows[0].mine,false)
  assert.equal(publicRows[0].cash,saved.cash)
  assert.equal((await rank(a,'general'))[0].mine,true)
  for(const field of [myId,eth.address,sol.address])assert.ok(!JSON.stringify(publicRows).includes(field))
  await a('ranking',{mode:'team'},400)
  await a('ranking',{mode:'general',page:-1},400)
  await a('ranking',{mode:'other'},400)
  await sql("UPDATE players SET provider='google',label=? WHERE id=?",process.env.ADMIN_GOOGLE_EMAIL,(await a('me')).user.id)
  assert.equal((await a('admin',{page:0,view:'players'})).rows.length,2)
  const search=await a('admin',{page:0,view:'players',search:'TEST-ADMIN'})
  assert.equal(search.rows.length,1)
  assert.equal(search.rows[0].total_cash,saved.cash)
  assert.equal(search.rows[0].games,1)
  assert.equal(search.rows[0].total_hits,1)
  assert.equal((await a('admin',{page:0,view:'players',search:'%'})).rows.length,0)
  await a('start')
  const detail=await a('admin',{page:0,view:'runs',player:search.rows[0].id})
  assert.equal(detail.summary.games,1)
  assert.equal(detail.summary.best,saved.cash)
  assert.equal(detail.rows.length,1)
  await assert.rejects(sql('UPDATE runs SET cash=-1 WHERE id=?',run.id))
  await assert.rejects(sql('UPDATE runs SET distance=NULL WHERE id=?',run.id))
  assert.equal((await a('admin',{page:0,view:'runs'})).rows[0].cash,saved.cash)
  await sql("INSERT INTO runs(id,player,mode,seed,started,finished,cash,distance,hits,bumps,seconds) VALUES ('r1',?,'team',1,1,10001,55000,123,3,2,10),('r2',?,'team',2,1,10002,15000,110,1,2,10)",myId,myId)
  const multi=await rank(a,'general')
  assert.equal(multi.length,1)
  assert.equal(multi[0].cash,Math.max(55000,saved.cash))
  const otherId=(await b('me')).user.id
  await sql("INSERT INTO team_entries VALUES ('r1','first',2),('r2','second',2)")
  assert.deepEqual(await rank(a,'squads'),[])
  for(const [id,player,score,match] of [['g1',otherId,10000,'first'],['g2',otherId,60000,'second'],
      ['d1',myId,999999,'duplicate'],['d2',myId,999999,'duplicate']]){
    await sql("INSERT INTO runs(id,player,mode,seed,started,finished,cash,distance,hits,bumps,seconds) VALUES (?,?,'team',2,1,10003,?,110,1,2,10)",id,player,score)
    await sql('INSERT INTO team_entries VALUES (?,?,2)',id,match)
  }
  const teams=await rank(b,'squads')
  await anon('username',{username:'Lagos'},401)
  await a('username',{username:'a@b.com'},400)
  await a('username',{username:'Danfo_7'})
  await b('username',{username:'danfo_7'},409)
  assert.equal((await a('me')).user.username,'Danfo_7')
  await a('username',{username:'Lekki99'})
  const renamed=(await rank(anon,'general')).find(r=>r.name==='Lekki99')
  assert.ok(renamed)
  assert.ok(!JSON.stringify(renamed).includes(process.env.ADMIN_GOOGLE_EMAIL))
  assert.equal(teams.length,1)
  assert.equal(teams[0].cash,75000)
  assert.equal(teams[0].members,2)
  assert.equal((await b('ranking',{mode:'squads'})).players,2)
  assert.equal((await a('ranking',{mode:'general'})).total,2)
  assert.equal(teams[0].mine,true)
  assert.equal((await rank(anon,'squads'))[0].mine,false)
  assert.ok(!JSON.stringify(teams).includes(myId))
  await sql("DELETE FROM runs WHERE id IN ('d1','d2')")
  const snapshot=await a('admin',{view:'airdrop'})
  assert.equal(snapshot.rows.length,2)
  assert.ok(snapshot.rows.every(w=>w.solo_best===saved.cash&&w.multiplayer_best===55000))
  assert.ok(!JSON.stringify(snapshot).includes(process.env.ADMIN_GOOGLE_EMAIL))
  await a('removeWallet',{network:'bsc'})
  assert.equal((await a('admin',{view:'airdrop'})).rows.length,1)
  await a('logout')
  await a('history',{},401)
})
test('general leaderboard pages all runners and keeps tied ranks across the boundary',async()=>{
  const a=browser()
  await transact(async q=>{
    for(let i=0;i<53;i++){
      const id='page-fixture-'+i
      await q("INSERT INTO players(id,provider,subject,label,joined,last_login) VALUES (?,'google',?,?,1,1)",id,id,id+'@example.com')
      await q("INSERT INTO runs(id,player,mode,seed,started,finished,cash,distance,hits,bumps,seconds) VALUES (?,?,?,1,1,10001,5000000,123,3,2,10)",id,id,i%2?'team':'solo')
    }
  })
  try{
    const first=await a('ranking',{mode:'general'})
    const next=await a('ranking',{mode:'general',page:1})
    assert.equal(first.rows.length,50)
    assert.equal(first.total,50+next.rows.length)
    assert.equal(first.rows.at(-1).rank,next.rows[0].rank)
    assert.equal(new Set([...first.rows,...next.rows].map(r=>r.name)).size,first.total)
    assert.ok(!JSON.stringify(next).includes('page-fixture'))
  }finally{
    await sql("DELETE FROM runs WHERE player LIKE 'page-fixture-%'")
    await sql("DELETE FROM players WHERE id LIKE 'page-fixture-%'")
  }
})
test('Google ID tokens require verified email, correct issuer, audience, freshness and nonce',async()=>{
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  const sign=overrides=>new SignJWT({email:'test-admin@gmail.com',email_verified:true,nonce:'unique',sub:'123',
    iss:'https://accounts.google.com',aud:'test-client',exp:Math.floor(Date.now()/1000)+60,...overrides})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(privateKey)
  const verify=async overrides=>googleIdentity(await sign(overrides),'unique',publicKey)
  assert.equal((await verify({})).label,'test-admin@gmail.com')
  for(const payload of [{aud:'other'},{azp:'other'},{iss:'other'},{email_verified:false},{nonce:'wrong'},{exp:1}])
    await assert.rejects(verify(payload))
})
test('Google sign-in client and server require provider google',async()=>{
  const client=await readFile(new URL('./account.js',import.meta.url),'utf8')
  assert.match(client,/api\('challenge',\{provider:'google'\}\)/)
  assert.match(client,/api\('login',\{provider:'google',proof:response.credential\}\)/)
  const a=browser()
  const google=await a('challenge',{provider:'google'})
  await a('login',{proof:'token'},400)
  await a('login',{provider:'ethereum',proof:'token'},401)
  await a('challenge',{provider:'google'})
  await a('login',{provider:'google',proof:'invalid'},401)
  const {privateKey,publicKey}=await generateKeyPair('RS256')
  useGoogleKeys(publicKey)
  const next=await a('challenge',{provider:'google'})
  const anotherTab=await a('challenge',{provider:'google'})
  assert.equal(anotherTab.payload,next.payload)
  assert.ok(anotherTab.expiresIn>0&&anotherTab.expiresIn<=next.expiresIn)
  const credential=await new SignJWT({email:'runner@gmail.com',email_verified:true,nonce:next.payload,sub:'google-sub-1',
    iss:'https://accounts.google.com',aud:'test-client',exp:Math.floor(Date.now()/1000)+60})
    .setProtectedHeader({alg:'RS256'}).setIssuedAt().sign(privateKey)
  const otherBrowser=browser()
  assert.equal((await otherBrowser('login',{provider:'google',proof:credential},401)).reason,'cookie')
  await a('login',{provider:'google',proof:credential})
  assert.equal((await a('me')).user.provider,'google')
  assert.equal((await a('me')).user.label,'runner@gmail.com')
  assert.equal((await a('me')).user.admin,false)
  await a('logout')
  await a('login',{provider:'google',proof:credential},401)
  const renewed=await a('challenge',{provider:'google'})
  assert.notEqual(renewed.payload,next.payload)
  assert.equal((await a('login',{provider:'google',proof:credential},401)).reason,'google_verification')
  await a('challenge',{provider:'google'})
  await sql("DELETE FROM challenges WHERE provider='google'")
  assert.equal((await a('login',{provider:'google',proof:credential},401)).reason,'expired')
  assert.equal(google.expiresIn,300)
})
test('admin access prefers Google sub and falls back to email',()=>{
  const prevSub=process.env.ADMIN_GOOGLE_SUB,prevEmail=process.env.ADMIN_GOOGLE_EMAIL
  try{
    process.env.ADMIN_GOOGLE_SUB='pinned-sub'
    process.env.ADMIN_GOOGLE_EMAIL='test-admin@gmail.com'
    assert.equal(isAdmin({provider:'google',label:'other@gmail.com',subject:'pinned-sub'}),true)
    assert.equal(isAdmin({provider:'google',label:'test-admin@gmail.com',subject:'other-sub'}),false)
    delete process.env.ADMIN_GOOGLE_SUB
    assert.equal(isAdmin({provider:'google',label:'test-admin@gmail.com',subject:'other-sub'}),true)
    assert.equal(isAdmin({provider:'google',label:'other@gmail.com',subject:'pinned-sub'}),false)
  }finally{
    if(prevSub===undefined)delete process.env.ADMIN_GOOGLE_SUB
    else process.env.ADMIN_GOOGLE_SUB=prevSub
    process.env.ADMIN_GOOGLE_EMAIL=prevEmail
  }
})
test('logout clears pending challenge cookies and a new solo start drops unfinished runs',async()=>{
  const a=browser()
  const eth=privateKeyToAccount(generatePrivateKey())
  await a('challenge',{provider:'google'})
  const data={provider:'ethereum',address:eth.address,chain:1}
  const {payload}=await a('challenge',data)
  await a('login',{provider:'ethereum',proof:await eth.signMessage({message:payload})})
  const first=await a('start')
  const second=await a('start')
  assert.notEqual(first.id,second.id)
  await a('finish',{id:first.id,frames:1,inputs:[]},409)
  const pending=await sql("SELECT id FROM runs WHERE player=? AND finished IS NULL AND mode='solo'",(await a('me')).user.id)
  assert.deepEqual(pending.map(r=>r.id),[second.id])
  await a('challenge',{provider:'google'})
  await a('logout')
  await a('login',{provider:'google',proof:'invalid'},401)
})
test('replay flags robotic timing without rejecting a normal finish path',()=>{
  const human=Array.from({length:30},(_,i)=>[i*7+(i%3),i%2?'left':'right'])
  assert.deepEqual(inspect(400,human,[12000,80,3,1,18]),[])
  const bot=Array.from({length:30},(_,i)=>[i*3,'throw'])
  assert.ok(inspect(400,bot,[900000,80,20,0,20]).includes('regular-timing'))
  assert.equal(replay(1,0,[],1000),undefined)
})
test('sliding windows keep the previous bucket in the estimate',()=>{
  assert.equal(slidingEstimate(10,1,0),11)
  assert.ok(slidingEstimate(10,1,30000)<6.1)
  assert.ok(slidingEstimate(10,1,59999)<1.1)
})
test('failed team-entry writes roll back the matching run',async()=>{
  const player='tx-player'
  await sql('INSERT INTO players(id,provider,subject,label,joined,last_login) VALUES(?,?,?,?,?,?)',player,'ethereum','0xabc','0xabc',1,1)
  await assert.rejects(transact(async q=>{
    await q("INSERT INTO runs(id,player,mode,seed,started,finished,cash,distance,hits,bumps,seconds) VALUES('tx-run',?,'team',1,1,2,1000,10,1,0,1)",player)
    await q('INSERT INTO team_entries(run_id,match_id,expected) VALUES(?,?,?)','tx-run','match',9)
  }))
  assert.deepEqual(await sql('SELECT id FROM runs WHERE id=?', 'tx-run'),[])
  assert.deepEqual(await sql('SELECT run_id FROM team_entries WHERE run_id=?', 'tx-run'),[])
})
test('postgres rls script locks the runtime role and sqlite stays usable',async()=>{
  const sqlText=await readFile(new URL('./schema-postgres.sql',import.meta.url),'utf8')
  for(const table of ['players','sessions','challenges','runs','limits','reward_wallets','team_entries']){
    assert.match(sqlText,new RegExp('ALTER TABLE bola\\.'+table+' ENABLE ROW LEVEL SECURITY'))
    assert.match(sqlText,new RegExp('ALTER TABLE bola\\.'+table+' FORCE ROW LEVEL SECURITY'))
  }
  assert.match(sqlText,/CREATE ROLE bola_app LOGIN NOSUPERUSER/)
  assert.match(sqlText,/REVOKE ALL ON SCHEMA bola FROM PUBLIC/)
  assert.match(sqlText,/anon/)
  assert.match(sqlText,/authenticated/)
  assert.equal((await sql('SELECT count(*) AS n FROM players'))[0].n>=0,true)
})
