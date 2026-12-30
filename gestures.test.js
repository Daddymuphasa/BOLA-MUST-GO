import {test} from 'node:test'
import assert from 'node:assert/strict'
import {swipeControls} from './gestures.js'

function point(clientX=0,clientY=0,pointerType='touch'){
  return {clientX,clientY,pointerId:1,pointerType,currentTarget:{setPointerCapture(){}}}
}
test('swipes fire immediately and only once, including fast flicks',()=>{
  const keys=[],g=swipeControls(k=>keys.push(k))
  g.begin(point())
  g.move(point(-25,10))
  assert.deepEqual(keys,['left'])
  g.move(point(-60,10))
  g.end(point(-100,0))
  for(const end of [point(30,0),point(1,-45),point(15,35)]){
    g.begin(point())
    g.end(end)
  }
  assert.deepEqual(keys,['left','right','jump'])
})
test('a touch tap throws once on release, even with slight finger movement',()=>{
  const keys=[],g=swipeControls(k=>keys.push(k))
  g.begin(point())
  g.end(point(4,8))
  g.end(point(4,8))
  assert.deepEqual(keys,['throw'])
})
test('downward flicks, small drags returning to the start and holds never throw',()=>{
  const keys=[],g=swipeControls(k=>keys.push(k))
  g.begin(point())
  g.end(point(0,48))
  g.begin(point())
  g.move(point(0,18))
  g.end(point())
  g.begin({...point(),timeStamp:100})
  g.end({...point(),timeStamp:900})
  assert.deepEqual(keys,[])
})
test('cancelled swipes and second fingers do not throw',()=>{
  const keys=[],g=swipeControls(k=>keys.push(k))
  g.begin(point())
  g.cancel(point())
  g.end(point())
  g.begin({...point(),isPrimary:false,pointerId:2})
  g.end({...point(),pointerId:2})
  g.begin(point())
  g.end({...point(0,44),pointerId:2})
  assert.deepEqual(keys,[])
  g.end(point(35,0))
  g.begin(point(),true)
  g.end(point(-35,0))
  g.begin(point(0,0,'mouse'))
  g.end(point(0,0,'mouse'))
  assert.deepEqual(keys,['right','reply','throw'])
})
