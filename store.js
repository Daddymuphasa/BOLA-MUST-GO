import {readFile} from 'node:fs/promises'
import postgres from 'postgres'

export async function openStore(url=process.env.DATABASE_URL,path='.bola.sqlite'){
  if(url){
    const host=new URL(url).hostname
    const ssl=host.endsWith('.pooler.supabase.com')
      ? {ca:await readFile(new URL('./supabase-ca.crt',import.meta.url),'utf8'),servername:host,rejectUnauthorized:true}
      : 'verify-full'
    const db=postgres(url,{ssl,max:2,prepare:false,idle_timeout:15,connect_timeout:6})
    return async (query,...args)=>{
      let n=0
      // Poolers may reset search_path between transactions.
      const statement=query.replace(/\b(FROM|JOIN|INTO|UPDATE) (players|sessions|challenges|limits|runs|player_summary|reward_wallets|team_entries)\b/g,'$1 bola.$2')
      return db.unsafe(statement.replaceAll('?',()=>'$'+(++n)),args)
    }
  }
  if(process.env.VERCEL||process.env.NODE_ENV==='production')throw Error('DATABASE_URL required')
  const {DatabaseSync}=await import('node:sqlite')
  if(process.env.NODE_ENV==='test')path=':memory:'
  const db=new DatabaseSync(path)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;')
  db.exec(await readFile(new URL('./schema.sql',import.meta.url),'utf8'))
  return async(query,...args)=>db.prepare(query).all(...args)
}
let connection
export function sql(...args){
  connection??=openStore()
  return connection.then(query=>query(...args))
}
