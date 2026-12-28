export async function api(op,fields={}){
  const res=await fetch('/api/account',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(op==='login'?25000:12000)
  })
  if(!res.ok){
    const detail=await res.json().catch(()=>null)
    throw Object.assign(Error('Account request failed'),{status:res.status,reason:detail?.reason})
  }
  return res.json()
}
