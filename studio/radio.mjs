// Build a portable shuffle player with each reviewed MP3 stored independently.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {normalizeFeed,rotation} from '../bulletins.js'

const feed=normalizeFeed(JSON.parse(readFileSync('broadcast/playlist.json','utf8')))
if(!feed.length)throw Error('Missing radio recordings')
const recordings=feed.map(({id,creator,title,category,date,src})=>({
  id,creator,title,category,date,audio:readFileSync('.'+src).toString('base64')
}))
const html=`<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; media-src data:; style-src 'unsafe-inline'">
<title>Naija Speaks • ANGRY YOUTHS ng</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0e1719;color:#fff7e3;font:16px Arial,sans-serif}
main{max-width:600px;margin:auto;padding:clamp(16px,5vw,32px)}
header,footer,button{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{font:bold 18px Arial;padding-bottom:18px;border-bottom:4px solid #75efb2}
em{font:italic bold 22px Georgia;color:#75efb2}
small,#by{color:#75efb2}
h1{font:italic bold clamp(40px,10vw,72px)/1 Georgia;margin:32px 0 14px;letter-spacing:-.05em}
h2{font-size:clamp(22px,6vw,32px);margin:12px 0}
article{padding:22px 18px;margin:24px 0 30px;background:#1b2c2e;border-left:5px solid #ffcc46}
audio{width:100%;margin:22px 0 14px}
button{border:0;cursor:pointer;width:100%;color:inherit;background:none;text-align:left;font:inherit;padding:14px 6px;border-bottom:1px solid #435251}
button:hover,button[aria-current=true]{color:#ffcc46}
button span{font-size:13px;overflow-wrap:anywhere;max-width:38%}
#next,#next:hover{padding:14px 16px;background:#ffcc46;color:#0e1719;font-weight:700}
footer{margin-top:28px;font-weight:bold}
</style>
<main>
<header><b>ANGRY YOUTHS <em>ng</em></b><small>99.7 / EKO FM</small></header>
<h1>Naija Speaks</h1>
<div>${feed.length} recordings · Continuous shuffle</div>
<article>
<small id="category"></small><h2 id="title"></h2><div id="by"></div>
<audio controls preload="metadata" aria-label="Radio playback"></audio>
<button id="next">Next story <b>→</b></button>
</article>
<small>CHOOSE A STORY</small><div id="list"></div>
<footer><span>#NaijaSpeaks</span><span>#BolaMustGo</span></footer>
</main>
<script>
${rotation.toString()}
const feed=${JSON.stringify(recordings).replaceAll('<','\\u003c')}
const queue=rotation(),audio=document.querySelector('audio'),q=id=>document.getElementById(id)
const buttons=feed.map(item=>{
  const btn=document.createElement('button'),by=document.createElement('span')
  btn.textContent=item.title
  by.textContent='@'+item.creator
  btn.append(by)
  btn.onclick=()=>tune(queue.mark(item))
  q('list').append(btn)
  return btn
})
function tune(item,play=true){
  q('title').textContent=item.title
  q('category').textContent=item.category.toUpperCase()+' / '+item.date
  q('by').textContent='@'+item.creator
  buttons.forEach((btn,i)=>btn.setAttribute('aria-current',String(item===feed[i])))
  audio.src='data:audio/mpeg;base64,'+item.audio
  if(play)audio.play().catch(()=>{})
}
audio.onended=q('next').onclick=()=>tune(queue.next(feed))
tune(queue.next(feed),false)
</script></html>`
mkdirSync('.studio',{recursive:true})
writeFileSync('.studio/Naija-Speaks.html',html)
