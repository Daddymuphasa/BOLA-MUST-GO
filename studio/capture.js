import {build} from './scene.js'
import {runFrames} from './run.js'
const button=document.querySelector('button'),out=document.querySelector('output')
const canvas=document.querySelector('canvas')
button.onclick=async()=>{
  button.disabled=true
  try{
    const draw=await build(canvas,{width:480,height:840})
    const fps=20,total=120*fps
    for(const {s,road,frame} of runFrames()){
      draw(s,road,1,s.t,s.d,1/fps,Math.floor(frame/(12*fps))%4)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9))
      const r=await fetch('/frame/'+frame,{method:'POST',body:blob})
      if(!r.ok)throw Error('Frame '+frame+' failed')
      if(frame%10===0)out.value='Recording '+frame+' / '+total
    }
    out.value='Complete'
  }catch(e){out.value=e.message}
}
