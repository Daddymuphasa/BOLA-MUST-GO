import * as T from './three.module.min.js'
import {actor} from './actors.js'
import {grabTime,lead,drivingLane,strideRate,throwTime} from './sim.js'
import {cities,cityOf} from './cities.js'
import {limitedHardware,pixelScale,resolutionControl,blankFrame} from './display.js'

// Bake the tiny prints into solid colour faces. No font fallback, mipmap
// averaging or sunset fog can wash out the glyphs, even on a low-res canvas.
function printedPanel(width,height,money){
  const glyphs={
    R:['11110','11011','11011','11110','11100','11010','11011'],
    I:['111','010','010','010','010','010','111'],
    C:['01111','11000','11000','11000','11000','11000','01111'],
    E:['11111','11000','11000','11110','11000','11000','11111'],
    '₦':['0110010','0110010','1111111','0101010','1111111','0100110','0100110']
  }
  const cols=money?25:26,rows=11
  const pixels=Array.from({length:rows},()=>Array(cols).fill(money?0x003b27:0x530e12))
  const rect=(x,y,w,h,c)=>{
    for(let j=y;j<y+h;j++)pixels[j].fill(c,x,x+w)
  }
  rect(1,1,cols-2,9,money?0x38db70:0xd61221)
  if(money){
    rect(8,1,9,9,0xa6ff90)
    for(const x of [2,18]){
      rect(x,2,5,7,0x008649)
      rect(x+1,4,3,3,0xc1ff82)
    }
  }
  let left=money?9:2
  for(const letter of (money?'₦':'RICE')){
    const glyph=glyphs[letter]
    glyph.forEach((line,y)=>{
      for(let x=0;x<line.length;x++)if(line[x]==='1')pixels[y+2][left+x]=money?0x003b27:0xfffcea
    })
    left+=glyph[0].length+1
  }
  const vertices=[],colours=[],indices=[],colour=new T.Color()
  pixels.forEach((row,j)=>{
    for(let x=0,end;x<cols;x=end){
      end=x+1
      while(end<cols&&row[end]===row[x])end++
      const a=(x/cols-.5)*width,b=(end/cols-.5)*width
      const top=(.5-j/rows)*height,bottom=top-height/rows
      const base=vertices.length/3
      vertices.push(a,top,0,a,bottom,0,b,bottom,0,b,top,0)
      colour.setHex(row[x])
      for(let k=0;k<4;k++)colours.push(colour.r,colour.g,colour.b)
      indices.push(base,base+1,base+2,base,base+2,base+3)
    }
  })
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geometry.setIndex(indices)
  return new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false,side:T.DoubleSide}))
}
function item(g,type){
  if(type==='Bus'){bus(node(g,0,0,-1.9));return}
  if(type==='Fence'){
    for(let x of [-.72,.72])part(g,ink,x,.41,0,.13,.82,.22)
    part(g,0xff4b11,0,.65,0,2,.42,.25)
    for(let x=-.8;x<1;x+=.4)part(g,cream,x,.65,.132,.18,.42,.03).rotation.z=-.38
    return
  }
  if(type==='Bottle'){
    part(g,emerald,0,0,0,.32,.68,.32,cyl);part(g,emerald,0,.39,0,.15,.3,.15,cyl)
    part(g,cream,0,0,0,.335,.25,.335,cyl)
  }else if(type==='Stick')part(g,0xb47026,0,0,0,.19,1.06,.19,cyl).rotation.z=.51
  else if(type==='Brick')part(g,0xc34022,0,0,0,.79,.38,.35).rotation.z=.25
  else part(g,type==='Stone'?0x99949f:type==='Egg'?cream:0x45dafa,0,0,0,.51,type==='Egg'?.7:.46,.5,ball)
}
export async function build(canvas,output=null){
  const face=await new T.TextureLoader().loadAsync('/turnaround.png')
  face.colorSpace=T.SRGBColorSpace
  const modest=!output&&limitedHardware(navigator)
  const renderer=new T.WebGLRenderer({canvas,antialias:!modest,powerPreference:'high-performance'})
  const gl=renderer.getContext()
  let checkFrames=2,shaderFailed=false
  renderer.debug.onShaderError=()=>{shaderFailed=true}
  function render(){
    if(gl.isContextLost())throw Error('WebGL context lost')
    renderer.render(scene,camera)
    if(shaderFailed)throw Error('WebGL shader failed')
    if(!output&&checkFrames>0&&!document.hidden){
      if(!blankFrame(gl))checkFrames=0
      else if(--checkFrames===0)throw Error('Blank WebGL frame')
    }
  }
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.1,95)
  scene.background=new T.Color(0xffd49a);scene.fog=new T.Fog(0xffbc97,15,51)
  const tones={horizon:{value:new T.Color()},zenith:{value:new T.Color()}}
  const sky=new T.Mesh(new T.SphereGeometry(77,32,20),new T.ShaderMaterial({
    uniforms:tones,
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader:`varying vec3 dir;uniform vec3 horizon,zenith;void main(){
      vec3 n=normalize(dir);float r=distance(n,normalize(vec3(.305,.117,-1.)));
      vec3 c=mix(horizon,zenith,smoothstep(.0,.32,n.y));
      c=mix(c,vec3(.035,.24,.39),smoothstep(.25,.78,n.y));
      c+=vec3(.6,.41,.13)*exp(-r*6.);
      c=mix(c,vec3(1.,1.,.78),1.-smoothstep(.066,.069,r));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}))
  scene.add(sky)
  scene.add(new T.HemisphereLight(0xfff4e3,0xffc4ac,1.95))
  const sun=new T.DirectionalLight(0xffedcc,2.12);sun.position.set(-5,9,4);scene.add(sun)
  const boss=actor(scene,0,face)
  const runners=[1,2,3,4].map(i=>actor(scene,i,face))
  const cast=[boss,...runners]
  const keke=getaway(scene,true),suv=getaway(scene,false)
  const escort=suv.clone()
  scene.add(escort)
  const fleet=[keke,suv,escort]
  const sack=node(scene)
  part(sack,0xffefd1,0,0,0,1.08,1.04,.8,ball)
  part(sack,0xfaf0d2,0,.49,0,.46,.21,.33,cyl)
  part(sack,0xd73121,0,.405,0,.5,.085,.38,cyl)
  const badge=printedPanel(1.02,.44,false)
  scene.add(badge)
  const warning=new T.Mesh(new T.RingGeometry(.69,.78,32),new T.MeshBasicMaterial({color:0xff5124}))
  warning.rotation.x=-Math.PI/2;scene.add(warning)
  const pool={},counts={},templates={}
  const bill=printedPanel(.54,.265,true)
  const notes=new T.InstancedMesh(bill.geometry,bill.material,192)
  const chips=new T.InstancedMesh(ball,new T.MeshBasicMaterial(),72)
  notes.frustumCulled=chips.frustumCulled=false
  scene.add(notes,chips)
  const colors={Egg:0xffcc18,Spit:0x61eaff,Brick:0xe74619,Bottle:0x40faba,Stone:0xd9d8e2,Stick:0xeea146}
  const origin=new T.Vector3(),hand=new T.Vector3(),piece=new T.Object3D(),tint=new T.Color()
  const anchor=new T.Vector3(),screen={x:.5,y:.36}
  const origins=new Map()
  function reaction(hit,t){
    if(!hit)return [0,0,0]
    const a=t-hit.t
    const kick=a<.39?Math.sin(a*Math.PI/.39)*(.41+hit.damage*.055):0
    const greed=T.MathUtils.smoothstep(a,.23,.69)*(1-T.MathUtils.smoothstep(a,.78,1.14))
    const yell=T.MathUtils.smoothstep(a,.08,.19)*(1-T.MathUtils.smoothstep(a,.52,.73))
    return [kick,greed,yell]
  }
  function scatter(drops,t,preview=false){
    notes.count=chips.count=0
    boss.hand(hand)
    for(let [key] of origins)if(!drops.some(h=>h.seq===key))origins.delete(key)
    for(let hit of drops){
      const a=t-hit.t
      if(a<0||a>1.4)continue
      if(!origins.has(hit.seq))origins.set(hit.seq,boss.bag(new T.Vector3()))
      origin.copy(origins.get(hit.seq))
      if(!preview){
        // Scatter above the roof and towards the runner, outside the car body.
        origin.y=Math.max(origin.y,boss.g.position.y+1.35)
        origin.z+=.44
      }
      const count=Math.min(16,Math.ceil(hit.gross*.55)+2)
      for(let i=0;i<count;i++){
        const q=i*2.39+hit.seq*1.71
        const stolen=i<hit.grab&&!hit.saved
        const lure=i===0&&!hit.saved
        const u=Math.min(1,a/grabTime)
        const life=1.02+.27*Math.abs(Math.sin(q*7))
        if(a>life)continue
        if(stolen&&a>grabTime){
          const v=T.MathUtils.smoothstep(a,grabTime,1.06)
          if(v>=1)continue
          piece.position.copy(hand).lerp(boss.bag(anchor),v)
          piece.scale.setScalar(1.3*(1-v))
        }else{
          const travel=1-Math.exp(-a*3.1)
          piece.position.set(origin.x+Math.cos(q)*travel*2.45,
            Math.max(.045,origin.y+(2.2+Math.cos(q)*1.42)*a-5.62*a*a),
            origin.z+(preview?0:4.34*a)+Math.sin(q)*travel*1.62)
          if(lure||stolen){
            // A loose bill arcs across his back. He lunges with the free hand.
            const v=T.MathUtils.smoothstep(u,.13,1)
            const reach=stolen?1:.73
            piece.position.lerp(hand,v*reach)
            piece.position.y+=Math.sin(u*Math.PI)*.82
            if(!stolen){
              piece.position.x-=v*(.69+(a-u*grabTime)*2)
              piece.position.y-=Math.max(0,a-grabTime)*3
            }
          }
          piece.scale.setScalar((lure?1.38:1.04)*Math.min(1,(life-a)*5))
        }
        piece.quaternion.copy(camera.quaternion)
        piece.rotateZ(.62*Math.sin(q+a*6))
        piece.rotateX(.45*Math.sin(q+9*a))
        piece.rotateY(.54*Math.sin(q+6*a))
        piece.updateMatrix()
        if(notes.count<notes.instanceMatrix.count)notes.setMatrixAt(notes.count++,piece.matrix)
      }
      if(a<.29)for(let i=0;i<8;i++){
        const phi=i*Math.PI/4+hit.seq
        piece.position.set(boss.g.position.x+a*6*Math.sin(phi),1.75+a*6*Math.cos(phi),boss.g.position.z+(preview?-.54:.54))
        piece.rotation.set(0,0,-phi)
        piece.scale.set(.072,.36,.065).multiplyScalar(1-a/.29)
        piece.updateMatrix()
        chips.setColorAt(chips.count,tint.setHex(i%2?colors[hit.type]:0xfff8d1))
        chips.setMatrixAt(chips.count++,piece.matrix)
      }
    }
    if(notes.count)notes.instanceMatrix.needsUpdate=true
    if(chips.count){chips.instanceMatrix.needsUpdate=true;chips.instanceColor.needsUpdate=true}
    camera.updateMatrixWorld()
    anchor.copy(boss.g.position);anchor.y+=2.52;anchor.project(camera)
    screen.x=(1+anchor.x)/2;screen.y=(1-anchor.y)/2
    return screen
  }
  const dust=new T.InstancedMesh(ball,new T.MeshBasicMaterial({color:0xffce98,transparent:true,opacity:.36,depthWrite:false}),18)
  const debris=new T.InstancedMesh(box,new T.MeshBasicMaterial(),96)
  debris.frustumCulled=false;debris.count=0;scene.add(debris)
  function collision(p,t,x,z){
    if(!p.crash)return
    const age=t-p.crash.t
    if(age<0||age>.68)return
    const rice=p.crash.type==='Rice',bus=p.crash.type==='Bus'
    const fade=Math.min(1,(.68-age)*5)
    for(let i=0;i<24;i++){
      const a=i*2.4,v=1.1+(i%6)*.52
      puff.position.set(x+Math.cos(a)*age*v,Math.max(.06,(rice?.32:bus?1.18:.67)+age*v-8*age*age),
        z+age*(1.9+Math.sin(a)*v))
      puff.rotation.set(age*9+i,age*14,a+age*7)
      puff.scale.set(rice?.035:.055,bus?.26:rice?.085:.19,bus?.025:.049).multiplyScalar(fade)
      puff.updateMatrix()
      debris.setMatrixAt(debris.count,puff.matrix)
      debris.setColorAt(debris.count++,tint.setHex(rice?0xfff0bd:bus?(i%2?0xffdd52:0xfff6d5):(i%2?0xff5414:cream)))
    }
    debris.instanceMatrix.needsUpdate=debris.instanceColor.needsUpdate=true
  }
  const puff=new T.Object3D()
  dust.frustumCulled=false;scene.add(dust)
  function footfalls(x,z,t,slot){
    if(resolution.step===3)return
    for(let i=0;i<6;i++){
      const age=(t*2.08+i*.167+slot+.3+100)%1
      const side=i%2?1:-1
      puff.position.set(x+side*(.136+.36*age),.062+age*(.13+i*.04),z+.11+age*2.25)
      const size=.21*(1-age)
      puff.scale.set(size,size*.61,size*1.6);puff.updateMatrix()
      dust.setMatrixAt(slot*6+i,puff.matrix)
    }
    dust.count+=6;dust.instanceMatrix.needsUpdate=true
  }
  const glow=new T.MeshBasicMaterial({color:0xffe128})
  function fetchItem(type,flying=false){
    let k=type+flying,a=pool[k]??=[],i=counts[k]??0
    counts[k]=i+1
    if(!a[i]){
      if(!templates[type]){
        const model=new T.Group()
        item(model,type)
        if(model.children.length>1||type==='Bus')batch(model)
        templates[type]=model
      }
      const g=templates[type].clone();scene.add(g)
      if(!flying&&!['Bus','Fence'].includes(type))g.add(new T.Mesh(ring,glow))
      a[i]=g
    }
    a[i].visible=true;return a[i]
  }
  let slim=false,gameFov
  const resolution=resolutionControl()
  function resize(){
    const w=Math.max(1,output?.width||innerWidth),h=Math.max(1,output?.height||innerHeight)
    camera.aspect=w/h;slim=camera.aspect<.9
    gameFov=slim?Math.min(96,55/camera.aspect):56;camera.fov=gameFov;camera.updateProjectionMatrix()
    const scale=output?1:pixelScale(w,h,devicePixelRatio,modest,resolution.step)
    if(canvas.width===Math.floor(w*scale)&&canvas.height===Math.floor(h*scale))return
    renderer.setDrawingBufferSize(w,h,scale)
    checkFrames=2
  }
  function returned(){checkFrames=2}
  function viewportChanged(){resolution.reset();resize()}
  resize()
  if(!output){
    addEventListener('resize',viewportChanged)
    document.addEventListener('visibilitychange',returned)
  }
  let bx=0,cx=0,previousTime=0
  let currentCity=-1,city,streetRoot
  function paintSign(surface,text,i){
    const ctx=surface.getContext('2d')
    ctx.fillStyle=i%2?'#005348':'#9d2834';ctx.fillRect(0,0,512,112)
    ctx.strokeStyle=ctx.fillStyle='#fff4c9';ctx.lineWidth=5;ctx.strokeRect(6,6,500,100)
    ctx.font='900 57px sans-serif';ctx.textAlign='center';ctx.fillText(text,256,78,466)
  }
  const boards=cities[0].signs.map((_,i)=>{
    const surface=document.createElement('canvas')
    surface.width=512;surface.height=112
    const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace
    const board=new T.Mesh(new T.PlaneGeometry(3.35,.74),new T.MeshBasicMaterial({map}))
    board.position.set(i%2?5.36:-5.65,i%2?2.53:3.62,0);board.rotation.y=i%2?-.67:.67;scene.add(board)
    // Sign supports move with the sign, independently of the repeating blocks.
    if(i%2)part(board,ink,0,-1.32,-.085,.105,2.47,.105)
    else part(board,ink,0,-.46,-.085,.12,.96,.12)
    return board
  })
  function loadCity(index){
    if(index===currentCity)return
    // Keep only one set of batched scenery. Mesh geometries are shared with the cast.
    if(streetRoot){
      scene.remove(streetRoot)
      streetRoot.traverse(o=>{if(o.isInstancedMesh){o.dispose();o.material.dispose()}})
    }
    streetRoot=node(scene)
    city=street(streetRoot,index)
    currentCity=index
    const [low,high,mist,light]=[
      [0xffce9f,0xf87575,0xffbc97,0xffedcc],
      [0xc6f4ff,0x459be9,0xc0e6eb,0xfff8ea],
      [0xffbb95,0x8460c3,0xe4adc2,0xffdfcd],
      [0xfff8c5,0x40b8d7,0xbce7d4,0xfffbdc],
      [0xffdd8d,0xf07539,0xffc484,0xffd5a5]
    ][index]
    tones.horizon.value.set(low);tones.zenith.value.set(high)
    scene.fog.color.set(mist);sun.color.set(light)
    boards.forEach((board,i)=>{
      const map=board.material.map
      paintSign(map.image,cities[index].signs[i],i)
      map.needsUpdate=true
    })
  }
  const positions=new Map()
  function roadView(d){
    sack.visible=badge.visible=warning.visible=false
    dust.count=debris.count=0;fleet.forEach(v=>v.visible=false)
    city(d)
    boards.forEach((b,i)=>b.position.z=((d+18*i)%72+72)%72-63)
    for(const key in pool){
      for(let i=0;i<counts[key];i++)pool[key][i].visible=false
      counts[key]=0
    }
    cast.forEach(r=>r.g.visible=false)
    camera.up.set(0,1,0)
  }
  function preview(i,t,angle,hit){
    if(camera.view?.enabled)camera.clearViewOffset()
    if(!city)loadCity(0)
    roadView(t*7)
    if(camera.fov!==50){camera.fov=50;camera.updateProjectionMatrix()}
    const r=cast[i];boss.g.scale.setScalar(1.155)
    r.g.visible=true;r.setInk(true)
    const [kick,greed,yell]=reaction(hit,t)
    r.pose(0,0,t,0,0,0,0,kick,0,false,greed,yell)
    const range=Math.max(i===0?4.85:3.86,(i===0?2.89:1.75)/camera.aspect)
    const focus=i===0?1.38:1.04
    camera.position.set(Math.sin(angle)*range,focus+.25,-Math.cos(angle)*range)
    camera.lookAt(0,focus,0)
    const spot=scatter(hit?[hit]:[],t,true)
    render()
    return spot
  }
  function draw(s,road,id,t,d,elapsed,selected){
    if(camera.view?.enabled)camera.clearViewOffset()
    loadCity(cityOf(s.seed))
    if(camera.fov!==gameFov){camera.fov=gameFov;camera.updateProjectionMatrix()}
    if(!output&&t>0&&resolution.sample(elapsed))resize()
    if(t<previousTime-.5){positions.clear();origins.clear();cx=bx=0}
    previousTime=t
    let me=s.players.find(p=>p.id===id),ease=1-Math.exp(-elapsed*12)
    const extra=t>0&&!s.end?Math.max(0,t-s.t):0
    d=me.d+extra*me.speed
    const gap=s.d+lead+s.speed*extra-d
    roadView(t<0?t*9:d)
    cx+=(me.x*1.14-cx)*ease
    const rear=d+gap
    if(s.ride)bx=drivingLane(road,rear)*2.5
    else bx+=(s.boss*2.5-bx)*ease
    const intro=T.MathUtils.smoothstep(t,-1.72,-.09),angle=.29*(t+2.6)*(1-intro)+Math.PI*intro
    const range=T.MathUtils.lerp(slim?1.53:1.87,slim?6.25:5.15,intro)
    const roll=(me.x*1.14-cx)*.044
    camera.up.set(roll,1,0)
    camera.position.set(cx+Math.sin(angle)*range,T.MathUtils.lerp(1.92,slim?4.2:3.48,intro)+Math.sin(intro*Math.PI)*1.13+.018*Math.sin(t*26),
      -gap*(1-intro)-Math.cos(angle)*range)
    const since=me.crash?t-me.crash.t:Infinity
    if(since>=0&&since<.36){
      const shake=(1-since/.36)**2*(me.crash.type==='Bus'?.16:me.crash.type==='Fence'?.1:.055)
      camera.position.x+=shake*Math.sin(since*101)
      camera.position.y+=shake*Math.cos(since*67)
    }
    camera.lookAt(cx*.26,1.94-.96*intro,-lead+intro*1.2)
    const obstacle=road.find(o=>Math.abs(o.d-d-gap)<4.2&&Math.abs(o.lane*2.5-bx)<1.45&&o.type==='Fence')
    boss.g.visible=true
    for(let o of road){
      let z=d-o.d
      if(me.fallen&&Math.abs(z)<2&&Math.abs(o.lane-me.x)<.65)continue
      if(t<-.5||z< -51||z>5||z>0&&o.type!=='Bus'&&o.type!=='Fence'||z>0&&o.type==='Bus'&&Math.abs(o.lane-me.x)<.65)continue
      const g=fetchItem(o.type),pickup=o.type!=='Bus'&&o.type!=='Fence'
      g.position.set(o.lane*2.5,pickup?1.06+.14*Math.sin(t*5+o.d):0,z)
      if(pickup)g.rotation.y=.55*Math.sin(t*4)
    }
    const result=s.drops.at(-1)
    const solo=s.players.length===1&&selected!==null
    const playerIndex=solo?selected:id-1
    for(let p of s.players){
      let r=runners[solo?playerIndex:p.id-1],own=p===me
      if(!own&&d-p.d>6)continue
      r.g.visible=true
      r.setInk(own||resolution.step<3)
      const x=positions.get(p.id)??p.x
      const laneRate=Math.max(5,s.speed/6)
      const target=p.fallen?p.x:p.x+T.MathUtils.clamp(p.lane-p.x,-extra*laneRate,extra*laneRate)
      // Move on the input frame, then reconcile with the next host snapshot.
      const smooth=own&&!solo&&!p.fallen
        ?x+T.MathUtils.clamp(p.lane-x,-elapsed*laneRate,elapsed*laneRate)
        :x+(target-x)*(1-Math.exp(-elapsed*28))
      positions.set(p.id,smooth)
      // Stagger the third teammate in depth instead of drawing two runners
      // in exactly the same place when the whole crew shares a lane.
      const slot=(p.id-id+4)%4
      const offset=slot===1?-1:slot===3?1:slot===2?1.65:0
      const rx=smooth*2.5+offset,rz=own?0:d-p.d-extra*p.speed-(slot===2?1.32:0)
      collision(p,t,rx,rz)
      const spit=p.shot?.type==='Spit'
      const jump=Math.max(0,p.jump-extra)
      r.pose(rx,rz,t<0?t:p.stride+extra*strideRate(p.speed),jump,Math.max(0,p.stun-extra),p.shot?t-p.shot.t:0,
        T.MathUtils.clamp((smooth-p.lane)*1.5,-1,1),0,0,spit,0,0,p.fallen?t-p.fallTime:0,p.fallen?0:Math.min(1,Math.max(0,(p.speed-9)/15)+p.boost*.45))
      if(own&&!p.jump&&!p.fallen)footfalls(rx,rz,t,dust.count/6)
      if(p.shot&&t-p.shot.t>.065){
        let a=Math.min(1,(t-p.shot.t-.065)/(throwTime-.065)),g=fetchItem(p.shot.type,true)
        const height=1.7+1.27*Math.sin(Math.PI*jump/.79)
        g.position.set((rx+(spit?0:.36))*(1-a)+(p.shot.amount?bx:p.shot.x*2.5)*a,
          height*(1-a)+(s.ride?1.98:1.55)*a+(spit?1:4)*a*(1-a),(rz-.48)*(1-a)-gap*a)
        g.scale.setScalar(spit?.28:.65)
        g.rotation.x=a*10
      }
    }
    const [recoil,greed,yell]=reaction(result,t)
    const look=t>0?Math.max(yell*.91,Math.pow(Math.max(0,Math.sin(t*1.4)),10))*(1-greed):0
    const age=s.rice?t-s.rice.t:10
    const wind=s.rice?.fromEscort?0:T.MathUtils.smoothstep(age,0,.22)*(1-T.MathUtils.smoothstep(age,.25,.56))
    boss.pose(bx,-gap,s.ride?0:t,!s.ride&&obstacle ? .395+(obstacle.d-d-gap)*.088 : 0,0,0,(bx-s.boss*2.5)*.24,recoil,Math.max(look,wind*.87),false,Math.max(greed,wind),yell)
    if(s.ride){
      const car=s.ride===1?keke:suv
      car.visible=true
      const steer=bx-2.5*drivingLane(road,rear+1)
      car.position.set(bx,.014*Math.sin(t*21),-gap)
      car.rotation.y=-.062*steer
      car.rotation.x=.007*Math.sin(t*14)+.023*recoil
      if(car===suv){
        for(const lamp of suv.children)if(lamp.name==='beacon')
          lamp.material.emissiveIntensity=Math.sin(t*13)*lamp.position.x>0?2.4:.08
      }
      car.rotation.z=.045*steer+recoil*.068
      boss.g.position.y=(car===keke?.86:.95)+car.position.y
      boss.g.position.z-=(car===keke?.83:1.36)
      boss.g.scale.setScalar(.79)
      if(s.ride===2&&s.escort){
        escort.visible=true
        const offset=5.65,position=rear+offset
        const lane=drivingLane(road,position)
        escort.rotation.y=.16*(lane-drivingLane(road,position+1))
        escort.position.set(lane*2.5,0,-gap-offset)
      }
    }else boss.g.scale.setScalar(1.155)
    if(s.rice&&d<s.rice.d+.65){
      const u=T.MathUtils.smoothstep(age,.24,.78)
      const x=s.rice.lane*2.5,z=d-s.rice.d
      sack.visible=true
      if(s.rice.fromEscort&&escort.visible){
        sack.position.copy(escort.position)
        sack.position.z-=.55
      }else boss.hand(sack.position)
      if(s.ride)sack.position.y=Math.max(2.45,sack.position.y)
      sack.position.lerp(anchor.set(x,.52,z),u)
      sack.position.y+=Math.sin(u*Math.PI)*1.62
      sack.rotation.z=Math.sin(u*Math.PI*2)*.55
      badge.visible=true
      badge.quaternion.copy(camera.quaternion)
      badge.position.set(0,0,.425).applyQuaternion(camera.quaternion).add(sack.position)
      badge.scale.setScalar(Math.min(1.42,1+Math.max(0,-z-5)*.025))
      warning.visible=true;warning.position.set(x,.042,z)
      warning.scale.setScalar(1+.12*Math.sin(age*19))
    }
    if(!s.ride&&!obstacle)footfalls(bx,-gap,t,dust.count/6)
    if(solo){
      for(let i=1;i<=2;i++){
        const other=runners[(playerIndex+i)%4]
        other.g.visible=true
        other.setInk(resolution.step<2)
        other.pose(cx+(i===1?-1:1)*((slim?1.86:2.36)+Math.sin(t*1.5)*.12),1.29+i*.2,t,0,0,0)
      }
    }
    const spot=scatter(s.drops,t)
    render()
    return spot
  }
  draw.preview=preview
  draw.finale=(beat,distance,stacked)=>{
    roadView(distance)
    boss.g.visible=true
    boss.g.scale.setScalar(1.155)
    boss.dance(beat)
    const w=innerWidth,h=innerHeight
    camera.fov=46
    camera.setViewOffset(w,h,stacked?0:w*.24,stacked?h*.285:0,w,h)
    const angle=.18*Math.sin(beat*Math.PI/4)
    const range=Math.max(stacked?10:4.85,(stacked?3.2:5.7)*h/w)
    camera.position.set(Math.sin(angle)*range,1.14,-Math.cos(angle)*range)
    camera.lookAt(0,1.42,0)
    chips.count=0
    notes.count=modest?17:32
    for(let i=0;i<notes.count;i++){
      const q=i*2.39,u=(beat*.235+i*.618)%1
      piece.position.set(3.3*Math.sin(q)+.4*Math.cos(beat+q),4.3*(1-u),.45+1.6*Math.cos(q))
      if(Math.abs(piece.position.x)<1.02)piece.position.z=1.2
      piece.quaternion.copy(camera.quaternion)
      piece.rotateZ(q+.58*Math.sin(beat*2+q))
      piece.rotateX(.88*Math.sin(beat*3+q))
      piece.scale.setScalar(Math.min(1,u*9,(1-u)*10)*1.12)
      piece.updateMatrix()
      notes.setMatrixAt(i,piece.matrix)
    }
    notes.instanceMatrix.needsUpdate=true
    render()
  }
  draw.dispose=()=>{
    removeEventListener('resize',viewportChanged)
    document.removeEventListener('visibilitychange',returned)
    renderer.dispose()
    if(!gl.isContextLost())renderer.forceContextLoss()
  }
  return draw
}
const ink=0x221f31,gold=0xffbc08,cream=0xfff0d7,emerald=0x009457
const box=new T.BoxGeometry(),ball=new T.SphereGeometry(.5,10,7),cyl=new T.CylinderGeometry(.5,.5,1,10)
const ring=new T.TorusGeometry(.61,.055,6,24)
function node(parent,x=0,y=0,z=0){
  const o=new T.Group();parent.add(o);o.position.set(x,y,z);return o
}
const materials=new Map()
function part(g,c,x,y,z,w,h,d,geo=box){
  if(!materials.has(c))materials.set(c,new T.MeshLambertMaterial({color:c,flatShading:true}))
  let o=new T.Mesh(geo,materials.get(c));g.add(o);o.position.set(x,y,z);o.scale.set(w,h,d);return o
}
// Bake the repeating city block into one draw per geometry.
function batch(root){
  root.updateMatrixWorld(true)
  let buckets=new Map()
  root.traverse(o=>{if(o.isMesh){
    if(!buckets.has(o.geometry))buckets.set(o.geometry,[])
    buckets.get(o.geometry).push(o)
  }})
  root.clear()
  for(let [geo,arr] of buckets){
    let m=new T.InstancedMesh(geo,new T.MeshLambertMaterial({flatShading:true}),arr.length)
    arr.forEach((v,i)=>{m.setMatrixAt(i,v.matrixWorld);m.setColorAt(i,v.material.color)})
    root.add(m)
  }
}
function bus(g){
  part(g,gold,0,1.14,0,1.98,1.88,3.8)
  part(g,ink,0,1.54,0,2,.8,3.85)
  for(let i=-1;i<=1;i++)part(g,gold,0,1.54,i*1.25,2.01,.85,.085)
  part(g,ink,0,.81,0,2.01,.095,3.83)
  part(g,ink,0,.35,1.93,2,.19,.15)
  part(g,cream,0,.59,1.93,.55,.21,.03)
  for(let i of [-1,1]){
    part(g,0xf33c22,i*.8,.68,1.93,.2,.4,.06)
    for(let j of [-1,1])part(g,ink,i*.89,.36,j*1.27,.28,.7,.7,cyl).rotation.z=1.57
  }
}
// Each 36 m block recycles only after the camera passes its far edge.
function street(scene,index){
  const bank=node(scene)
  const water=index===0||index===2
  const terrain=[0x158f99,0x88af54,0x2a667e,0x6da046,0xdf9451][index]
  part(bank,[0x514b5b,0x424e5b,0x414059,0x605557,0x775451][index],0,-.14,-20,8,.26,112)
  part(bank,terrain,34,water?-.73:-.1,-20,60,.08,128)
  part(bank,terrain,-32,-.1,-20,56,.08,128)
  for(let side of [-1,1]){
    part(bank,0xf9c76a,3.71*side,.002,-20,.095,.006,112)
    part(bank,0xd69a68,5.3*side,.07,-20,2.62,.14,112)
  }
  for(let i=0;i<32&&index!==3&&index!==4;i++){
    const h=3+(i*17%13),z=34-i*3.2
    part(bank,i%2?0x386877:0x28556a,26+i%4*2,h/2-1,z,4,h,3.4)
    if(i%3===0)part(bank,0x38546a,26+i%4*2,h,z,1.7,2,1.9)
  }
  if(index===1||index===3){
    // A broad granite outcrop in the capital, green ridges around Coal City.
    for(let i=0;i<(index===1?2:11);i++){
      const rock=index===1
      part(bank,rock?0x767380:i%2?0x3e875d:0x295a47,rock?22+i*7:28+3*Math.sin(i),0,rock?-16-i*9:24-i*8,
        rock?16:21,rock?26-i*7:23+15*Math.sin(i*3.7)**2,rock?22:23,ball)
    }
  }
  batch(bank)
  const blocks=[]
  const coral=0xe54b35,blue=0x176779,black=0x192c36
  for(let district=0;district<3;district++){
    const g=node(scene)
    blocks.push(g)
    for(let i=0;i<8;i++){
      const z=15.75-i*4.5
      for(const side of [-1,1]){
        part(g,0xffeace,1.25*side,.006,z,.084,.009,2)
        for(let j=0;j<4;j++)part(g,j%2?black:cream,side*4,.11,z+j*1.125-1.6875,.24,.23,1.125)
      }
      // Guard rail and sunlit ripples
        if(water){
          part(g,black,5.08,.64,z,.11,1.07,.11)
          part(g,blue,5.08,.72,z,.08,.09,4.5)
          part(g,cream,5.08,1.13,z,.15,.13,4.5)
        }else if(i%2===0){
          const x=index===4?9:7.6
          part(g,0x663428,x,1.5,z,.38,3,.36)
          part(g,index===4?0x667323:0x1b7245,x,3.35,z,4,index===4?1.6:4,3.9,ball)
          part(g,index===4?0x98902f:0x61a332,x+.8,4,z-.45,3.4,1.8,3,ball)
        }
        for(let j=0;water&&j<7;j++){
        const seed=i*53+j*17+district
        part(g,j%3?0x62cdc5:0xffd999,7+seed%18,-.675,z+(seed%13)*.29,1+seed%4,.01,.14)
      }
      if(i%2===0){
        const lamp=part(g,black,4.68,2.75,z,.095,5.5,.105)
        lamp.rotation.z=-.035
        part(g,black,4.17,5.66,z,1.36,.095,.1).rotation.z=-.27
        part(g,0xffdc71,3.52,5.81,z,.74,.14,.35)
      }
    }
    for(let k=0;k<4;k++){
      const z=13.5-k*9,idx=district*4+k
      if(index===1){
        // Reflective offices, white vertical fins and planted terraces.
        const height=8+idx%3*3
        part(g,0x296585,-10,height/2,z,7,height,8.35)
        for(let row=1;row<height;row+=2){
          part(g,0x62bbd3,-6.42,row,z,.15,1.56,8.3)
          part(g,cream,-6.31,row+.84,z,.58,.21,8.44)
        }
        for(let j=-4;j<=4;j+=2)part(g,cream,-6.14,height/2,z+j,.54,height+.52,.35)
        part(g,cream,-5.67,2.81,z,2.5,.24,7.85)
        for(const sign of [-1,1]){
          part(g,cream,-5.28,.37,z+3*sign,1.1,.74,2)
          part(g,0x2d9360,-5.28,1,z+3*sign,1.06,1.14,1.9,ball)
        }
        continue
      }
      if(index===2){
        // Warehouses with striped loading bays and port beacons.
        part(g,0x48677c,-10,3.8,z,7,7.6,8.86)
        part(g,0x203645,-6.46,2.5,z,.2,5,7)
        for(let j=-4;j<=4;j++)part(g,0x6f94a4,-6.28,2.35+j*.46,z,.2,.39,6.65)
        for(const side of [-1,1]){
          part(g,0xc45c35,-6.12,3.86,z+side*4.25,.84,7.8,.34)
          part(g,gold,-5.8,1,z+side*3.66,.25,2,.25,cyl)
          part(g,ink,-5.8,1.25,z+side*3.66,.27,.54,.27,cyl)
        }
        part(g,0xffd457,-5.97,5.21,z,1.29,.19,8.21)
        part(g,0xffecba,-6.35,6.55,z,.12,.88,6.7)
        for(let j=-3;j<=3;j++)part(g,ink,-6.22,6.55,z+j,.18,1,.09)
        continue
      }
      if(index===3&&k%2===0){
        part(g,0x9b5434,-12,.22,z,11,1.2,9)
        for(let j=-3;j<=3;j+=3){
          part(g,0x693832,-7,2,z+j,.4,4,.34)
          part(g,0x247244,-7,4.2,z+j,3.5,4.65,3.4,ball)
          part(g,0x67a93d,-7.4,5.34,z+j,3.3,3.78,3,ball)
        }
        continue
      }
      const paint=[
        [0xe37657,0x51b4aa,0xffc345,0xffe0a2,0x6282b2,0xec9976],
        [0xf8e6c6,0xeaf0ed,0x59a6ca,0x8bc5c8],
        [0x8b596d,0xda7431,0x348b98,0xb36848],
        [0xf2bc64,0xbe6344,0xffe5b7,0xdc745d],
        [0xc65d31,0xe59850,0xe6b579,0xae4a32]
      ][index]
      const h=5.9+2.45*((idx*7)%[3,4,2,2,1][index])
      const trim=[coral,blue,0x01815d,0xd78227][idx%4]
      part(g,paint[idx%paint.length],-9,h/2,z,5,h,8.93)
      if(index===4)for(let j=-3;j<=3;j+=2)part(g,0xad4f29,-6.8,h+.48,z+j,.62,1,.65)
      part(g,cream,-9,h,z,5.5,.25,9)
      part(g,black,-6.5,1.52,z,.11,2.8,7.8)
      for(let row=0;row<Math.round((h-3.8)/2.45);row++){
        const y=4.35+row*2.45
        part(g,cream,-6.08,y-.9,z,1,.18,8.6)
        part(g,trim,-5.64,y-.48,z,.12,.72,8.5)
        for(let j=-3;j<=3;j+=2){
          part(g,black,-6.46,y,z+j,.14,1.56,1.14)
          part(g,0x6eacb9,-6.37,y+.24,z+j,.04,.83,.85)
          part(g,cream,-5.64,y-.46,z+j,.15,.85,.12)
        }
      }
      if(index===4){
        for(let j=-3;j<=3;j+=3){
          part(g,0xe7a15e,-6.16,1.77,z+j,1,3.54,.8)
          part(g,cream,-6.16,3.22,z+j,1.12,.27,1)
          part(g,0x266a65,-5.61,4.46,z+j,.12,.9,.9).rotation.x=.785
        }
        for(let j=-2;j<=2;j+=4){
          part(g,0xc26433,-5.4,.61,z+j,1,1.36,1,ball)
          part(g,0xe9aa61,-5.4,1.14,z+j,.71,.24,.71,cyl)
        }
        continue
      }
      for(let j=-4;j<=4;j++){
        const color=j%2?cream:trim
        part(g,color,-5.66,3.03,z+j,1.94,.12,.99).rotation.z=-.27
        part(g,color,-4.75,2.66,z+j,.09,.34,.99)
      }
      // Painted kiosks, crates and stacked produce
      part(g,trim,-5.68,.62,z,1.03,.99,5.8)
      part(g,cream,-5.68,1.14,z,1.21,.13,6)
      for(let j=0;j<6;j++){
        part(g,[0x90ae36,0xe44219,0xfdb324][(j+idx)%3],-5.53,1.35,z-2.43+j*.94,.83,.41,.86)
      }
      if(k%2===0){
        part(g,0x653c36,-4.72,3,z+3.88,.21,6,.22).rotation.z=-.05
        for(let j=0;j<7;j++){
          const angle=j*.898
          const leaf=part(g,j%2?0x126354:0x398842,-4.56+Math.sin(angle),5.76,z+3.88+Math.cos(angle),.65,.12,2.64)
          leaf.rotation.order='YXZ';leaf.rotation.y=angle;leaf.rotation.x=.44
        }
      }
    }
    if(index!==0){
      landmark(g,index,district)
    }else if(district===1){
      // Cable-stayed span. All uprights sit outside playable lanes.
      for(let side of [-1,1]){
        part(g,cream,side*4.38,7,0,.46,14,.64)
        for(let n=1;n<6;n++)for(let dir of [-1,1]){
          const dz=dir*n*3,y=8+n
          part(g,cream,side*4.38,y/2,dz/2,.07,Math.hypot(dz,y),.07).rotation.x=-Math.atan2(dz,y)
        }
      }
      part(g,cream,0,10.5,0,9,.66,.6)
    }else{
      // A moored sailing canoe with a two-colour sail
      const x=10+district*1.7
      part(g,coral,x,-.43,0,1.6,.6,6)
      part(g,gold,x,-.13,0,1.65,.14,6.05)
      part(g,black,x,2.52,0,.075,5.3,.075)
      for(let j=0;j<10;j++){
        const width=2.5-j*.238
        part(g,j<3?coral:cream,x,.64+j*.44,width/2,.065,.45,width)
      }
      for(let j=0;j<12;j++){
        const x=j*.78-4.29,y=5.2+.04*x*x
        part(g,black,x,y,-6,.82,.04,.05).rotation.z=.08*x
        part(g,[gold,coral,emerald,cream][j%4],x,y-.29,-6,.52,.55,.04).rotation.z=.08*x
      }
    }
    batch(g)
  }
  return distance=>{
    blocks.forEach((block,i)=>block.position.z=((distance+78-i*36)%108+108)%108-78)
  }
}

function landmark(g,index,district){
  if(index===1){
    // The white arch and gold dome sit above the boulevard.
    for(const side of [-1,1]){
      part(g,cream,5*side,4.1,0,1.2,8.2,1.6)
      part(g,emerald,5*side,2.4,0,1.23,.55,1.62)
      part(g,cream,4*side,5.75,0,3.6,.64,1.2).rotation.z=-side*.74
      part(g,gold,5*side,8.5,0,.8,1,.8,cyl)
    }
    part(g,cream,0,7,0,10,1.3,1.25)
    part(g,emerald,0,7.56,0,10.6,.2,1.5)
    part(g,cream,13,2,-7,7,4,8)
    part(g,gold,13,4,-7,7,5,7,ball)
    part(g,gold,13,6.6,-7,.14,2,.14)
    for(const z of [-11,-3]){
      part(g,cream,10,4,z,.68,8,.7,cyl)
      part(g,gold,10,8,z,.85,1.2,.9,ball)
    }
  }else if(index===2){
    // Quayside gantry, hoist and stacked cargo.
    const red=0xf34b24
    part(g,0x464151,10,-.1,0,8,.48,36)
    for(const x of [7,11]){
      part(g,red,x,4,0,.58,8,.6)
      part(g,red,x,5,0,.28,7,.28).rotation.z=x===7?-.56:.56
    }
    part(g,red,12,8,0,15,.8,.86)
    part(g,red,8.8,9,0,.44,4,.4)
    part(g,ink,14,9.5,0,11,.13,.14).rotation.z=-.26
    part(g,gold,6.8,7.2,0,1.7,1.4,1.45)
    part(g,ink,6.8,7.4,.74,1.5,.7,.06)
    for(let j=0;j<5;j++){
      const x=8+(j%2)*2.65,z=j<3?10:-10,y=j===2?3.9:1.43
      const color=[0xb8302c,0x25629b,0xffa323,0x018784,0xcf4826][(j+district)%5]
      part(g,color,x,y,z,2.5,2.42,6)
      for(let k=-2;k<=2;k++)part(g,ink,x-1.26,y,z+k,.035,2.26,.08)
    }
    for(const x of [14.5,16.5])part(g,ink,x,6.4,0,.06,3,.06)
    part(g,gold,15.5,4.2,0,3.6,1.68,1.6)
  }else if(index===3){
    // Hillside houses and a rail viaduct.
    for(let j=0;j<4;j++){
      const z=13-j*8,x=11+j%2*4,h=3+j%2*1.6
      part(g,cream,x,h/2,z,4,h,5)
      for(const side of [-1,1]){
        part(g,0xb83f29,x+side*1.15,h+.57,z,2.8,.26,5.5).rotation.z=-side*.46
        part(g,0x276263,x-2.02,h-.95,z+side*1.3,.04,1.1,1.23)
      }
    }
    if(district===1){
      part(g,0x503938,0,5.7,0,22,.8,2.1)
      for(const x of [-5,5])part(g,0x936851,x,2.7,0,.72,5.4,1.9)
      for(let i=-5;i<=5;i++){
        part(g,0x8c4334,i*1.7,6.8,0,.14,2.35,.14).rotation.z=i%2?.84:-.84
      }
      part(g,0x8c4334,0,7.6,0,19,.2,.3)
    }
  }else{
    const clay=0xcf6731
    part(g,clay,13,1.45,0,1,3,36)
    for(let i=-8;i<=8;i++)part(g,clay,13,3.2,i*2,.88,.86,.92)
    if(district!==2){
      for(const side of [-1,1]){
        const x=5.7*side
        part(g,clay,x,4,0,2.6,8,2.6)
        for(const y of [2.4,6.4,7.6])part(g,cream,x,y,0,2.66,.25,2.67)
        for(const dx of [-.9,0,.9])part(g,clay,x+dx,8.34,0,.53,.85,2.6)
        part(g,0x64352c,x,4.6,1.31,.64,1.55,.09)
        part(g,clay,3.7*side,5.46,0,2.6,.68,1.4).rotation.z=-side*.65
      }
      part(g,clay,0,6.65,0,9,1.55,1.42)
      for(let i=-4;i<=4;i++)part(g,i%2?cream:0x593337,i,6.68,.74,.54,.54,.1).rotation.z=.785
    }
  }
}

// Chamfer the corners and taper the upper panels without extra materials.
function coachwork(taper){
  const geo=new T.BoxGeometry(1,1,1,8,2,8),p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const corner=Math.max(0,Math.abs(x)+Math.abs(z)-.87)
    p.setXYZ(i,(x-Math.sign(x)*corner*.38)*(1-taper*(y+.5)),y,
      (z-Math.sign(z)*corner*.38)*(1-taper*(y+.5)))
  }
  geo.computeVertexNormals()
  return geo
}
const hull=coachwork(.025),glass=coachwork(.16)
function getaway(scene,keke){
  const g=node(scene),paint=keke?0xffaf00:0x101827
  const w=keke?1.52:2.08,d=keke?2.36:3.92
  const chrome=0xbfcbd7,rubber=0x10101b,window=0x243b52
  const panel=(c,y,z,width,height,length,geo=hull)=>part(g,c,0,y,z,width,height,length,geo)
  panel(rubber,.35,-d*.46,w-.18,.23,d*.88)
  panel(paint,.76,-d*.5,w,.85,d)
  panel(keke?0xde6506:0x394659,1.12,-d*.5,w+.02,.055,d+.025)
  panel(rubber,.36,.025,w+.035,.2,.17)
  panel(chrome,.415,.105,w-.07,.048,.045)
  panel(0x111627,.63,.036,.69,.27,.078)
  if(keke){
    // Curved vinyl canopy, split rear curtain, side openings and mesh vents.
    panel(0x211c28,1.49,-.13,1.48,.68,.26)
    panel(window,1.54,.009,1.08,.36,.022)
    panel(0x678094,1.685,.026,1.01,.026,.015)
    panel(rubber,1.84,-1.03,1.59,.23,2.18,glass)
    panel(0x454052,1.975,-1.04,1.32,.07,1.84)
    panel(gold,1.75,-1.04,1.6,.035,2.2)
    panel(window,1.4,-1.98,1.31,.72,.07).rotation.x=.29
    panel(rubber,1.01,-.63,1.32,.32,.29)
    for(let i=0;i<4;i++)panel(ink,.83+i*.066,.017,.83,.035,.038)
    panel(emerald,.495,.026,1.44,.053,.04)
    panel(gold,.73,-2.36,.71,.64,.34,glass)
    part(g,rubber,0,.313,-2.38,.63,.19,.63,cyl).rotation.z=Math.PI/2
  }else{
    panel(window,1.46,-1.52,2,.69,2.98,glass)
    panel(paint,1.826,-1.54,1.8,.13,2.69)
    panel(paint,1.795,-.21,1.88,.085,.38)
    panel(0xff251a,1.76,-.003,.85,.047,.03)
    panel(0x57738b,1.64,-.099,1.59,.034,.027)
    panel(chrome,.944,.036,1.74,.052,.059)
    panel(0x990c24,1.037,.041,1.69,.048,.056)
    part(g,chrome,0,1.04,.087,.134,.134,.042,cyl).rotation.x=1.57
    part(g,ink,.2,1.28,-.027,.69,.032,.035).rotation.z=.15
    panel(rubber,1.925,-.63,1.25,.1,.33)
  }
  for(const s of [-1,1]){
    for(const z of keke?[-.51]:[-.68,-3.18]){
      const x=s*(w/2-.046),r=keke?.292:.37
      for(const [offset,c,size] of [[0,rubber,2*r],[.03,chrome,r*1.35],[.045,ink,r],[.06,chrome,r*.42]])
        part(g,c,x+s*offset,r,z,size,.254,size,cyl).rotation.z=Math.PI/2
      part(g,rubber,x,.24,z+r,.245,.37,.045)
    }
    const edge=s*w*.398
    if(keke){
      for(const z of [-.32,-1.87])part(g,chrome,s*.674,1.46,z,.058,.66,.058)
      part(g,ink,s*.735,1.47,-.28,.09,.65,.41)
      part(g,rubber,s*.74,1.49,-1.82,.05,.38,.05).rotation.z=s*.74
      part(g,ink,s*.866,1.62,-1.82,.18,.16,.09,ball)
      part(g,rubber,edge,.809,.031,.2,.46,.085)
      for(const [i,c] of [cream,0xff1a19,0xff8200].entries())
        part(g,c,edge,.674+i*.134,.081,.153,.104,.035)
    }else{
      part(g,paint,s*.874,1.474,-.14,.152,.713,.15).rotation.z=s*.18
      part(g,chrome,s*.724,1.925,-1.51,.075,.09,2.38)
      for(const z of [-1.17,-2.02])part(g,paint,s*.929,1.45,z,.089,.64,.117).rotation.z=s*.22
      for(const z of [-.84,-2.19])part(g,chrome,s*1.022,1.01,z,.039,.045,.268)
      part(g,paint,s*1.092,1.34,-2.61,.334,.14,.18,ball)
      part(g,rubber,edge,.965,.042,.32,.39,.09)
      for(const y of [.874,1.07])part(g,0xff1925,edge,y,.099,.302,.073,.03)
      part(g,0xff3926,s*.944,.977,.097,.072,.235,.03)
      part(g,cream,edge,.975,.091,.156,.036,.025)
      part(g,chrome,s*.662,.233,.068,.254,.103,.15)
      part(g,rubber,s*.662,.233,.148,.207,.066,.025)
    }
  }
  batch(g)
  const shade=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x120e22,transparent:true,opacity:.57,depthWrite:false}))
  shade.rotation.x=-Math.PI/2;shade.position.set(0,.035,-d*.48);shade.scale.set(w*.72,d*.61,1);g.add(shade)
  const plate=document.createElement('canvas');plate.width=256;plate.height=80
  const ctx=plate.getContext('2d')
  ctx.fillStyle='#fffae2';ctx.fillRect(0,0,256,80)
  ctx.fillStyle='#046043';ctx.textAlign='center';ctx.font='bold 20px Arial';ctx.fillText('L A G O S',128,21)
  ctx.fillStyle='#132843';ctx.font='900 52px Arial';ctx.fillText(keke?'EKO  03':'VIP  001',128,69)
  const map=new T.CanvasTexture(plate);map.colorSpace=T.SRGBColorSpace
  const tag=new T.Mesh(new T.PlaneGeometry(.61,.2),new T.MeshBasicMaterial({map}))
  tag.position.set(0,.63,.08);g.add(tag)
  if(!keke)for(const side of [-1,1]){
    const color=side<0?0xff1736:0x007aff
    const light=new T.Mesh(box,new T.MeshLambertMaterial({color,emissive:color}))
    light.name='beacon';light.position.set(side*.31,2.039,-.63);light.scale.set(.57,.135,.285);g.add(light)
  }
  return g
}
