import * as T from './three.module.min.js'

// One rigid-skin matrix palette per actor. All clothing, trim and accessories
// share the two passes for ink and colour, regardless of the number of pieces.
const vertexShader=`
  attribute float joint;
  attribute vec3 printUV;
  attribute float cloth;
  uniform mat4 bones[28];
  uniform float phase, outline;
  varying vec3 vPaint, vN, vPrint;
  void main(){
    mat4 skin=bones[int(joint)];
    vec3 p=position;
    if(cloth>0.){
    p.x+=cloth*.068*sin(phase+p.y*5.);
    float front=smoothstep(.04,.31,-position.z);
    float knee=smoothstep(-.4,.74,sin(phase)*sign(position.x));
    p.y+=cloth*(.105+.052*sin(2.*phase+p.x*8.)+.033*cos(p.z*18.+phase)+front*knee*.094);
    p.z+=cloth*mix(.165+.09*cos(phase+p.x*6.),-.28-.18*knee,front)
       -min(1.,cloth*3.)*front*(1.-cloth)*.23;
    }
    vec4 world=skin*vec4(p,1.);
    vec3 n=normalize(mat3(skin)*normal);
    vec4 view=viewMatrix*world;
    float width=clamp(-view.z*.00175,.004,.015);
    view.xyz+=mat3(viewMatrix)*n*width*outline;
    gl_Position=projectionMatrix*view;
    vPaint=color; vN=n; vPrint=printUV;
  }`
const fragmentShader=`
  uniform sampler2D face;
  uniform sampler2D kit;
  uniform float outline;
  varying vec3 vPaint,vN,vPrint;
  void main(){
    if(outline>.5){
      gl_FragColor=vec4(.009,.005,.017,1.);
      #include <colorspace_fragment>
      return;
    }
    vec3 n=normalize(vN);
    float d=dot(n,normalize(vec3(-.6,.79,.48)));
    vec3 shade=mix(vec3(.39,.39,.59),vec3(.69,.66,.77),smoothstep(-.32,-.28,d));
    shade=mix(shade,vec3(1.,.96,.89),smoothstep(.17,.22,d));
    shade+=vec3(.21,.17,.12)*smoothstep(.73,.79,d);
    vec3 color=vPaint*shade;
    if(vPrint.z>2.5){
      vec4 mark=texture2D(kit,vPrint.xy);
      color=mix(color,mark.rgb*shade,mark.a*smoothstep(3.,3.18,vPrint.z));
    }else if(vPrint.z>1.5){
      vec4 mark=texture2D(kit,vPrint.xy);
      color=mix(color,mark.rgb*shade,mark.a);
    }else if(vPrint.z>.001){
      color=mix(color,texture2D(face,vPrint.xy).rgb,vPrint.z);
    }
    float rim=1.-abs((mat3(viewMatrix)*n).z);
    color+=smoothstep(.68,.96,rim)*vec3(.59,.26,.055)*max(0.,dot(n,vec3(-.75,.65,0.)));
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }`
const tau=Math.PI*2, sin=Math.sin,cos=Math.cos
const white=0xfff9e9,ink=0x171628,hair=0x211522,brass=0xffc458,robe=0xeeeefe,trim=0x898ccb
const skinTones=[0x8e462c,0x713720,0x9d5031,0x542a24,0xa75231]
const kits=[robe,0xffbc08,0x06cebb,0xfa354a,0x9256ff]
const accents=[trim,0x005742,0x142344,0x531d38,0x25183e]
const names=['','EKO','ZEE','TUNDE','AMARA']
const numbers=['','07','11','23','09']
let atlas
function lettering(){
  if(atlas)return atlas
  let c=document.createElement('canvas');c.width=1024;c.height=512
  let ctx=c.getContext('2d');ctx.textAlign='center'
  for(let i=0;i<4;i++){
    const x=128+i*256
    ctx.save()
    ctx.beginPath();ctx.rect(x-128,0,256,274);ctx.clip()
    ctx.strokeStyle=['#005742','#142344','#531d38','#25183e'][i]
    ctx.lineWidth=7;ctx.lineJoin='round'
    ctx.globalAlpha=.35
    for(const side of [-1,1])for(let n=0;n<6;n++){
      ctx.beginPath();ctx.moveTo(x+side*128,58+n*40)
      ctx.lineTo(x+side*84,82+n*40);ctx.lineTo(x+side*128,106+n*40);ctx.stroke()
    }
    ctx.globalAlpha=1
    ctx.fillStyle=i? '#fff6db':'#102941'
    ctx.font='900 48px Arial';ctx.fillText(names[i+1],128+i*256,55,240)
    ctx.font='italic 900 228px Arial';ctx.strokeText(numbers[i+1],x,264,218);ctx.fillText(numbers[i+1],x,264,218);ctx.restore()
  }
  ctx.fillStyle='#45211a';ctx.font='900 208px Arial';ctx.fillText('₦',128,487)
  atlas=new T.CanvasTexture(c);atlas.colorSpace=T.SRGBColorSpace
  return atlas
}
const sphere=new T.SphereGeometry(1,12,8),block=new T.BoxGeometry(1,1,1)
const vec=new T.Vector3(),rot=new T.Euler(),mx=new T.Matrix4(),col=new T.Color()
function rig(parent,face){
  const g=new T.Group();parent.add(g)
  const bones=[],pos=[],normal=[],paint=[],joint=[],texture=[],cloth=[],indices=[]
  function bone(p,x=0,y=0,z=0){
    const b=new T.Object3D();b.position.set(x,y,z);p.add(b)
    b.index=bones.length;bones.push(b);return b
  }
  function geometry(b,c,geo,sx=1,sy=1,sz=1,x=0,y=0,z=0,rx=0,ry=0,rz=0,print=null,flutter=false){
    const k=pos.length/3, a=geo.attributes
    mx.makeRotationFromEuler(rot.set(rx,ry,rz))
    col.setHex(c)
    for(let i=0;i<a.position.count;i++){
      vec.fromBufferAttribute(a.position,i);vec.set(vec.x*sx,vec.y*sy,vec.z*sz).applyMatrix4(mx)
      const X=vec.x+x,Y=vec.y+y,Z=vec.z+z
      pos.push(X,Y,Z)
      vec.fromBufferAttribute(a.normal,i);vec.set(vec.x/sx,vec.y/sy,vec.z/sz).normalize().applyMatrix4(mx)
      normal.push(vec.x,vec.y,vec.z);paint.push(col.r,col.g,col.b)
      joint.push(b.index)
      if(print)texture.push(...print(X,Y,Z));else texture.push(0,0,0)
      cloth.push(flutter?Math.max(0,-Y*1.95):0)
    }
    for(const i of geo.index.array)indices.push(i+k)
  }
  function oval(b,c,x,y,z,w,h,d,...angle){geometry(b,c,sphere,w,h,d,x,y,z,...angle)}
  function box(b,c,x,y,z,w,h,d,...angle){geometry(b,c,block,w,h,d,x,y,z,...angle)}
  // Horizontal cross-sections, specified from hem to collar. Each row
  // holds height, radii, centre offsets and the depth of the fabric folds.
  function loft(b,c,rows,count=16,print=null,flutter=false,sculpt=null){
    const coords=[],faces=[]
    rows.forEach(([y,w,d,z=0,x=0,f=0],j)=>{
      for(let i=0;i<count;i++){
        const a=tau*i/count,r=1+f*(sin(10*a+.7*y)+.45*sin(17*a-y))
        const v=[x+w*r*sin(a),y,z+d*r*cos(a)]
        if(sculpt)sculpt(v,a)
        coords.push(...v)
        const n=j*count+i,m=j*count+(i+1)%count
        if(j)faces.push(n-count,m-count,n,m-count,m,n)
      }
    })
    const geo=new T.BufferGeometry()
    geo.setIndex(faces);geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    geo.computeVertexNormals()
    geometry(b,c,geo,1,1,1,0,0,0,0,0,0,print,flutter)
    geo.dispose()
  }
  function cord(b,c,points,r){
    const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
    const geo=new T.TubeGeometry(path,Math.max(5,points.length*2),r,6,false)
    geometry(b,c,geo);geo.dispose()
  }
  function finish(){
    let mesh=new T.BufferGeometry()
    for(const [name,data,size] of [['position',pos,3],['normal',normal,3],['color',paint,3],['joint',joint,1],['printUV',texture,3],['cloth',cloth,1]])
      mesh.setAttribute(name,new T.Float32BufferAttribute(data,size))
    mesh.setIndex(indices)
    const palette=Array.from({length:28},(_,i)=>bones[i]?.matrixWorld??new T.Matrix4())
    const uniforms={bones:{value:palette},face:{value:face},phase:{value:0},kit:{value:lettering()}}
    for(let outline of [0,1]){
      const mat=new T.ShaderMaterial({vertexShader,fragmentShader,vertexColors:true,
        uniforms:{...uniforms,outline:{value:outline}},side:outline?T.BackSide:T.FrontSide})
      const o=new T.Mesh(mesh,mat);o.frustumCulled=false;g.add(o)
      if(outline)ribbon=o
    }
    return uniforms.phase
  }
  let ribbon
  return {g,bone,oval,box,loft,cord,finish,setInk(on){ribbon.visible=on}}
}

function chiefHead(r,head,skin){
  const {oval,loft,cord}=r
  // Project the supplied turnaround's close-up onto a contoured face.
  const projection=(x,y,z)=>{
    const jaw=T.MathUtils.smoothstep(-y,.025,.27)
    const width=.218-.097*jaw
    const fade=(1-T.MathUtils.smoothstep(Math.abs(x),width-.048,width+.008))*T.MathUtils.smoothstep(-z,.04,.16)
    return [(1190-x*650)/1536,1-(370-y*651)/1024,fade]
  }
  loft(head,skin,[[-.309,.01,.01,-.11],[-.296,.115,.115,-.094],[-.25,.182,.183,-.058],
    [-.18,.225,.238,-.028],[-.127,.247,.251,-.018],[-.08,.258,.262,-.008],[-.034,.261,.266],
    [0,.266,.262],[.044,.269,.267],[.09,.269,.268],[.151,.268,.268],[.226,.27,.273],[.32,.23,.22],[.36,.002,.002]],48,projection,false,
    v=>{if(v[2]<0)v[2]-=.079*Math.exp(-((v[0]/.059)**2)-((v[1]-.008)/.068)**2)})
  oval(head,0x423039,0,.117,.077,.267,.218,.221)
  for(const s of [-1,1]){
    oval(head,skin,s*.263,.005,.004,.06,.098,.049,0,0,-s*.2)
    oval(head,0x5a2825,s*.279,.008,-.03,.032,.066,.025)
    const rim=Array.from({length:25},(_,i)=>{
      const x=s*.112+.09*cos(i*tau/24)
      return [x,.119+.084*sin(i*tau/24),-.309+.88*x*x]
    })
    cord(head,0x361925,rim,.011);cord(head,brass,rim.map(([x,y,z])=>[x,y+.004,z-.006]),.005)
    cord(head,brass,[[s*.2,.125,-.27],[s*.276,.12,-.16],[s*.279,.086,.029]],.009)
  }
  cord(head,brass,[[-.026,.127,-.307],[0,.144,-.318],[.026,.127,-.307]],.009)
  const cap=r.bone(head,0,.255,0);cap.rotation.z=.048
  loft(cap,0xa20e35,[[-.03,.292,.304],[.17,.303,.32],[.225,.295,.324]],40)
  for(let y of [-.03,.185])loft(cap,brass,[[y,.304,.323],[y+.011,.305,.324]],40)
  loft(cap,0xbd123a,[[.168,.317,.333],[.20,.346,.34,0,-.013,.018],[.255,.32,.28,.01,-.043,.036],
    [.293,.25,.255,.015,-.061,.054],[.38,.134,.138,0,-.097],[.407,.002,.002,0,-.11]],40)
  for(let j=0;j<6;j++){
    const a=j*tau/6
    const path=[[-.34,.105],[-.29,.135],[-.19,.137],[-.08,.089],[.09,.088],[.19,.133],[.29,.137],[.34,.107],[.28,.064],[.17,.06],[0,.112],[-.17,.06],[-.28,.062],[-.34,.105]]
    cord(cap,0xffce84,path.map(([u,y])=>[.306*sin(a+u),y,.322*cos(a+u)]),.014)
  }
  return cap
}

function runnerHead(r,head,skin,id){
  const {oval,loft,cord}=r
  loft(head,skin,[[-.209,.011,.01,-.082],[-.188,.095,.089,-.077],[-.114,.149,.143,-.04],
    [-.03,.168,.184,-.011],[.1,.176,.196],[.19,.13,.14],[.22,.01,.01]],20)
  for(let s of [-1,1]){
    oval(head,skin,.165*s,-.013,0,.042,.063,.029)
    oval(head,white,.072*s,.009,-.178,.047,.025,.014,0,-s*.3)
    oval(head,ink,.07*s,.009,-.19,.019,.023,.009)
    oval(head,white,.07*s-.006,.017,-.199,.005,.006,.003)
    oval(head,hair,.076*s,.047,-.177,.06,.012,.013,0,-s*.31,s*.21)
    if(id!==3)oval(head,brass,.177*s,-.064,-.012,.013,.017,.013)
  }
  oval(head,skin,0,-.045,-.192,.042,.04,.034)
  oval(head,0x431e25,0,-.113,-.177,.065,.016,.009)
  oval(head,0xb26250,0,-.134,-.166,.046,.009,.012)
  oval(head,hair,0,.103,.043,.188,.18,.181)
  oval(head,hair,0,.056,.112,.166,.152,.108)
  if(id===1){
    // Twists with gold cuffs and a green sweatband
    loft(head,0x00744b,[[.068,.192,.224,.011],[.125,.201,.232,.012]],24)
    loft(head,white,[[.084,.197,.229,.011],[.094,.199,.23,.012]],24)
    for(let i=0;i<17;i++){
      const a=i*tau/17,x=sin(a),z=cos(a)
      cord(head,hair,[[x*.07,.23,z*.08],[x*.16,.273+.024*sin(i*7),z*.177],
        [x*.208,.203,z*.209],[x*.22,.143+.045*cos(i*3),z*.227]],.039)
      oval(head,i%4===0?brass:hair,x*.22,.143+.045*cos(i*3),z*.227,.04,.034,.04)
    }
    for(let i=0;i<8;i++)oval(head,hair,.086*sin(i),.284,.086*cos(i),.064,.065,.067)
  }else if(id===2){
    for(let s of [-1,1]){
      oval(head,0xf26926,s*.131,.227,.017,.115,.08,.113)
      for(let j=0;j<10;j++)oval(head,hair,s*.185+.084*sin(j*2.4),.305+.067*cos(j*2.4),.032+.067*sin(j*4),.1,.104,.11)
      cord(head,brass,Array.from({length:15},(_,j)=>[s*(.196+.046*sin(tau*j/14)),-.115+.063*cos(tau*j/14),-.009]),.009)
    }
  }else if(id===3){
    loft(head,0xdd1832,[[.081,.21,.23],[.17,.205,.226],[.25,.17,.178],[.282,.088,.09],[.29,.001,.001]],24)
    oval(head,0xaf1332,0,.092,.218,.204,.023,.167,.11)
    oval(head,creamColor,0,.29,0,.029,.017,.028)
    oval(head,0x301c21,0,-.158,-.081,.122,.075,.096)
  }else{
    for(let i=0;i<12;i++){
      let a=(i-5.5)*.371
      cord(head,0x38212a,[[.067*sin(a),.25,.07*cos(a)],[.188*sin(a),.141,.215*cos(a)],[.202*sin(a),-.15,.216*cos(a)+.045]],.029)
      oval(head,brass,.202*sin(a),-.143,.216*cos(a)+.045,.032,.024,.032)
    }
    oval(head,hair,0,.293,.077,.14,.146,.148)
    oval(head,brass,0,.211,.075,.127,.034,.125)
  }
}
const creamColor=0xfff0ce

function agbada(r,torso){
  const {loft,cord,oval,box,bone}=r
  loft(torso,robe,[[-.48,.61,.41,.026,0,.063],[-.45,.608,.409,.026,0,.061],[-.22,.562,.385,.017,0,.055],
    [.09,.494,.348,0,0,.045],[.38,.483,.329,0,0,.035],[.538,.458,.27,0,0,.029],[.606,.32,.222],[.631,.164,.174]],64,null,true)
  loft(torso,trim,[[-.483,.612,.412,.026,0,.063],[-.467,.612,.412,.026,0,.063]],64,null,true)
  for(const s of [-1,1]){
    for(const z of [-1,1]){
      for(let offset of [0,.027]){
        cord(torso,trim,[[s*(.21+offset),.601,z*.171],[s*(.235+offset),.455,z*.289],[s*(.238+offset),.217,z*.316],[s*(.25+offset),.015,z*.339]],.007)
      }
    }
    cord(torso,trim,[[s*.14,.623,-.119],[s*.094,.492,-.299],[0,.39,-.341]],.01)
  }
  box(torso,trim,0,.244,-.346,.233,.267,.009)
  for(let i=0;i<7;i++)for(let j=0;j<8;j++)
    box(torso,robe,(i-3)*.031,.137+j*.031,-.355,.018,.018,.01,0,0,.785)
  const sack=bone(torso,.65,.245,.164)
  cord(torso,0x714124,[[.354,.56,-.11],[.424,.608,.01],[.553,.56,.149],[.662,.517,.194]],.041)
  loft(sack,0xf1ba61,[[-.422,.02,.02],[-.398,.238,.185],[-.322,.323,.258],[-.15,.366,.309],
    [.015,.33,.287],[.167,.25,.23],[.34,.097,.099,0,0,.09],[.39,.098,.1],[.51,.19,.176,0,0,.117],[.52,.001,.001]],40,
    (x,y,z)=>[T.MathUtils.clamp(.125+(z<0?-x:x)*.49,.004,.246),T.MathUtils.clamp(.22+(y+.106)*.94,.008,.423),3+Math.abs(z)])
  for(let y of [.338,.369])oval(sack,0x743c1c,0,y,0,.129,.033,.125)
  for(let i=-1;i<=1;i++){
    box(sack,0x268953,i*.092,.529,.01,.114,.19,.063,.24,0,-i*.45)
    box(sack,0xffdb83,i*.092,.535,.01,.12,.036,.069,.24,0,-i*.45)
  }
  return sack
}
function jersey(r,torso,id){
  const {loft,cord}=r,c=kits[id],accent=accents[id]
  const waist=id%2?.226:.189
  const rows=[[-.081,.252,.183],[.015,.247,.171],[.066,.257,.187,0,0,.033],[.164,waist,.155],
    [.28,.252,.177],[.404,.298,.188],[.51,.316,.168],[.568,.25,.133],[.597,.136,.128]]
  loft(torso,c,rows,32,(x,y,z)=>z>.04?[
    (id-1+T.MathUtils.clamp(.5+x*2.23,.006,.994))/4,T.MathUtils.clamp(.46+(y-.077)*1.23,.456,.997),2]:[0,0,0])
  loft(torso,accent,[[-.088,.256,.187],[-.044,.253,.183]])
  loft(torso,white,[[-.049,.254,.185],[-.031,.254,.184]])
  loft(torso,accent,[[.56,.176,.145],[.612,.127,.12]])
  for(let s of [-1,1]){
    for(let j=0;j<2;j++)cord(torso,j?white:accent,[[s*.132,.589,.05*j],[s*.237,.57,.047*j],[s*.337,.519,.04*j]],.015)
    cord(torso,accent,[[s*.244,-.05,0],[s*waist,.17,0],[s*.3,.43,0]],.02)
    cord(torso,white,[[s*.116,.58,-.09],[s*.122,.427,-.185],[0,.32,-.194]],.007)
  }
}

export function actor(scene,id,texture){
  const r=rig(scene,texture),{g,bone,oval,loft,box,cord}=r
  const boss=id===0,skin=skinTones[id],color=kits[id],accent=accents[id]
  const pelvis=bone(g),torso=bone(pelvis),head=bone(torso,0,boss?.935:.802,-.027)
  oval(torso,skin,0,.63,0,.115,.155,.112)
  let sack,cap,mouth,ties=[]
  if(boss){
    cap=chiefHead(r,head,skin);sack=agbada(r,torso)
    mouth=bone(head,0,-.139,-.268)
    oval(mouth,0x310f20,0,0,0,.081,.052,.021)
    oval(mouth,0xf5ddb7,0,.031,-.013,.061,.012,.009)
    oval(mouth,0xce5359,0,-.024,-.014,.045,.014,.009)
  }
  else{
    runnerHead(r,head,skin,id);jersey(r,torso,id)
    if(id===1){
      for(const side of [-1,1]){
        const tie=bone(head,side*.025,.091,.226)
        ties.push(tie)
        box(tie,accent,0,0,.118,.074,.021,.236)
        box(tie,white,0,0,.201,.076,.023,.023)
      }
    }else if(id===2){
      // Padded headphones below the twin puffs.
      for(const side of [-1,1]){
        oval(head,accent,side*.19,.003,0,.057,.091,.086)
        oval(head,color,side*.229,.003,0,.034,.069,.061)
        oval(head,white,side*.256,.003,0,.012,.034,.035)
        cord(head,accent,[[side*.21,.04,0],[side*.184,.17,0],[side*.103,.249,0],[0,.277,0]],.021)
      }
    }else if(id===3){
      for(const side of [-1,1]){
        cord(head,white,[[side*.136,.114,.17],[side*.119,.195,.162],[0,.292,0]],.007)
        cord(head,accent,[[side*.188,.094,.237],[side*.098,.077,.359],[0,.076,.382]],.009)
      }
      box(head,white,0,.161,.223,.069,.068,.012,0,0,.785)
    }else{
      for(let j=0;j<7;j++){
        const a=tau*j/7
        oval(head,hair,.095*sin(a),.325,.077+.1*cos(a),.071,.103,.071)
      }
      for(const side of [-1,1])cord(head,brass,[[side*.121,.074,.188],[side*.146,.022,.187],[side*.15,-.04,.181]],.009)
    }
    for(const side of [-1,1]){
      cord(torso,accent,[[side*.168,.565,.119],[side*.231,.45,.129],[side*.183,.277,.135],[side*.154,.16,.12],[side*.202,.032,.119]],.013)
      for(let j=0;j<3;j++)box(torso,white,side*.195,.401-j*.041,.146,.05,.014,.012,0,side*.46,side*.49)
    }
  }
  oval(pelvis,boss?robe:ink,0,-.029,0,.252,.151,.172)
  const limbs=[]
  for(let side of [-1,1]){
    const hip=bone(pelvis,side*(boss?.169:.129),0,0)
    const knee=bone(hip,0,-.45,0),ankle=bone(knee,0,-.435,0)
    const shorts=boss?robe:ink
    loft(hip,shorts,[[-.44,.084,.085],[-.354,.103,.111],[-.205,.122,.144],[-.057,.132,.148],[.044,.109,.114]])
    if(!boss){
      loft(hip,accent,[[-.345,.115,.125],[-.309,.119,.133]])
      loft(hip,white,[[-.333,.117,.127],[-.32,.119,.131]])
      cord(hip,color,[[side*.109,-.06,.062],[side*.115,-.19,.057],[side*.106,-.315,.039]],.016)
    }
    oval(knee,boss?robe:skin,0,0,0,.087,.094,.093)
    loft(knee,boss?robe:skin,[[-.43,.063,.063],[-.33,.066,.074],[-.155,.09,.102,.018],[-.029,.081,.084],[0,.079,.077]])
    loft(knee,boss?0xd4d3ee:white,[[-.43,.071,.077],[-.244,.087,.094,.014]])
    if(!boss)for(let y of [-.259,-.297])loft(knee,accent,[[y-.018,.088,.095,.012],[y,.088,.095,.012]])
    // Layered soles, heel tab, toe and laces
    oval(ankle,boss?ink:white,0,-.057,-.067,.105,.055,.194)
    oval(ankle,boss?0x2a2330:accent,0,-.008,-.064,.104,.087,.181,-.12)
    oval(ankle,boss?ink:color,0,.002,.058,.099,.085,.075)
    for(let j=0;j<3;j++)box(ankle,boss?brass:white,0,.065-j*.012,-.056-j*.031,.115,.013,.017)
    for(let j=-1;j<=1;j++)box(ankle,ink,0,-.105,-.069+j*.06,.097,.009,.019)
    if(!boss){
      box(ankle,color,0,.058,.113,.067,.102,.017)
      box(ankle,white,0,.08,.124,.066,.018,.009)
      for(let j=0;j<3;j++)box(ankle,white,side*.093,.002,.013-j*.042,.02,.079,.014,-.46)
      if(id===3)loft(knee,ink,[[-.204,.094,.106,.017],[-.046,.089,.092]])
    }
    const arm=bone(torso,side*(boss?.398:.303),.477,0),elbow=bone(arm,0,-.338,0)
    if(boss){
      loft(arm,robe,[[-.29,.257,.25,0,0,.035],[-.18,.232,.238],[-.02,.19,.211],[.074,.151,.152],[.108,.017,.012]],32)
      loft(arm,trim,[[-.294,.259,.252,0,0,.035],[-.273,.257,.252,0,0,.035]],32)
    }
    oval(arm,color,0,-.032,0,.117,.131,.132)
    loft(arm,skin,[[-.335,.072,.076],[-.2,.091,.088],[-.056,.094,.096]])
    loft(arm,color,[[-.199,.113,.121],[-.06,.117,.129],[.022,.1,.118]])
    loft(arm,accent,[[-.201,.114,.123],[-.173,.115,.124]])
    oval(elbow,skin,0,0,0,.074,.081,.081)
    loft(elbow,boss?robe:skin,[[-.265,.059,.059],[-.207,.065,.065],[-.077,.084,.087],[.006,.073,.076]])
    loft(elbow,boss?brass:accent,[[-.267,.073,.073],[-.217,.075,.075]])
    if(!boss&&side===-1){
      box(elbow,ink,-.069,-.242,0,.035,.086,.089)
      box(elbow,0x4ee6c4,-.088,-.242,0,.007,.052,.059)
    }
    oval(elbow,skin,0,-.334,-.005,.086,.102,.083)
    for(let i=-1;i<=1;i++)oval(elbow,skin,i*.036,-.372,-.041,.029,.051,.041)
    oval(elbow,skin,-side*.062,-.321,-.045,.04,.059,.046)
    const finger=boss?bone(elbow,-side*.044,-.374,-.038):null
    if(finger){
      oval(finger,skin,0,-.076,0,.026,.108,.027)
      finger.scale.setScalar(.001)
    }
    limbs.push({hip,knee,ankle,arm,elbow,side,finger})
  }
  const clock=r.finish()
  const shadow=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshBasicMaterial({color:0x15122a,transparent:true,opacity:.48,depthWrite:false}))
  g.add(shadow);shadow.rotation.x=-Math.PI/2;shadow.position.y=.024
  const rootScale=boss?1.155:[1,1,.97,1.04,.98][id]
  g.scale.set(rootScale*[1,1,.96,1.12,.98][id],rootScale,rootScale)
  return {g,
    setInk:r.setInk,
    dance(beat){
      // The red-cap take: dip, hold both fingers up, lean back, then pump low.
      const b=beat%16,a=b*Math.PI,sway=sin(a),pulse=cos(2*a)
      const ease=(from,to)=>T.MathUtils.smoothstep(b,from,to)
      const dip=ease(.12,1.48)-ease(3,5.86)
      const bow=ease(10,11.3)-ease(13,15.5)
      const raised=ease(0,1.15)-ease(8.8,10.4)
      const back=ease(4.5,6.6)-ease(8.6,10)
      const turn=.52+.31*raised+.21*bow-.45*dip
      const nod=sin(2*a-.52),rock=sin(a*.5)
      const height=.88-.028*pulse-.136*dip-.08*bow+.036*back
      clock.value=a*2
      g.position.set(0,0,0)
      shadow.scale.set(.73,.34,1);shadow.position.z=0
      pelvis.position.set(.065*sway-.115*dip+.064*back,height,.085*dip)
      pelvis.rotation.set(0,-.27*turn+.05*rock,.028*sway)
      const lean=-.055-.61*dip+.245*back-.46*bow-.045*pulse
      torso.rotation.set(lean,-.73*turn+.1*rock-.075*sway,-.048*sway-.1*bow,'YXZ')
      head.rotation.set(-.08+.22*back+.067*nod-.12*dip+.18*bow,
        -.13*raised+.56*bow+.07*sway,.045*sin(a-.55))
      cap.rotation.z=.05+.055*sin(a+.45)
      mouth.scale.setScalar(.08+.18*back)
      sack.rotation.set(.14+.24*sin(a*2-.55),-.18,.2*cos(a))
      sack.position.y=.29+.06*sin(a*2-.5)
      for(const {hip,knee,ankle,arm,elbow,side,finger} of limbs){
        const lift=Math.max(0,-side*sway)**2
        const z=.035-.18*lift-.11*dip,down=height-.11-.078*lift
        const lateral=side*.09-pelvis.position.x
        const bend=Math.acos(Math.min(1,(down*down+z*z+lateral*lateral-.45**2-.435**2)/(2*.45*.435)))
        const pitch=Math.atan2(-z,down)+Math.atan2(.435*sin(bend),.45+.435*cos(bend))
        hip.rotation.set(pitch,side*.18,Math.atan2(lateral,down)-pelvis.rotation.z,'ZXY')
        knee.rotation.x=-bend
        ankle.rotation.set(bend-pitch+.25*lift,0,-hip.rotation.z)
        const pump=side*sin(a+.65)
        const reach=side*(.28+.47*raised+.5*dip+.09*pump)
        const swing=.12+.27*pump+.94*raised+.12*bow
        arm.rotation.set(swing-lean,0,reach,'XYZ')
        elbow.rotation.set(1+.22*pump+raised*(1.94-swing+.1*nod),
          0,-reach*raised,'ZXY')
        finger.scale.setScalar(.001+raised)
      }
    },
    hand(out){return limbs[0].elbow.localToWorld(out.set(0,-.34,0))},
    bag(out){return sack.localToWorld(out.set(0,.37,0))},
    pose(x,z,t,jump=0,stun=0,throwing=0,lean=0,recoil=0,look=0,spit=false,greed=0,yell=0,fall=0,sprint=0){
    if(boss&&torso.rotation.order!=='XYZ'){
      torso.rotation.order='XYZ'
      for(const {elbow,finger} of limbs){elbow.rotation.set(0,0,0,'XYZ');finger.scale.setScalar(.001)}
    }
    g.position.set(x,0,z)
    const phase=t*(boss?12.4:13.12+id*.135)+id*1.94
    clock.value=phase
    ties.forEach((tie,i)=>tie.rotation.set(.38+.27*sin(phase+i*1.6)-.23*sprint,(i?1:-1)*.39+.14*cos(phase),.22*sin(phase)))
    const sway=sin(phase),air=jump?Math.max(0,sin(Math.PI*jump/.79)):0
    const stumble=sin(stun/.85*Math.PI)
    const reach=throwing>0&&!spit?sin(Math.min(1,throwing/.39)*Math.PI):0
    const height=.889-.047*cos(phase*2-1.42)
    pelvis.position.set(.033*sway,height+1.27*air-.16*stumble,0)
    pelvis.rotation.set(0,.122*sway,.036*sin(phase+.6)+lean*.14)
    torso.rotation.set(-.217+.051*cos(phase*2)+recoil*.35-.55*stumble+.09*air,
      -.311*sway-.55*reach+look*.65,.063*sway+lean*.19+.35*stumble+recoil*.24)
    head.rotation.set(.15-.041*cos(phase*2-.55)+.26*recoil,.134*sway+look*1.36,-.055*sway)
    if(!boss){
      torso.rotation.x-=.15*sprint
      torso.rotation.z+=lean*.16
      head.rotation.x+=.105*sprint
      head.rotation.y-=lean*.23
      pelvis.rotation.z+=lean*.065
    }
    if(spit)head.rotation.x-=.4*sin(throwing*16)
    if(boss){
      mouth.scale.setScalar(Math.max(.001,yell))
      head.rotation.x+=.22*yell
      head.rotation.y+=.86*greed
      torso.rotation.z+=.38*greed
      torso.rotation.y+=.35*greed
      pelvis.position.x-=.21*greed
      cap.rotation.z=.048+.065*sin(phase-.54)+recoil*.16
      sack.rotation.set(.1+.19*sin(phase-.42),-.18,.12*cos(phase)+recoil*.42)
      sack.position.y=.265+.037*sin(2*phase-.53)
    }
    shadow.scale.set((boss?.64:.44)-.19*air,.29-.12*air,1)
    // Buckle at the knees, reach forward, then settle on the road.
    const drop=Math.min(1,fall/.55)
    const brace=Math.min(1,fall/.32)
    const buckle=sin(Math.PI*drop)
    const blend=(a,b,f)=>a+(b-a)*f
    shadow.position.z=-.27*drop
    if(fall){
      pelvis.position.y=blend(height,.16,drop*drop)-.17*buckle+.048*sin(Math.min(1,Math.max(0,(fall-.55)/.19))*Math.PI)
      pelvis.position.z=-.36*drop
      pelvis.rotation.set(-1.57*drop,0,0)
      torso.rotation.set(blend(torso.rotation.x,0,drop)-.32*buckle,0,0)
      head.rotation.set(.22*brace,.8*drop,0)
      shadow.scale.y+=.75*drop
    }
    for(const {hip,knee,ankle,arm,elbow,side} of limbs){
      // A planted stance, heel recovery, knee drive and forward extension.
      // Solve each leg to the ankle path using the lengths of its two bones.
      const u=((phase/tau+(side>0?.5:0))%1+1)%1
      const swing=Math.max(0,(u-.32)/.68)
      const footZ=(swing?.397*cos(Math.PI*swing)+.152*sin(tau*swing):-.397+u*2.481)*(boss?.71:1)
      const footY=.105+.445*sin(Math.PI*swing)**1.4*(1+.43*sin(tau*swing))
      const down=height-footY,len=Math.min(.884,Math.hypot(down,footZ))
      const bend=Math.acos((len*len-.45**2-.435**2)/(2*.45*.435))
      const thigh=Math.atan2(-footZ,down)+Math.atan2(.435*sin(bend),.45+.435*cos(bend))
      hip.rotation.set(thigh*(1-air)+air*(side>0?1.46:.01),0,side*(.053+.162*air),'XYZ')
      ankle.rotation.z=0
      knee.rotation.x=-bend*(1-air)-air*(side>0?1.41:1.93)
      ankle.rotation.x=-hip.rotation.x-knee.rotation.x-.95*sin(swing*Math.PI)**2-.25*air
      const pump=cos(tau*(u+.092))
      arm.rotation.set(-.53-(.94+.23*sprint)*pump+.34*air,.14*side,side*(.155+.11*air))
      elbow.rotation.x=1.36+.235*pump
      if(boss){
        arm.rotation.x=side===1?.37+.115*sway:-.26-.69*pump
        arm.rotation.z=side===1?.69:-.39
        elbow.rotation.x=side===1?1.87:1.04+.26*pump
        if(side===-1){
          arm.rotation.x+=(.08-arm.rotation.x)*greed
          arm.rotation.z+=(-1.95-arm.rotation.z)*greed-.46*recoil
          arm.rotation.y-=.53*greed
          elbow.rotation.x+=(.15-elbow.rotation.x)*greed
        }
      }
      else if(side===1&&throwing>0){
        arm.rotation.x+=reach*(2.64-arm.rotation.x)
        arm.rotation.z+=reach*.51
        elbow.rotation.x*=1-reach*.85
      }
      arm.rotation.z+=side*stumble*.93
      if(fall){
        hip.rotation.set(blend(hip.rotation.x,.04,brace)+.45*buckle,0,side*.17)
        knee.rotation.x=blend(knee.rotation.x,-.18,brace)-.96*buckle
        ankle.rotation.x=blend(ankle.rotation.x,-.7,brace)
        arm.rotation.set(blend(arm.rotation.x,2.87,brace)-.58*buckle,0,side*.49)
        elbow.rotation.x=blend(elbow.rotation.x,.55,brace)
      }
    }
  }}
}
