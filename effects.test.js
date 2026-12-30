import test from 'node:test'
import assert from 'node:assert/strict'
import {soundBank} from './effects.js'
import {taunts,reactions,replyDelay,crowd} from './taunts.js'

test('hit shouts rotate, share simultaneous impacts and leave the comeback clear',async t=>{
  const starts=[],levels=[]
  const gain={setTargetAtTime(value,time){levels.push([value,time])},cancelScheduledValues(){},setValueAtTime(){}}
  const node=()=>({connect(next){return next},gain:{...gain},Q:{},frequency:{},threshold:{},ratio:{},knee:{},attack:{},release:{}})
  const ctx={
    currentTime:0,createGain:node,createBiquadFilter:node,createDynamicsCompressor:node,
    createBuffer(){return {copyToChannel(){}}},
    createBufferSource(){return {...node(),stop(){},start(at){starts.push([this.buffer.file,at])}}},
    async decodeAudioData(file){return {file,duration:reactions.includes(file)?.46:3}}
  }
  t.mock.method(globalThis,'fetch',async path=>({ok:true,arrayBuffer:async()=>path.slice(1)}))
  const bank=soundBank(ctx),q=taunts[0]
  bank.talk(q.file,0)
  bank.talk(q.replyFile,0)
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(bank.talk(q.file,0))
  bank.hit('Egg');bank.hit('Brick')
  const cries=()=>starts.filter(([file])=>reactions.includes(file))
  assert.equal(cries().length,1)
  assert.ok(levels[0][0]<1&&levels[1][0]===1)
  assert.ok(cries()[0][1]+.46<=replyDelay)
  bank.stopTalk()
  assert.ok(bank.speaking)
  ctx.currentTime=replyDelay
  assert.equal(bank.speaking,false)
  assert.ok(bank.talk(q.replyFile,0,true))
  bank.hit('Stone')
  assert.equal(levels.length,2)
  bank.stop()
  assert.equal(bank.speaking,false)
  bank.hit('Spit')
  assert.deepEqual(cries().map(([file])=>file),reactions)
  bank.stop()
  const spectators=()=>starts.filter(([file])=>crowd.includes(file))
  bank.crowd()
  bank.hit('Egg')
  ctx.currentTime+=1
  bank.crowd()
  assert.equal(spectators().length,1)
  ctx.currentTime+=5
  bank.crowd()
  bank.talk(q.file,0)
  bank.crowd(true)
  assert.equal(spectators().length,2)
  bank.stopTalk()
  bank.hit('Brick')
  bank.crowd(true)
  assert.deepEqual(spectators().map(([file])=>file),crowd)
  assert.ok(spectators()[2][1]>ctx.currentTime+.46)
})
