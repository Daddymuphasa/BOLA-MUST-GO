// Only play reviewed same-origin files. A source URL is for credits, never playback.
// Keep stable IDs across playlist refreshes so new entries join the current round.
export function rotation(random=Math.random){
  const played=new Set()
  let last
  function mark(item){
    played.add(item.id)
    last=item
    return item
  }
  function next(items){
    if(!items.length)return null
    let choices=items.filter(item=>!played.has(item.id))
    if(!choices.length){
      played.clear()
      choices=items
    }
    const different=choices.filter(item=>item.id!==last?.id)
    if(different.length)choices=different
    const otherCreators=choices.filter(item=>item.creator!==last?.creator)
    if(otherCreators.length)choices=otherCreators
    return mark(choices[Math.floor(random()*choices.length)])
  }
  return {next,mark}
}

export function normalizeFeed(entries){
  if(!Array.isArray(entries))return []
  const seen=new Set(),list=[]
  for(const entry of entries){
    if(!entry||typeof entry!=='object')continue
    const {id,creator,title,date,category,summary,url}=entry
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{11}$/.test(id)||seen.has(id))continue
    if(typeof creator!=='string'||!/^\w[\w.]{0,29}$/.test(creator))continue
    if(typeof title!=='string'||!title.trim()||title.length>100||typeof category!=='string'||category.length>30)continue
    if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date)))continue
    if(!['reel','p'].some(kind=>url==='https://www.instagram.com/'+kind+'/'+id+'/'))continue
    seen.add(id)
    list.push({id,creator,title,date,category,summary:summary===true,url,src:'/broadcast/'+id+'.mp3'})
  }
  return list.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,50)
}
