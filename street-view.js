import {lead,throwTime} from './sim.js'
import {cities,cityOf} from './cities.js'
import {limitedHardware,pixelScale} from './display.js'

// The stage owns the input listeners, so a lost GPU can be replaced without
// restarting a run, changing its seed or dropping a multiplayer connection.
export async function createView(stage,load=()=>import('./scene.js')){
  const layer=()=>document.createElement('canvas')
  let surface=layer(),view,backup=false
  stage.replaceChildren(surface)
  function recover(error){
    if(backup)throw error
    console.warn('Switching to canvas graphics:',error)
    backup=true
    const replacement=layer()
    const next=streetView(replacement)
    stage.replaceChildren(replacement)
    try{view?.dispose()}catch{}
    surface=replacement
    view=next
  }
  try{view=await (await load()).build(surface)}catch(error){recover(error)}
  function paint(method,args){
    const run=()=>method?view[method](...args):view(...args)
    try{return run()}catch(error){recover(error);return run()}
  }
  const draw=(...args)=>paint(null,args)
  draw.preview=(...args)=>paint('preview',args)
  draw.finale=(...args)=>paint('finale',args)
  return draw
}

// Compatibility view for WebGL-disabled browsers. Project the same simulation
// objects onto three lanes in depth order. No second gameplay or scoring loop.
function streetView(canvas){
  // Prefer a software backing store after a GPU failure.
  const c=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  if(!c)throw Error('No canvas context')
  const ink='#131e32',cream='#fff2ce',yellow='#ffc126'
  const kits=['#e9e0ff',yellow,'#19d9ba','#ff4853','#9256ff']
  const skies=['#fa7751','#56baf5','#a489db','#36c6cd','#ff9250']
  const modest=limitedHardware(navigator)
  let w,h,unit,top,depth
  function box(x,y,b,a,color){
    c.fillStyle=color;c.fillRect(x,y,b,a)
  }
  function oval(x,y,a,b,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()
  }
  function line(x,y,u,v,width,color){
    c.lineWidth=width;c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  }
  function text(label,x,y,size,color){
    c.font='bold '+size+'px Arial';c.fillStyle=color;c.textAlign='center';c.fillText(label,x,y)
  }
  function point(lane,z){
    const scale=depth/(depth+Math.max(-2,z))
    return {x:w/2+lane*unit*scale,y:top+h*.49*scale,size:unit*scale}
  }
  function street(d,city){
    w=innerWidth;h=innerHeight
    unit=Math.min(w*.286,h*.31);top=h*.30
    depth=w>h?4:6
    const scale=pixelScale(w,h,devicePixelRatio,modest,2)
    const width=Math.floor(w*scale),height=Math.floor(h*scale)
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
    c.setTransform(scale,0,0,scale,0,0)
    const sky=c.createLinearGradient(0,0,0,top)
    sky.addColorStop(0,skies[city]);sky.addColorStop(1,'#ffeab2')
    box(0,0,w,top+1,sky)
    oval(w*.66,h*.195,h*.06,h*.06,'#fff6ce')
    for(let i=0;i<36;i++){
      const height=h*(.025+Math.abs(Math.sin(i*43))*.077)
      box(i*w/36,top-height,w/34,height+1,'#997482')
    }
    box(0,top,w,h,'#dca776')
    c.fillStyle='#424356';c.beginPath();c.moveTo(w/2,top)
    for(const side of [-1,1])c.lineTo(w/2+side*unit*2.1,h+1)
    c.fill()
    for(let i=12;i>=0;i--){
      const z=i*4-d%4
      if(z< -1.8)continue
      for(const side of [-1,1]){
        for(const lane of [.5,1.45]){
          const a=point(side*lane,z),b=point(side*lane,z+2)
          line(a.x,a.y,b.x,b.y,a.size*.023,lane===.5?cream:yellow)
        }
        const {x,y,size:r}=point(side*1.65,z)
        const n=i+Math.floor(d/4),b=r*(1.3+.45*Math.sin(n))
        box(x,y-b,side*r*2,b,n%2?'#b85940':'#187372')
        box(x,y-b,side*r*2,.09*r,ink)
        for(let j=0;j<3;j++)box(x+side*r*(.12+j*.38),y-b+.18*r,side*r*.25,r*.28,ink)
        box(x,y-r*.57,side*r*2,.52*r,'#24364a')
        box(x-side*r*.08,y-r*.66,side*r*2,r*.13,n%2?yellow:cream)
        if(n%3===0){
          const sx=x-side*r*.23
          box(sx,y-r*1.25,.04*r,r*1.25,ink)
          box(sx-.42*r,y-1.26*r,.87*r,.25*r,'#055f47')
          text(cities[city].signs[n%4],sx,y-1.09*r,.092*r,cream)
        }
      }
    }
  }
  function runner(index,phase,jump=0,fallen=false,turn=0){
    c.save()
    oval(0,0,25,5,'#15132880')
    c.translate(0,-Math.max(0,Math.sin(jump*Math.PI/.79))*49)
    if(fallen)c.rotate(1.42)
    const stride=Math.sin(phase*10),skin='#924d31',shirt=kits[index]
    c.translate(0,-Math.abs(stride)*3)
    c.lineCap='round'
    for(const side of [-1,1]){
      const step=stride*side
      const foot=-5-Math.max(0,step)*15
      line(side*7,-31,side*10,foot,11,ink)
      line(side*8,foot,side*15,foot,6,cream)
      line(side*13,-54,side*(21+3*step),-35+step*9,10,ink)
      line(side*13,-54,side*(21+3*step),-35+step*9,6,skin)
    }
    const width=index?16:21
    box(-width-2,-61,width*2+4,36,ink)
    box(-width,-59,width*2,31,shirt)
    box(-width,-32,width*2,4,cream)
    text(['₦','07','11','23','09'][index],0,-39,17,index===1||!index?ink:cream)
    c.translate(Math.sin(turn)*5,0)
    oval(0,-70,14,15,ink);oval(0,-70,12,13,skin)
    oval(0,-78,14,9,index?ink:'#a22738')
    if(!index)box(-14,-76,28,3,yellow)
    if(Math.cos(turn)<0){
      for(const side of [-1,1])oval(side*5,-69,3,3,ink)
      line(-3,-63,3,-63,2,cream)
    }
    c.restore()
  }
  function car(bus,suv){
    const color=suv?ink:yellow,roof=bus?-101:-64
    for(const side of [-1,1])box(side*27-7,-19,14,19,'#101421')
    box(-42,roof,84,-roof-9,ink)
    box(-39,roof+3,78,-roof-16,color)
    box(-35,roof+8,70,bus?39:22,'#6093a9')
    box(-2,roof+8,4,bus?39:22,ink)
    box(-39,-37,78,5,ink)
    box(-12,-26,24,9,cream)
    for(const x of [-36,24])box(x,-28,12,9,'#ff4139')
    if(bus)text('DANFO',0,-41,11,ink)
  }
  function paint(pos,fn){
    c.save();c.translate(pos.x,pos.y);c.scale(pos.size/100,pos.size/100)
    fn();c.restore()
  }
  function draw(s,road,id,t,d,elapsed,selected){
    const me=s.players.find(p=>p.id===id)
    d=me.d
    street(d,cityOf(s.seed))
    const objects=[]
    function add(lane,z,fn){
      if(z>=-1.5&&z<55)objects.push({lane,z,fn})
    }
    for(const o of road)add(o.lane,o.d-d,()=>{
      if(o.type==='Bus')car(true,false)
      else if(o.type==='Fence'){
        for(const x of [-33,26])box(x,-43,7,43,ink)
        box(-42,-41,84,23,'#fc5521')
        for(let x=-38;x<38;x+=20)line(x,-23,x+10,-36,6,cream)
      }else{
        oval(0,-34,24,24,yellow);oval(0,-34,21,21,ink)
        text(o.type,0,-29,13,cream)
      }
    })
    if(s.rice)add(s.rice.lane,s.rice.d-d,()=>{
      oval(0,0,44,13,'#ff3d18');oval(0,0,34,9,ink)
      text('RICE',0,-16,18,cream)
    })
    const gap=s.d+lead-d
    add(s.boss,gap,()=>{
      if(s.ride)c.translate(0,-38)
      runner(0,t)
      if(s.ride){c.translate(0,38);car(false,s.ride===2)}
    })
    for(const p of s.players){
      const index=1+(selected??p.id-1)
      add(p.x,p.d-d,()=>runner(index,p.stride,p.jump,p.fallen))
      if(p.shot){
        const f=Math.max(0,Math.min(1,(t-p.shot.t)/throwTime))
        add(p.shot.x+(p.shot.target-p.shot.x)*f,p.d-d+gap*f,()=>oval(0,-54-48*Math.sin(f*Math.PI),7,7,cream))
      }
    }
    for(const o of objects.sort((a,b)=>b.z-a.z))paint(point(o.lane,o.z),o.fn)
    const boss=point(s.boss,gap)
    return {x:boss.x/w,y:(boss.y-boss.size)/h}
  }
  draw.preview=(index,t,angle)=>{
    street(t*7,0)
    paint({x:w/2,y:h*.76,size:Math.min(w*.8,h*.58)},()=>runner(index,t,0,false,Math.PI+angle))
    return {x:.5,y:.32}
  }
  draw.finale=(beat,d,stacked)=>{
    street(d,0)
    paint({x:w*(stacked?.5:.25),y:h*(stacked?.4:.8),size:Math.min(w*.55,h*(stacked?.35:.65))},()=>runner(0,beat,0,false,Math.PI))
  }
  return draw
}
