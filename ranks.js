import {api} from './client.js'
const $=id=>document.getElementById(id)
const money=n=>'₦'+n.toLocaleString('en-US')
const rules={
  general:'Your highest verified individual score across solo and multiplayer chases. Sign in and finish a run to rank.',
  squads:'Best combined cash from one chase per team. All 2–4 runners must finish on separate signed-in accounts.'
}
let mode=['#squads','#team'].includes(location.hash)?'squads':'general',epoch=0,timer,page=0
let lastRows
function row(values,self=false){
  const node=document.createElement('div')
  node.className=self?'row self':'row'
  for(const text of values){
    const cell=document.createElement('span')
    cell.textContent=text
    node.append(cell)
  }
  return node
}
async function refresh(){
  clearTimeout(timer)
  const seq=++epoch
  if(document.hidden)return
  try{
    const {rows,mine:self,total,players}=await api('ranking',{mode,page})
    if(seq!==epoch)return
    if(!rows.length&&page){page=0;return refresh()}
    $('mine').hidden=!self
    const squads=mode==='squads'
    $('population').textContent=squads?players+' multiplayer runners · '+total+' ranked teams':total+' ranked runners'
    $('pager').hidden=total<=50
    $('prev').disabled=!page
    $('next').disabled=(page+1)*50>=total
    $('page').textContent=(page+1)+' / '+Math.ceil(total/50)
    if(self)$('mine').textContent=(squads?'Your best team':'Your rank')+'  #'+self.rank+' · '+self.name+' · '+money(self.cash)
    const snapshot=JSON.stringify([mode,page,rows])
    if(snapshot!==lastRows){
      lastRows=snapshot
      const list=[row(['Rank',squads?'Team':'Runner','Hits',squads?'Runners':'Distance','Recovered'])]
      for(const r of rows)list.push(row(['#'+r.rank,r.name,r.hits,squads?r.members:r.distance+' m',money(r.cash)],r.mine))
      if(rows.length)$('display').replaceChildren(...list)
      else $('display').innerHTML='<div class="empty"><h2>First place is open!</h2><p>'+(squads?'Finish a chase with your signed-in crew to claim it.':'Sign in and finish a chase to claim your spot.')+'</p></div>'
    }
    $('sync').textContent='● Live · Updated '+new Date().toLocaleTimeString()+' · Refreshes every 15s'
  }catch{if(seq===epoch){$('prev').disabled=!page;$('next').disabled=false;$('sync').textContent='Scores unavailable. Retrying…'}}
  finally{if(seq===epoch)timer=setTimeout(refresh,15000)}
}
function select(next){
  lastRows=null
  mode=next
  page=0
  $('pager').hidden=true
  $('population').textContent=''
  history.replaceState(null,'','#'+mode)
  for(const key of Object.keys(rules))$(key).setAttribute('aria-pressed',String(key===mode))
  $('rules').textContent=rules[mode]
  $('mine').hidden=true
  $('display').replaceChildren()
  $('sync').textContent='Loading scores…'
  refresh()
}
for(const key of Object.keys(rules))$(key).onclick=()=>select(key)
for(const key of ['prev','next'])$(key).onclick=()=>{
  page+=key==='next'?1:-1
  $('prev').disabled=$('next').disabled=true
  $('population').scrollIntoView()
  refresh()
}
document.addEventListener('visibilitychange',refresh)
select(mode)
