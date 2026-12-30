import {readFile} from 'node:fs/promises'
import postgres from 'postgres'

const tables='players|sessions|challenges|limits|runs|player_summary|reward_wallets|team_entries'
function qualify(query){
  return query.replace(new RegExp('\\b(FROM|JOIN|INTO|UPDATE) ('+tables+')\\b','g'),'$1 bola.$2')
}
function binder(client){
  return async (query,...args)=>{
    let n=0
    // Poolers may reset search_path between transactions.
    const statement=qualify(query)
    return client.unsafe(statement.replaceAll('?',()=>'$'+(++n)),args)
  }
}

export async function openStore(url=process.env.DATABASE_URL,path='.bola.sqlite'){
  if(url){
    const host=new URL(url).hostname
    const ssl=host.endsWith('.pooler.supabase.com')
      ? {ca:await readFile(new URL('./supabase-ca.crt',import.meta.url),'utf8'),servername:host,rejectUnauthorized:true}
      : 'verify-full'
    const db=postgres(url,{ssl,max:2,prepare:false,idle_timeout:15,connect_timeout:6})
    const query=binder(db)
    query.transaction=fn=>db.begin(tx=>fn(binder(tx)))
    query.inspectRole=async()=>{
      const [role]=await db.unsafe('SELECT current_user AS name, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user')
      const owned=await db.unsafe("SELECT tablename FROM pg_tables WHERE schemaname='bola' AND tableowner=current_user")
      return {name:role?.name,superuser:!!role?.rolsuper,bypassrls:!!role?.rolbypassrls,ownsTables:owned.length>0}
    }
    return query
  }
  if(process.env.VERCEL||process.env.NODE_ENV==='production')throw Error('DATABASE_URL required')
  const {DatabaseSync}=await import('node:sqlite')
  if(process.env.NODE_ENV==='test')path=':memory:'
  const db=new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
  db.exec(await readFile(new URL('./schema.sql',import.meta.url),'utf8'))
  try{db.exec('ALTER TABLE runs ADD COLUMN flagged text')}catch{}
  if(!db.prepare("PRAGMA table_info(players)").all().some(c=>c.name==='username'))
    db.exec('ALTER TABLE players ADD COLUMN username text')
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS players_username ON players(lower(username))')
  const query=async(sql,...args)=>db.prepare(sql).all(...args)
  query.transaction=async fn=>{
    db.exec('BEGIN IMMEDIATE')
    try{
      const result=await fn(query)
      db.exec('COMMIT')
      return result
    }catch(e){
      try{db.exec('ROLLBACK')}catch{}
      throw e
    }
  }
  query.inspectRole=async()=>null
  return query
}
let connection
async function ready(){
  connection??=openStore()
  return connection
}
export function sql(...args){
  return ready().then(query=>query(...args))
}
export async function transact(fn){
  const query=await ready()
  return query.transaction(fn)
}
export async function guardRuntimeRole(){
  if(!process.env.DATABASE_URL)return
  try{
    const query=await ready()
    const role=await query.inspectRole()
    if(!role)return
    const risk=role.superuser||role.bypassrls||role.ownsTables||role.name!=='bola_app'
    if(!risk)return
    const message='Postgres runtime role '+role.name+' is a superuser, table owner, or can bypass RLS. Use the restricted bola_app login.'
    if(process.env.VERCEL||process.env.NODE_ENV==='production')throw Error(message)
    console.warn(message)
  }catch(e){
    if(process.env.VERCEL||process.env.NODE_ENV==='production')throw e
    console.warn('Could not verify the Postgres runtime role.',e.message)
  }
}
