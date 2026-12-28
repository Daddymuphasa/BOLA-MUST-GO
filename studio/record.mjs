// Isolated local capture. No player sessions, cloud services or live rankings.
import {createServer} from 'node:http'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {files} from '../assets.js'
const origin='http://127.0.0.1:4198'
const frameDir='.studio/frames'
await mkdir(frameDir,{recursive:true})
const routes=new Map(files)
routes.set('/','studio/record.html')
routes.set('/run.js','studio/run.js')
routes.set('/capture.js','studio/capture.js')
let next=0
createServer(async(req,res)=>{
  const end=status=>{res.writeHead(status);res.end()}
  const path=req.url
  if(req.headers.host!=='127.0.0.1:4198')return end(403)
  try{
    if(req.method==='POST'){
      if(req.headers.origin!==origin||req.headers['content-type']!=='image/jpeg'||path!=='/frame/'+next||next>=5000)return end(403)
      const chunks=[]
      let bytes=0
      for await(const chunk of req){
        bytes+=chunk.length
        if(bytes>700000)return end(413)
        chunks.push(chunk)
      }
      const img=Buffer.concat(chunks)
      if(img[0]!==255||img[1]!==216)return end(400)
      await writeFile(frameDir+'/'+next+'.jpg',img)
      next++
      return end(204)
    }
    if(!routes.has(path))return end(404)
    const file=routes.get(path)
    const type={html:'text/html',js:'text/javascript',png:'image/png'}[file.split('.').pop()]
    if(!type)return end(404)
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; base-uri 'none'"})
    res.end(data)
  }catch{end(500)}
}).listen(4198,'127.0.0.1',()=>console.log(origin))
