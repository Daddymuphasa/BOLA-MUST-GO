import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {normalizeFeed} from './bulletins.js'
import {files} from './assets.js'

const list=JSON.parse(readFileSync(new URL('./broadcast/playlist.json',import.meta.url)))
test('published radio clips have unique metadata and local MP3 files',()=>{
  const rows=normalizeFeed(list)
  assert.ok(rows.length>0)
  assert.equal(rows.length,list.length)
  for(const [index,row] of rows.entries()){
    if(index)assert.ok(row.date<=rows[index-1].date)
    const file=files.get(row.src)
    assert.equal(file,'broadcast/'+row.id+'.mp3')
    assert.ok(readFileSync(file).length>1000)
  }
})
test('untrusted paths, unrelated links and duplicates cannot change radio playback',()=>{
  const item=list[0]
  const bad=[null,{}, {...item,id:'../bad.mp3'}, {...item,url:'javascript:alert(1)'},{...item,url:'https://example.com/'+item.id+'/'},{...item,creator:'<img>'}]
  assert.deepEqual(normalizeFeed(bad),[])
  const safe=normalizeFeed([{...item,src:'https://example.com/private'},item])
  assert.equal(safe.length,1)
  assert.equal(safe[0].src,'/broadcast/'+item.id+'.mp3')
})
