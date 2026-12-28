import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {rotation} from './bulletins.js'

test('shuffle rotates across creators, adds new stories and avoids boundary repeats',()=>{
  const a={id:1,creator:'A'},b={id:2,creator:'A'},c={id:3,creator:'B'},d={id:4,creator:'C'}
  const queue=rotation(()=>0)
  assert.equal(queue.next([]),null)
  assert.equal(queue.next([a,b,c]),a)
  assert.equal(queue.next([a,b,c]),c)
  assert.equal(queue.next([d,c,b,a]),d)
  assert.equal(queue.next([d,c,b,a]),b)
  assert.equal(queue.next([b,a,c,d]),c)
  assert.equal(queue.next([c]),c)
  assert.equal(rotation(()=>.99).next([a,b,c]),c)
})

async function loadRadio(t){
  const elements=new Map(),audio=[],filters=[]
  const list=JSON.parse(readFileSync(new URL('./broadcast/playlist.json',import.meta.url)))
  function element(id){
    if(!elements.has(id))elements.set(id,{selectedIndex:0,checked:true,replaceChildren(){},querySelector:element})
    return elements.get(id)
  }
  class Media{
    constructor(){audio.push(this);this.paused=true}
    async play(){this.paused=false;this.onplay?.()}
    pause(){this.paused=true;this.onpause?.()}
  }
  class Node{
    frequency={};Q={};gain={};threshold={};knee={};ratio={};attack={};release={}
    connect(other){return other}
  }
  class Context{
    state='running'
    createBiquadFilter(){const node=new Node();filters.push(node);return node}
    createDynamicsCompressor(){return new Node()}
    createMediaElementSource(){return new Node()}
  }
  const mocks={
    document:{createElement:element,body:{append(){}},addEventListener(){}},
    window:{AudioContext:Context},Audio:Media,Option:class{},setInterval(){},
    fetch:async()=>({ok:true,json:async()=>list})
  }
  for(const [name,value] of Object.entries(mocks)){
    const before=Object.getOwnPropertyDescriptor(globalThis,name)
    t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else delete globalThis[name]})
    globalThis[name]=value
  }
  const {radio}=await import('./radio.js?test='+encodeURIComponent(t.name))
  await new Promise(resolve=>setImmediate(resolve))
  const [music,story]=audio
  t.after(()=>{if(!story.paused)element('#listen').onclick()})
  return {music,story,radio,element,filters,list}
}

test('creator radio pauses music, resumes after the intro and keeps ducking and mute independent',async t=>{
  const {music,story,radio,element,filters}=await loadRadio(t)
  element('#listen').onclick()
  assert.equal(music.paused,false)
  assert.deepEqual(filters.map(f=>f.type),['highpass','peaking','peaking','lowpass'])
  music.currentTime=31
  music.ontimeupdate()
  assert.equal(music.paused,true)
  assert.equal(story.paused,false)
  assert.ok(story.src.startsWith('/broadcast/'))
  story.currentTime=22
  const resume=radio.pauseForIntro()
  assert.equal(story.paused,true)
  resume()
  assert.equal(story.paused,false)
  assert.equal(story.currentTime,22)
  radio.duck(true)
  assert.ok(story.volume<.15)
  radio.mute(true)
  assert.ok(story.muted&&music.muted)
  radio.duck(false)
  radio.mute(false)
  assert.equal(story.volume,.55)
  const original=story.src
  element('#report').onclick()
  assert.notEqual(story.src,original)
  story.onended()
  assert.equal(story.paused,true)
  assert.equal(music.paused,false)
  assert.equal(music.currentTime,31)
  assert.equal(filters.length,4)
})

test('Play radio cycles through every individual MP3 before reshuffling',async t=>{
  const {music,story,radio,element,list}=await loadRadio(t)
  await element('#onAir').onclick()
  const played=[]
  for(let i=0;i<list.length;i++){
    assert.ok(music.paused&&!story.paused)
    played.push(story.src)
    await story.onended()
  }
  assert.deepEqual(played.sort(),list.map(item=>'/broadcast/'+item.id+'.mp3').sort())
  element('#onAir').onclick()
  assert.equal(story.paused,true)
  radio.pauseForIntro()()
  assert.equal(story.paused,true)
  await element('#onAir').onclick()
  assert.equal(story.paused,false)
  const current=story.src
  story.onerror()
  assert.notEqual(story.src,current)
  for(let i=1;i<list.length;i++)story.onerror()
  assert.ok(story.paused&&music.paused)
})
