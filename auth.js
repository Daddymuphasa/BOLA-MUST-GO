import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {createRemoteJWKSet,jwtVerify} from 'jose'
import {getAddress,verifyMessage} from 'viem'
import {createSiweMessage} from 'viem/siwe'
import {base58} from '@scure/base'
import {ed25519} from '@noble/curves/ed25519.js'
import {sql} from './store.js'

let googleKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export function useGoogleKeys(keys){googleKeys=keys}
export const hash=s=>createHash('sha256').update(s).digest('hex')
const secret=()=>randomBytes(32).toString('hex')
export const origin=process.env.APP_ORIGIN||(!process.env.VERCEL&&process.env.NODE_ENV!=='production'?'http://127.0.0.1:'+(process.env.PORT||4173):'')
const secure=origin.startsWith('https://')
const name=k=>(secure?'__Host-':'')+'bola_'+k
const providers=['google','ethereum','solana']
function cookie(res,k,value,ttl){
  res.appendHeader('Set-Cookie',name(k)+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+ttl+(secure?'; Secure':''))
}
function token(req,k){
  const pair=req.headers.cookie?.split(/;\s*/).find(x=>x.startsWith(name(k)+'='))
  return hash(pair?.split('=')[1]||'')
}
function clearCookie(res,k){cookie(res,k,'',0)}
async function dropChallenge(req,k){
  const digest=k==='registration'?hash('register:'+(sessionHash(req)||'')+token(req,k)):token(req,k)
  await sql('DELETE FROM challenges WHERE token=?',digest)
}
export function sessionHash(req){
  return req.headers.cookie?.includes(name('user')+'=')?token(req,'user'):null
}
export function audit(event,player=null){
  // Keep emails, addresses, tokens, signatures and request bodies out of logs.
  if(process.env.NODE_ENV!=='test')console.info(JSON.stringify({event,player,at:Date.now()}))
}
export function isTrustedOrigin(value){
  return !!origin&&value===origin&&(secure||(!process.env.VERCEL&&process.env.NODE_ENV!=='production'))
}
export function check(value,status=400){
  if(!value)throw Object.assign(Error('Invalid request'),{status})
}
export function isAdmin({provider,label,subject}={}){
  if(provider!=='google')return false
  const sub=process.env.ADMIN_GOOGLE_SUB?.trim()
  if(sub)return typeof subject==='string'&&subject===sub
  const email=process.env.ADMIN_GOOGLE_EMAIL?.trim().toLowerCase()
  return !!email&&typeof label==='string'&&label.endsWith('@gmail.com')&&label===email
}
export async function session(req){
  const key=sessionHash(req)
  if(!key)return null
  const [row]=await sql('SELECT p.id,p.provider,p.label,p.username,p.subject FROM sessions s JOIN players p ON p.id=s.player WHERE s.token=? AND s.expires>?',key,Date.now())
  if(!row)return null
  return {id:row.id,provider:row.provider,label:row.label,username:row.username,admin:isAdmin(row)}
}
export async function logout(req,res){
  const [ended]=await sql('DELETE FROM sessions WHERE token=? RETURNING player',token(req,'user'))
  for(const k of ['google','challenge','registration'])await dropChallenge(req,k)
  if(ended)audit('session.ended',ended.player)
  for(const k of ['user','google','challenge','registration'])clearCookie(res,k)
}
export async function challenge(req,res,{provider,address,chain},owner=null){
  // Tabs share the same HttpOnly cookie. Keep its one-use nonce until login
  // consumes it, without extending either the database or cookie expiry.
  if(!owner&&provider==='google'&&process.env.GOOGLE_CLIENT_ID&&token(req,'google')!==hash('')){
    const [active]=await sql("SELECT payload,expires FROM challenges WHERE token=? AND provider='google' AND expires>?",token(req,'google'),Date.now()+60000)
    if(active)return {payload:active.payload,expiresIn:Math.floor((Number(active.expires)-Date.now())/1000)}
  }
  const nonce=secret(),ticket=secret(),expires=Date.now()+300000
  const domain=new URL(origin).host
  const issuedAt=new Date(),expirationTime=new Date(expires)
  if(owner)check(['ethereum','solana'].includes(provider))
  const statement=owner
    ? 'Register this '+(provider==='ethereum'?'BNB Smart Chain':'Solana')+' address for possible future airdrops on Bola Must Go profile '+owner.id+'. No transaction or token approval.'
    : 'Sign in to Bola Must Go. No transaction or token approval.'
  let payload=nonce,subject=''
  try{
    if(provider==='ethereum'){
      check(Number.isSafeInteger(chain)&&chain>0)
      subject=getAddress(address)
      payload=createSiweMessage({domain,address:subject,chainId:chain,statement,uri:origin,version:'1',nonce,issuedAt,expirationTime})
    }else if(provider==='solana'){
      check(typeof address==='string'&&address.length<=44&&base58.decode(address).length===32)
      subject=address
      payload=domain+' wants you to sign in with your Solana account:\n'+address+'\n\n'+statement+'\n\nURI: '+origin+'\nVersion: 1\nChain ID: mainnet\nNonce: '+nonce+'\nIssued At: '+issuedAt.toISOString()+'\nExpiration Time: '+expirationTime.toISOString()
    }else check(provider==='google'&&process.env.GOOGLE_CLIENT_ID)
  }catch{check(false)}
  const digest=owner?hash('register:'+sessionHash(req)+hash(ticket)):hash(ticket)
  await sql('INSERT INTO challenges(token,provider,subject,payload,expires) VALUES(?,?,?,?,?)',digest,provider,subject,payload,expires)
  cookie(res,owner?'registration':provider==='google'?'google':'challenge',ticket,300)
  return {payload,expiresIn:300}
}
export async function googleIdentity(credential,nonce,keys=googleKeys){
  const {payload:p}=await jwtVerify(credential,keys,{algorithms:['RS256'],issuer:['https://accounts.google.com','accounts.google.com'],audience:process.env.GOOGLE_CLIENT_ID,requiredClaims:['sub','exp','iat','email'],maxTokenAge:'5m'})
  check(p.email_verified===true&&p.nonce===nonce&&typeof p.email==='string'&&typeof p.sub==='string'&&
    (!p.azp||p.azp===process.env.GOOGLE_CLIENT_ID),401)
  return {subject:p.sub,label:p.email.toLowerCase()}
}
export async function login(req,res,{proof,provider:method},owner=null){
  check(typeof proof==='string'&&proof.length<8192)
  if(!owner)check(providers.includes(method))
  const keyName=owner?'registration':method==='google'?'google':'challenge'
  const digest=owner?hash('register:'+sessionHash(req)+token(req,'registration')):token(req,keyName)
  if(keyName==='google'&&digest===hash(''))throw Object.assign(Error('Missing sign-in cookie'),{status:401,reason:'cookie'})
  const [c]=await sql('DELETE FROM challenges WHERE token=? AND expires>? RETURNING *',digest,Date.now())
  cookie(res,keyName,'',0)
  if(keyName==='google'&&!c)throw Object.assign(Error('Expired sign-in'),{status:401,reason:'expired'})
  check(c&&(owner||c.provider===method)&&(c.provider==='google')===(keyName==='google'),401)
  let {provider,subject,payload}=c,label=subject
  try{
    if(provider==='ethereum'){
      check(/^0x[0-9a-f]{130}$/i.test(proof)&&await verifyMessage({address:subject,message:payload,signature:proof}))
    }else if(provider==='solana'){
      check(proof.length<=100&&ed25519.verify(Buffer.from(proof,'base64'),Buffer.from(payload),base58.decode(subject),{zip215:false}))
    }else{
      check(provider==='google'&&process.env.GOOGLE_CLIENT_ID)
      const identity=await googleIdentity(proof,payload,googleKeys)
      subject=identity.subject;label=identity.label
    }
  }catch(e){
    if(keyName==='google'){
      if(e.code==='ERR_JWKS_TIMEOUT'||e.code==='ERR_JOSE_GENERIC'||e.cause?.code)
        throw Object.assign(Error('Google key lookup failed'),{status:503,reason:'google_unavailable'})
      throw Object.assign(Error('Google verification failed'),{status:401,reason:'google_verification'})
    }
    check(false,401)
  }
  if(owner){
    check(['ethereum','solana'].includes(provider))
    const network=provider==='ethereum'?'bsc':'solana'
    const [linked]=await sql('INSERT INTO reward_wallets(player,network,address,verified) VALUES(?,?,?,?) ON CONFLICT DO NOTHING RETURNING network',owner.id,network,subject,Date.now())
    check(linked,409)
    audit('wallet.registered',owner.id)
    return {ok:true}
  }
  const now=Date.now(),key=secret()
  const [user]=await sql('INSERT INTO players(id,provider,subject,label,joined,last_login) VALUES(?,?,?,?,?,?) ON CONFLICT(provider,subject) DO UPDATE SET last_login=excluded.last_login,label=excluded.label RETURNING id',randomUUID(),provider,subject,label,now,now)
  await sql('DELETE FROM sessions WHERE token=? OR expires<?',token(req,'user'),now)
  await sql('DELETE FROM sessions WHERE player=? AND expires<?',user.id,now)
  const ttl=isAdmin({provider,label,subject})?3600:86400
  await sql('INSERT INTO sessions(token,player,expires) VALUES(?,?,?)',hash(key),user.id,now+ttl*1000)
  for(const k of ['google','challenge','registration']){
    if(k!==keyName){
      await dropChallenge(req,k)
      clearCookie(res,k)
    }
  }
  cookie(res,'user',key,ttl)
  audit('session.started',user.id)
  return {ok:true}
}
