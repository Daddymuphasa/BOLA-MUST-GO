import {api} from './client.js'
const $=id=>document.getElementById(id)
const money=n=>'₦'+n.toLocaleString('en-US')
const rules={
  solo:'Each runner’s highest verified solo score.',
  team:'Each runner’s best individual score in a multiplayer chase.',
  squads:'Best combined score from a single chase per team. All 2–4 runners must finish on distinct signed-in accounts.'
}
let mode=Object.hasOwn(rules,location.hash.slice(1))?location.hash.slice(1):'solo',epoch=0,timer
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
    const {rows}=await api('ranking',{mode})
    if(seq!==epoch)return
    const self=rows.find(r=>r.mine)
    $('mine').hidden=!self
    const squads=mode==='squads'
    if(self)$('mine').textContent=(squads?'Your best team':'Your rank')+'  #'+self.rank+' · '+self.name+' · '+money(self.cash)
    const list=[row(['Rank',squads?'Team':'Runner','Hits',squads?'Runners':'Distance','Recovered'])]
    for(const r of rows.slice(0,100))list.push(row(['#'+r.rank,r.name,r.hits,squads?r.members:r.distance+' m',money(r.cash)],r.mine))
    if(rows.length)$('display').replaceChildren(...list)
    else $('display').innerHTML='<div class="empty"><h2>First place is open!</h2><p>Sign in and finish a chase to claim your spot.</p></div>'
    $('sync').textContent='● Live · Updated '+new Date().toLocaleTimeString()+' · Refreshes every 15s'
  }catch{if(seq===epoch)$('sync').textContent='Scores unavailable. Retrying…'}
  finally{if(seq===epoch)timer=setTimeout(refresh,15000)}
}
function select(next){
  mode=next
  history.replaceState(null,'','#'+mode)
  for(const key of Object.keys(rules))$(key).setAttribute('aria-pressed',String(key===mode))
  $('rules').textContent=rules[mode]
  $('mine').hidden=true
  $('display').replaceChildren()
  $('sync').textContent='Loading scores…'
  refresh()
}
for(const key of Object.keys(rules))$(key).onclick=()=>select(key)
document.addEventListener('visibilitychange',refresh)
select(mode)
