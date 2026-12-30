import test from 'node:test'
import assert from 'node:assert/strict'
import {limitedHardware,pixelScale,resolutionControl,blankFrame} from './display.js'
import {createView} from './street-view.js'
import {create,track} from './sim.js'
import {cities,citySeed} from './cities.js'

test('pixel limits preserve phone detail and full 1080p on the regular tier',()=>{
  assert.equal(limitedHardware({deviceMemory:2}),true)
  assert.equal(limitedHardware({hardwareConcurrency:4}),true)
  assert.equal(limitedHardware({hardwareConcurrency:8}),false)
  assert.equal(pixelScale(390,844,3,false),2.5)
  assert.equal(pixelScale(390,844,3,true),2)
  for(const step of [0,1,2,3]){
    assert.equal(pixelScale(1920,1080,1,false,step),1)
    assert.ok(pixelScale(390,844,3,true,step)>=1.5)
    for(const modest of [true,false]){
      for(const [w,h] of [[320,568],[844,390],[1280,720],[1920,1080],[3840,2160]]){
        const scale=pixelScale(w,h,3,modest,step)
        assert.equal(scale,pixelScale(h,w,3,modest,step))
        assert.ok(w*h*scale**2<=(modest?1500000:3686400)+1)
      }
    }
  }
})
test('one stutter cannot reduce resolution and sustained recovery raises it again',()=>{
  const quality=resolutionControl()
  function frames(rate,n){for(let i=0;i<n;i++)quality.sample(1/rate)}
  frames(20,20)
  quality.sample(5)
  frames(60,120)
  assert.equal(quality.step,0)
  frames(24,200)
  assert.equal(quality.step,3)
  frames(60,660)
  assert.equal(quality.step,0)
})
test('detects white, black and transparent buffers without rejecting a visible street',()=>{
  for(const color of [[255,255,255,255],[0,0,0,255],[0,0,0,0],[55,65,96,255]]){
    const gl={drawingBufferWidth:320,drawingBufferHeight:640,readPixels(...args){args.at(-1).set(color)}}
    assert.equal(blankFrame(gl),color[0]!==55)
  }
})
test('lost GPU switches to a drawn street on the same frame and preserves the run',async t=>{
  const calls=[]
  const context=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{
    get:(target,key)=>target[key]??((...args)=>calls.push([key,...args]))
  })
  const env={document:{createElement:()=>({getContext:()=>context})},innerWidth:390,innerHeight:844,devicePixelRatio:3}
  for(const [key,value] of Object.entries(env)){
    const original=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true})
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key])
  }
  t.mock.method(console,'warn',()=>{})
  let surface
  const stage={replaceChildren(canvas){surface=canvas}}
  for(const failAtStart of [false,true]){
    const draw=await createView(stage,async()=>{
      if(failAtStart)throw Error('No WebGL 2')
      return {build:()=>()=>{throw Error('Lost context')}}
    })
    for(const [i,city] of cities.entries()){
      const s=create([1,2],citySeed(i,3))
      s.t=1;s.ride=i%3;s.rice={lane:1,d:5}
      const before=JSON.stringify(s)
      const road=track(s.seed)
      calls.length=0
      const spot=draw(s,road,1,s.t,0,1/60,null)
      assert.ok(Number.isFinite(spot.x)&&Number.isFinite(spot.y))
      assert.ok(calls.filter(([op])=>op==='fillRect').length>50,city.name)
      assert.ok(calls.some(([op,value])=>op==='fillText'&&value==='07'))
      assert.equal(JSON.stringify(s),before)
      assert.equal(surface.width>surface.height,innerWidth>innerHeight)
      ;[globalThis.innerWidth,globalThis.innerHeight]=[innerHeight,innerWidth]
    }
    draw.preview(1,0,0)
    draw.finale(1,0,true)
  }
})
test('music retries a blocked play, respects mute and resumes after interruption',async t=>{
  let player,attempts=0
  globalThis.document={hidden:false,addEventListener(){}}
  globalThis.Audio=class{
    constructor(){player=this;this.paused=true}
    async play(){attempts++;if(attempts===1)throw Error('Gesture required');this.paused=false}
  }
  t.after(()=>{delete globalThis.Audio;delete globalThis.document})
  const {soundtrack}=await import('./soundtrack.js?test=resume')
  soundtrack.unlock()
  assert.equal(player.paused,true)
  soundtrack.unlock()
  assert.equal(player.paused,false)
  player.paused=true
  soundtrack.mute(true)
  soundtrack.phase('chase')
  assert.equal(player.paused,true)
  soundtrack.mute(false)
  assert.equal(player.paused,false)
  player.paused=true
  soundtrack.phase('intro')
  soundtrack.phase('chase')
  assert.equal(player.paused,false)
})
