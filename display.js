// Use capability hints, not a browser or phone model list. Safari may omit RAM.
export function limitedHardware(device){
  return (device.deviceMemory||8)<=4||(device.hardwareConcurrency||8)<=4
}

// Protect fine detail on high-density screens. Only trim supersampling after
// sustained slow frames, never in response to loading the scene or switching tabs.
export function pixelScale(width,height,dpr,modest,step=0){
  const pixels=Math.max(1,width*height)
  const max=Math.min(dpr,modest?2:2.5,Math.sqrt((modest?1500000:3686400)/pixels))
  const min=Math.min(max,1.5,Math.sqrt((modest?1100000:2073600)/pixels))
  return max-(max-min)*step/3
}

export function resolutionControl(){
  let step=0,slow=0,fast=0,frames=0,seconds=0
  return {
    reset(){step=slow=fast=frames=seconds=0},
    get step(){return step},
    sample(dt){
      if(!(dt>0)||dt>.25)return false
      frames++
      seconds+=dt
      if(seconds<1)return false
      const fps=frames/seconds
      frames=seconds=0
      slow=fps<34?slow+1:0
      fast=fps>52?fast+1:0
      if(slow>=2&&step<3)step++
      else if(fast>=3&&step>0)step--
      else return false
      slow=fast=0
      return true
    }
  }
}

// Check the actual framebuffer, not the HTML overlay. The road and skyline
// cannot simultaneously be solid white, solid black or completely transparent.
export function blankFrame(gl){
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  if(!w||!h)return true
  const rgba=new Uint8Array(4)
  for(const [x,y] of [[.5,.23],[.23,.55],[.76,.78]]){
    gl.readPixels(Math.floor(x*w),Math.floor(y*h),1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
    const [r,g,b,a]=rgba
    if(a&&Math.max(r,g,b)>5&&Math.min(r,g,b)<250)return false
  }
  return true
}
