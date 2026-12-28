export async function api(op,fields={}){
  const res=await fetch('/api/account',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,...fields}),signal:AbortSignal.timeout(12000)
  })
  if(!res.ok)throw Object.assign(Error('Account request failed'),{status:res.status})
  return res.json()
}
