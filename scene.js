import * as T from './three.module.min.js'
import {actor} from './actors.js'
import {grabTime} from './sim.js'
const gap=6.6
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
export async function build(canvas){
  const face=await new T.TextureLoader().loadAsync('/turnaround.png')
  face.colorSpace=T.SRGBColorSpace
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,1,.1,95)
  scene.background=new T.Color(0xffd49a);scene.fog=new T.Fog(0xffc285,12,56)
  const sky=new T.Mesh(new T.SphereGeometry(77,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
    fragmentShader:`varying vec3 dir;void main(){
      vec3 n=normalize(dir);float r=distance(n,normalize(vec3(-.085,.129,-1.)));
      vec3 c=mix(vec3(1.,.61,.242),vec3(.99,.225,.065),smoothstep(.0,.32,n.y));
      c=mix(c,vec3(.14,.27,.54),smoothstep(.25,.78,n.y));
      c+=vec3(.6,.41,.13)*exp(-r*6.);
      c=mix(c,vec3(1.,1.,.78),1.-smoothstep(.066,.069,r));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`}))
  scene.add(sky)
  scene.add(new T.HemisphereLight(0xfff4e3,0xffc4ac,1.95))
  const sun=new T.DirectionalLight(0xffedcc,2.12);sun.position.set(-5,9,4);scene.add(sun)
  const city=street(scene),boss=actor(scene,0,face)
  const runners=[1,2,3,4].map(i=>actor(scene,i,face))
  const cast=[boss,...runners]
  let pool={},counts={}
  const bill=document.createElement('canvas')
  bill.width=128;bill.height=64
  const pen=bill.getContext('2d')
  pen.fillStyle='#85ec8a';pen.fillRect(0,0,128,64)
  pen.lineWidth=5;pen.strokeStyle=pen.fillStyle='#0c623d';pen.strokeRect(5,5,118,54)
  pen.font='900 48px Arial';pen.textAlign='center';pen.fillText('₦',64,49)
  for(const x of [22,106]){pen.beginPath();pen.arc(x,32,8,0,Math.PI*2);pen.fill()}
  const noteMap=new T.CanvasTexture(bill);noteMap.colorSpace=T.SRGBColorSpace
  const paper=new T.PlaneGeometry(.42,.21),paperMat=new T.MeshBasicMaterial({map:noteMap,side:T.DoubleSide})
  const notes=new T.InstancedMesh(paper,paperMat,144)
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
      const count=Math.ceil(hit.gross*.7)+2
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
        piece.rotation.set(.49*Math.sin(q+9*a),.84*Math.sin(q+6*a),q+a*5)
        piece.updateMatrix()
        notes.setMatrixAt(notes.count++,piece.matrix)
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
  const puff=new T.Object3D()
  dust.frustumCulled=false;scene.add(dust)
  function footfalls(x,z,t,slot){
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
      const g=node(scene);item(g,type)
      if(!flying&&!['Bus','Fence'].includes(type))g.add(new T.Mesh(ring,glow))
      a[i]=g
    }
    a[i].visible=true;return a[i]
  }
  let slim=false,quality=1,samples=0,seconds=0,gameFov
  function resize(){
    camera.aspect=innerWidth/innerHeight;slim=camera.aspect<.9
    gameFov=slim?Math.min(96,55/camera.aspect):56;camera.fov=gameFov;camera.updateProjectionMatrix()
    renderer.setPixelRatio(quality*Math.min(devicePixelRatio,1.35,Math.sqrt(1500000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
  }
  resize();addEventListener('resize',resize)
  let bx=0,cx=0,previousTime=0
  const signs=['YABA MARKET','EKO EXPRESS','SUYA SPOT','LAGOS ISLAND']
  const boards=signs.map((text,i)=>{
    const surface=document.createElement('canvas')
    surface.width=512;surface.height=112
    const ctx=surface.getContext('2d')
    ctx.fillStyle=i%2?'#005348':'#9d2834';ctx.fillRect(0,0,512,112)
    ctx.strokeStyle=ctx.fillStyle='#fff4c9';ctx.lineWidth=5;ctx.strokeRect(6,6,500,100)
    ctx.font='900 57px sans-serif';ctx.textAlign='center';ctx.fillText(text,256,78,466)
    const map=new T.CanvasTexture(surface);map.colorSpace=T.SRGBColorSpace
    const board=new T.Mesh(new T.PlaneGeometry(3.35,.74),new T.MeshBasicMaterial({map}))
    board.position.set(i%2?-6:6,3.8,0);board.rotation.y=i%2?.54:-.54;scene.add(board)
    return board
  })
  const positions=new Map()
  function roadView(d){
    dust.count=0
    city.position.z=(d%36+36)%36
    boards.forEach((b,i)=>b.position.z=((d+18*i)%72+72)%72-63)
    for(let a of Object.values(pool))for(let g of a)g.visible=false
    counts={}
    cast.forEach(r=>r.g.visible=false)
    camera.up.set(0,1,0)
  }
  function preview(i,t,angle,hit){
    roadView(t*7)
    if(camera.fov!==50){camera.fov=50;camera.updateProjectionMatrix()}
    const r=cast[i]
    r.g.visible=true
    const [kick,greed,yell]=reaction(hit,t)
    r.pose(0,0,t,0,0,0,0,kick,0,false,greed,yell)
    const range=Math.max(i===0?4.85:3.86,(i===0?2.89:1.75)/camera.aspect)
    const focus=i===0?1.38:1.04
    camera.position.set(Math.sin(angle)*range,focus+.25,-Math.cos(angle)*range)
    camera.lookAt(0,focus,0)
    const spot=scatter(hit?[hit]:[],t,true)
    renderer.render(scene,camera)
    return spot
  }
  function draw(s,road,id,t,d,elapsed,selected){
    if(camera.fov!==gameFov){camera.fov=gameFov;camera.updateProjectionMatrix()}
    if(elapsed>0){
      samples++;seconds+=elapsed
      if(seconds>1.5){
        const rate=samples/seconds,old=quality
        if(rate<42)quality=Math.max(.55,quality-.15)
        else if(rate>57)quality=Math.min(1,quality+.05)
        if(quality!==old)resize()
        samples=seconds=0
      }
    }
    if(t<previousTime-.5){positions.clear();origins.clear();cx=bx=0}
    previousTime=t
    roadView(t<0?t*9:d)
    let me=s.players.find(p=>p.id===id),ease=1-Math.exp(-elapsed*12)
    cx+=(me.x*1.14-cx)*ease
    bx+=(s.boss*2.5-bx)*ease
    const intro=T.MathUtils.smoothstep(t,-1.72,-.09),angle=.29*(t+2.6)*(1-intro)+Math.PI*intro
    const range=T.MathUtils.lerp(slim?1.53:1.87,slim?6.25:5.15,intro)
    const roll=(me.x*1.14-cx)*.044
    camera.up.set(roll,1,0)
    camera.position.set(cx+Math.sin(angle)*range,T.MathUtils.lerp(1.92,slim?4.2:3.48,intro)+Math.sin(intro*Math.PI)*1.13+.018*Math.sin(t*26),
      -gap*(1-intro)-Math.cos(angle)*range)
    camera.lookAt(cx*.26,1.94-.96*intro,-gap+intro*1.2)
    const obstacle=road.find(o=>Math.abs(o.d-d-gap)<4.2&&Math.abs(o.lane*2.5-bx)<1.45&&['Bus','Fence'].includes(o.type))
    boss.g.visible=true
    for(let o of road){
      let z=d-o.d
      if(t<-.5||z< -57||z>5||z>0&&o.type!=='Bus'&&o.type!=='Fence'||z>0&&o.type==='Bus'&&Math.abs(o.lane-me.x)<.65)continue
      const g=fetchItem(o.type),pickup=o.type!=='Bus'&&o.type!=='Fence'
      g.position.set(o.lane*2.5,pickup?1.06+.14*Math.sin(t*5+o.d):0,z)
      if(pickup)g.rotation.y=.55*Math.sin(t*4)
    }
    const result=s.drops.at(-1)
    const solo=s.players.length===1
    const playerIndex=solo?selected:id-1
    for(let p of s.players){
      let r=runners[solo?playerIndex:p.id-1],own=p===me
      r.g.visible=true
      const x=positions.get(p.id)??p.x
      const smooth=x+(p.x-x)*(1-Math.exp(-elapsed*28))
      positions.set(p.id,smooth)
      const rx=smooth*2.5+(own?0:(p.id%2?-1:1)),rz=own?0:.45+(p.id%3)*.51
      const spit=p.shot?.type==='Spit'
      r.pose(rx,rz,t,p.jump,p.stun,p.shot?t-p.shot.t:0,
        T.MathUtils.clamp((smooth-p.lane)*1.5,-1,1),0,0,spit)
      if(own&&!p.jump)footfalls(rx,rz,t,dust.count/6)
      if(p.shot&&t-p.shot.t>.098){
        let a=Math.min(1,(t-p.shot.t-.098)/.262),g=fetchItem(p.shot.type,true)
        const height=1.7+1.27*Math.sin(Math.PI*p.jump/.79)
        g.position.set((rx+(spit?0:.36))*(1-a)+(p.shot.amount?bx:p.shot.x*2.5)*a,
          height*(1-a)+1.55*a+(spit?1:4)*a*(1-a),(rz-.48)*(1-a)-gap*a)
        g.scale.setScalar(spit?.28:.65)
        g.rotation.x=a*10
      }
    }
    const [recoil,greed,yell]=reaction(result,t)
    const look=t>0?Math.max(yell*.91,Math.pow(Math.max(0,Math.sin(t*1.4)),10))*(1-greed):0
    boss.pose(bx,-gap,t,obstacle ? .395+(obstacle.d-d-gap)*.088 : 0,0,0,(bx-s.boss*2.5)*.24,recoil,look,false,greed,yell)
    if(!obstacle)footfalls(bx,-gap,t,dust.count/6)
    if(obstacle?.type==='Bus')boss.g.position.y=1.6*Math.sin(Math.PI*(obstacle.d-d-gap+4.2)/8.4)
    if(solo){
      for(let i=1;i<=2;i++){
        const other=runners[(playerIndex+i)%4]
        other.g.visible=true
        other.pose(cx+(i===1?-1:1)*((slim?1.86:2.36)+Math.sin(t*1.5)*.12),1.29+i*.2,t,0,0,0)
      }
    }
    const spot=scatter(s.drops,t)
    renderer.render(scene,camera)
    return spot
  }
  draw.preview=preview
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
function street(scene){
  let g=node(scene)
  part(g,0x535063,0,-.12,-36,8,.22,112)
  for(let i=0;i<24;i++)for(let side of [-1,1]){
    let z=-i*4.5+12
    part(g,cream,1.25*side,.005,z,.092,.01,2.1)
    part(g,0xb88967,side*6.4,.08,z,4.9,.18,4.51)
    for(let j=0;j<4;j++)part(g,j%2?ink:gold,side*4,.135,z+j*1.125,.32,.28,1.13)
    if(i%2)continue
    let x=side*9.5,h=4+((i%8*37+side*7+9)%11)
    let paint=[0xffb662,0xed7241,0x53b299,0xffdb94,0x83a6bf][(i%8+5+side)%5]
    part(g,paint,x,h/2,z,5,h,8.85)
    part(g,0x8b4637,x,h,z,5.3,.28,9)
    part(g,0x453440,side*6.96,1.47,z,.16,2.8,6)
    for(let j=-3;j<=3;j++){
      part(g,j%2?cream:(i%4?0xf04736:emerald),side*6.24,2.95,z+j,1.9,.24,1).rotation.z=side*.19
      if(j%2)for(let y=4;y<h-.5;y+=2.5)part(g,0x304550,side*6.97,y,z+j,.11,1.25,1.25)
    }
    part(g,0x875332,side*5.7,.67,z,1.2,1,3)
    for(let k=0;k<8;k++)part(g,k%2?0xf94718:0x9ec639,side*(5.4+k%2*.5),1.25,z-1.1+k*.32,.5,.5,.5,ball)
    if(i%4){
      part(g,0x5c392a,side*5,3.4,z+3,.27,6.8,.27,cyl)
      for(let l=0;l<8;l++){
        let a=l*.785
        let leaf=part(g,l%2?0x117147:0x409b3a,side*5+Math.sin(a),6.6,z+3+Math.cos(a),.92,.34,3,ball)
        leaf.rotation.order='YXZ';leaf.rotation.y=a;leaf.rotation.x=.39
      }
    }else{
      part(g,ink,side*4.7,3.65,z+3,.14,7.3,.14)
      part(g,ink,side*4.7,7,z+3,1.4,.14,.15)
      for(let dx of [-.5,.5])part(g,ink,side*4.7+dx,7,z,.033,.033,18.1)
      if(side>0)bus(node(g,5.5,.15,z-3))
    }
  }
  batch(g)
  return g
}

