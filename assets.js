import {taunts,reactions,crowd} from './taunts.js'
import {readFileSync} from 'node:fs'
import {normalizeFeed} from './bulletins.js'

export const files=new Map(['index.html','game.js','style.css','sim.js','scene.js','poster.webp','turnaround.webp','actors.js',...reactions,'effects.js','radio.js','lagos.mp3'].map(f=>['/'+f,f]))
files.set('/','index.html')
// Keep the older WebP URLs available to open tabs from the previous release.
for(const file of ['poster.png','turnaround.png','display.js','street-view.js'])files.set('/'+file,file)
files.set('/intro.mp3','intro.mp3')
files.set('/soundtrack.js','soundtrack.js')
files.set('/jagaban.mp3','jagaban.mp3')
files.set('/taunts.js','taunts.js')
// Existing sessions may still request the original replies.
for(const name of ['reply-01.mp3','reply-02.mp3','reply-04.mp3','reply-05.mp3'])files.set('/'+name,name)
files.set('/gestures.js','gestures.js')
files.set('/room-motion.js','room-motion.js')
files.set('/cities.js','cities.js')
files.set('/bulletins.js','bulletins.js')
files.set('/broadcast/playlist.json','broadcast/playlist.json')
for(const item of normalizeFeed(JSON.parse(readFileSync(new URL('./broadcast/playlist.json',import.meta.url),'utf8'))))
  files.set(item.src,item.src.slice(1))
for(const name of ['ranks.html','ranks.css','ranks.js'])files.set('/'+name,name)
for(const name of ['account.html','admin.html','account.css','account.js','client.js'])files.set('/'+name,name)
for(const name of crowd)files.set('/'+name,name)
for(const {file,replyFile,alternate,banter} of taunts){
  for(const name of [file,replyFile,alternate?.replyFile,banter.replyFile])if(name)files.set('/'+name,name)
}
for(const name of ['three.module.min.js','three.core.min.js'])files.set('/'+name,'node_modules/three/build/'+name)
for(const [font,w] of [['bangers',400],['barlow',700],['barlow-condensed',800]])
  files.set('/'+font+'.woff2','node_modules/@fontsource/'+font+'/files/'+font+'-latin-'+w+'-normal.woff2')
