// Commit on crossing the threshold, so a lane change never waits for lift-off.
export function swipeControls(send){
  let start
  function begin(e,reply=false){
    if(e.isPrimary===false)return
    start={id:e.pointerId,x:e.clientX,y:e.clientY,reply,touch:e.pointerType==='touch'}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function move(e){
    if(!start||start.id!==e.pointerId||start.used)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    if(Math.max(Math.abs(dx),Math.abs(dy))<22)return
    start.used=true
    if(start.reply)send('reply')
    else if(Math.abs(dx)>Math.abs(dy))send(dx>0?'right':'left')
    else send(dy<0?'jump':'throw')
  }
  function cancel(e){
    if(!e||start?.id===e.pointerId)start=null
  }
  function end(e){
    if(start?.id!==e.pointerId)return
    move(e)
    if(!start.used&&!start.touch&&!start.reply)send('throw')
    cancel(e)
  }
  return {begin,move,end,cancel}
}
