import onnxruntime as ort, numpy as np, json, subprocess,sys,time
opt=ort.SessionOptions();opt.enable_mem_pattern=False;opt.execution_mode=ort.ExecutionMode.ORT_SEQUENTIAL;opt.log_severity_level=3
session=ort.InferenceSession('.studio/Kim_Vocal_2.onnx',sess_options=opt,providers=[p for p in ['DmlExecutionProvider','CPUExecutionProvider'] if p in ort.get_available_providers()])
key=session.get_inputs()[0].name
nfft=6144;hop=1024; nf=3072;nt=256;L=(nt-1)*hop; trim=16384;step=L-2*trim; win=np.hanning(nfft+1)[:-1].astype('f')
def separate(chunk):
 x=np.pad(chunk,((0,0),(nfft//2,nfft//2)),mode='reflect')
 X=np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x,nfft,axis=1)[:,::hop]*win).astype('complex64')
 v=np.stack([X.real,X.imag],axis=1)[:,:,:,:nf].transpose(0,1,3,2).reshape(1,4,nf,nt).copy();v[:,:,:3]=0
 pred=session.run(None,{key:v})[0][0]
 z=(pred[0::2]+1j*pred[1::2]).transpose(0,2,1)
 y=np.fft.irfft(np.pad(z,((0,0),(0,0),(0,nfft//2+1-nf))),n=nfft)*win
 o=np.zeros((2,L+nfft));den=np.zeros(L+nfft)
 for i in range(nt):o[:,hop*i:hop*i+nfft]+=y[:,i];den[hop*i:hop*i+nfft]+=win**2
 return (o/np.maximum(den,1e-6))[:,nfft//2+trim:nfft//2+L-trim]
for i in map(int,sys.argv[1:] or [0,2,3]):
 path='.studio/sources/'+json.load(open('studio/edits.json'))[i]['id']+'.mp4'
 raw=np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-i',path,'-vn','-ar','44100','-ac','2','-f','f32le','-']),'<f4').reshape(-1,2).T
 a=np.pad(raw,((0,0),(trim,L)));result=[];start=time.time()
 for offset in range(0,raw.shape[1],step):
  result.append(separate(a[:,offset:offset+L]))
  if len(result)%10==1: print(i,len(result),time.time()-start,flush=True)
 out=np.concatenate(result,axis=1)[:,:raw.shape[1]].mean(axis=0)
 subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar','44100','-ac','1','-i','-','.studio/voice-'+str(i)+'.wav'],input=out.astype('f').tobytes(),check=True)
