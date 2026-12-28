// Run from the project root after preparing the local recording and dialogue stems.
import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs'
import {runFrames} from './run.js'
import {foley} from '../effects.js'
import {normalizeFeed} from '../bulletins.js'
const cuts=JSON.parse(readFileSync('studio/edits.json'))
const output='.studio/full'
mkdirSync(output,{recursive:true})
mkdirSync('broadcast',{recursive:true})
const ff=(...args)=>execFileSync('ffmpeg',['-loglevel','error','-nostdin','-y',...args.map(String)],{stdio:'inherit'})
const duration=path=>Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=duration','-of','csv=p=0',path]))
const number=i=>String(i+1).padStart(2,'0')
const filename=i=>output+'/AYNG-'+number(i)+'.mp4'
const source=i=>'.studio/sources/'+cuts[i].id+'.mp4'
const speech=i=>'.studio/dialogue-'+number(i)+'.wav'
const segment=i=>'broadcast/'+cuts[i].id+'.mp3'
const audioOnly=process.argv.includes('--audio-only')
const resume=process.argv.includes('--resume')
const codec=process.argv.includes('--cpu')?['-c:v','libx264','-threads','5','-preset','veryfast','-crf','19']:['-c:v','h264_nvenc','-preset','p4','-rc','vbr','-cq','19','-b:v','4600k','-maxrate','7800k','-bufsize','9300k']
// Dialogue stems for the posts with background music. Preserve video sync across music breaks.
const gaps={
  0:[[5.17,17.02],[25.5,26.12],[26.35,26.78],[32.13,32.44],[33.08,33.82],[35.86,36.1],[42.35,43.04],[43.57,43.83],[45.98,46.29],[67.76,68.72],[80.24,81.98],[82.98,87.72],[90.77,91.22],[93.97,94.51],[97.87,98.35],[102.05,102.7]],
  2:[[18.45,62.2],[76,93.6],[125.1,144.1]],
  3:[]
}
// Reproduce the capture's actual step and impact cues under music-only scenes.
// The radio never receives this layer.
function gameMix(i,seconds){
  if(!gaps[i]?.length)return speech(i)
  const rate=48000,sounds=new Map(),track=new Float32Array(120*rate)
  function play(name,frame,gain){
    if(!sounds.has(name))sounds.set(name,foley(name,rate))
    const samples=sounds.get(name),offset=frame*rate/20
    for(let j=0;j<samples.length&&offset+j<track.length;j++)track[offset+j]+=gain*samples[j]
  }
  for(const {frame,step,hit} of runFrames()){
    if(step)play('Step',frame,.13)
    if(hit)play(hit,frame,.084)
  }
  const bed=new Float32Array(Math.ceil(seconds*rate))
  for(const [a,b] of gaps[i]){
    if(b-a<1)continue
    for(let t=Math.floor(a*rate);t<Math.min(bed.length,b*rate);t++){
      bed[t]=track[(t+i*12*rate)%track.length]*Math.min(1,(t/rate-a)*6,(b-t/rate)*6)
    }
  }
  const raw='.studio/game-'+i+'.f32',file='.studio/mix-'+i+'.wav'
  writeFileSync(raw,bed)
  ff('-i',speech(i),'-f','f32le','-ar',rate,'-ac',1,'-i',raw,'-filter_complex','amix=inputs=2:normalize=0:duration=first',file)
  return file
}
function prepare(i,seconds){
  const file=i in gaps?'.studio/voice-'+i+'.wav':source(i)
  const filters=['highpass=f=75',...(gaps[i]||[]).map(([a,b])=>"volume=0:enable='between(t,"+a+","+b+")'")]
  if(i===0)filters.push('agate=threshold=0.055:ratio=5:attack=3:release=60:range=0.015')
  filters.push('loudnorm=I=-16:TP=-1.6:LRA=10','apad')
  ff('-i',file,'-vn','-af',filters.join(','),'-t',seconds,'-ar',48000,'-ac',1,speech(i))
  // Skip music-only gaps on air. The film master above retains the original timeline.
  const radio=['highpass=f=115','equalizer=f=240:t=q:w=1.1:g=1.5','equalizer=f=2800:t=q:w=0.95:g=2.4','lowpass=f=6800:p=2','acompressor=threshold=0.085:ratio=3:attack=8:release=150:makeup=1.55','loudnorm=I=-16:TP=-1.5:LRA=7','aresample=44100','afade=t=in:d=0.012']
  if(gaps[i]?.length)radio.unshift("aselect='not("+gaps[i].filter(([a,b])=>b-a>1).map(([a,b])=>'between(t,'+(a+.12)+','+(b-.12)+')').join('+')+")'","asetpts=N/SR/TB")
  ff('-i',speech(i),'-af',radio.join(','),'-ar',44100,'-ac',1,'-c:a','libmp3lame','-b:a','112k','-metadata','title='+cuts[i].title,'-metadata','artist=@'+cuts[i].creator,'-metadata','album=ANGRY YOUTHS ng',segment(i))
}
const ink='0x0e1719',paper='0xfff7e3',green='0x75efb2',gold='0xffcc46'
const box=(x,y,w,h,color)=>'drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color='+color+':t=fill'
function text(content,x,y,size,color,font='arialbd'){
  if(!/^[a-zA-Z0-9 #@?.!_/-]+$/.test(content))throw Error('Unsupported label '+content)
  return "drawtext=fontfile='.studio/"+font+".ttf':text='"+content+"':x="+x+":y="+y+":fontsize="+size+":fontcolor="+color
}
const badge=label=>[box(788,36,264,62,gold),text(label,'920-text_w/2',49,35,ink,'impact')]
function artwork(i){
  const c=cuts[i]
  return [
    box(28,30,12,79,green),text('ANGRY YOUTHS',57,29,86,paper,'impact'),text('ng',563,34,74,green,'georgiaz'),
    ...badge('NAIJA   /   '+number(i)),box(28,130,1024,2,'0x455353'),
    text('BOLA MUST GO!    /    GAMEPLAY',28,150,24,green),
    text(c.category.toUpperCase(),548,150,24,gold),text(c.date.split('-').reverse().join('.'),'1052-text_w',150,23,paper),
    box(548,190,504,896,'0x192829'),
    ...(i===0?[box(580,284,62,7,green),text('PLATEAU',580,321,76,paper,'impact'),text('COMMUNITY VISIT',580,416,26,green),text('CONTENT NOTE',580,873,25,gold),text('Accounts of violence',580,921,36,paper,'impact'),text('and displacement',580,967,36,paper,'impact')]:[]),
    text(c.title,28,1112,53,paper,'impact'),text('IG   /   @'+c.creator,30,1184,30,green),
    box(0,1241,1080,109,gold),text('X   /   angry youths 9ja',28,1280,32,ink),text('#NaijaSpeaks   #BolaMustGo','1052-text_w',1271,45,ink,'impact')
  ].join(',')
}
function render(i,seconds){
  const plate='.studio/frame-'+number(i)+'.png'
  ff('-f','lavfi','-i','color=c='+ink+':s=1080x1350','-vf',artwork(i),'-frames:v',1,plate)
  const width=504,height=i===0?284:896
  const filters=[
    '[0:v]trim=start='+12*i+',setpts=PTS-STARTPTS,fps=30,scale=504:896:force_original_aspect_ratio=increase,crop=504:896,setsar=1[game]',
    '[1:v]setpts=PTS-STARTPTS,fps=30,scale='+width+':'+height+':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2:color='+ink+',setsar=1[story]',
    '[2:v]format=yuv420p[base]','[base][game]overlay=28:190[a]','[a][story]overlay=548:'+(i===0?496:190)+'[out]'
  ].join(';')
  ff('-stream_loop',-1,'-i','.studio/game.mp4','-i',source(i),'-loop',1,'-framerate',30,'-i',plate,'-i',gameMix(i,seconds),'-filter_complex_threads',3,'-filter_complex',filters,'-map','[out]','-map','3:a','-t',seconds,'-pix_fmt','yuv420p',...codec,'-c:a','aac','-b:a','144k','-metadata','title=ANGRY YOUTHS ng / '+cuts[i].title,'-movflags','+faststart',filename(i))
  if(Math.abs(duration(filename(i))-seconds)>.04)throw Error('Incomplete output '+filename(i))
}
function concat(ids,file){
  writeFileSync('.studio/list.txt',ids.map(i=>"file '../"+file(i)+"'").join('\n'))
}
if(process.argv.includes('--remix')){
  for(const i of [0,2]){
    const seconds=duration(source(i)),temp='.studio/remix-'+i+'.mp4'
    prepare(i,seconds)
    ff('-i',filename(i),'-i',gameMix(i,seconds),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','144k','-movflags','+faststart',temp)
    if(Math.abs(duration(temp)-seconds)>.04)throw Error('Incomplete output')
    renameSync(temp,filename(i))
    console.log('Remixed',number(i))
  }
  process.exit(0)
}
for(let i=0;i<cuts.length;i++){
  const seconds=duration(source(i))
  if(!Number.isFinite(seconds)||seconds<=0)throw Error('Missing source duration')
  if(resume&&existsSync(filename(i))&&existsSync(segment(i))&&Math.abs(duration(filename(i))-seconds)<.04)continue
  prepare(i,seconds)
  if(!audioOnly)render(i,seconds)
  console.log('Finished',number(i),seconds)
}
concat(cuts.map((_,i)=>i),segment)
ff('-f','concat','-safe',0,'-i','.studio/list.txt','-af','asetpts=N/SR/TB','-b:a','128k','-metadata','title=Naija Speaks','-metadata','artist=ANGRY YOUTHS ng',output+'/ANGRY-YOUTHS-ng.mp3')
if(!audioOnly){
  concat([7,8,5],filename)
  ff('-f','concat','-safe',0,'-i','.studio/list.txt','-vf',badge('10   /   ROUNDUP').join(','),...codec,'-c:a','aac','-b:a','144k','-metadata','title=ANGRY YOUTHS ng / Roundup','-movflags','+faststart',filename(9))
}
// Rebuilding the original edition should never remove later daily broadcasts.
const prior=existsSync('broadcast/playlist.json')?JSON.parse(readFileSync('broadcast/playlist.json')):[]
const playlist=normalizeFeed([...cuts,...prior]).map(({src,...metadata})=>metadata)
writeFileSync('broadcast/playlist.tmp',JSON.stringify(playlist,null,2))
renameSync('broadcast/playlist.tmp','broadcast/playlist.json')
writeFileSync(output+'/Credits.txt','ANGRY YOUTHS ng     #NaijaSpeaks   #BolaMustGo\n\n'+cuts.map((c,i)=>number(i)+'  '+c.title+'  '+c.date+'  @'+c.creator+'\n'+c.url).join('\n\n')+'\n\n10  Roundup of 08, 09 and 06.\nCreator opinions are their own. Dates refer to the posts.\nGameplay is a simulated run. Music has been filtered out of 01, 03 and 04. The radio edit skips music breaks.\n')
