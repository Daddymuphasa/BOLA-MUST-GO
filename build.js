import {mkdir,copyFile} from 'node:fs/promises'
import {files} from './assets.js'

await mkdir('dist/broadcast',{recursive:true})
for(const [url,path] of files){
  if(url!=='/')await copyFile(path,'dist'+url)
}
