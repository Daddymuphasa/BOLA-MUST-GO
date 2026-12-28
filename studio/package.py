from pathlib import Path
import subprocess,json,zipfile,time
full=Path('.studio/full')
cuts=json.load(open('studio/edits.json'))
def probe(path):
 return json.loads(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=duration,codec_type,width,height','-of','json',str(path)]))['streams']
def length(path):
 return float(probe(path)[0]['duration'])
times=[]
for i,c in enumerate(cuts):
 times.append(length('.studio/sources/'+c['id']+'.mp4'))
times.append(sum(times[k] for k in (7,8,5)))
for j in range(120):
 if (full/'Credits.txt').exists():break
 time.sleep(2)
assert (full/'Credits.txt').exists()
for i,t in enumerate(times):
 p=full/f'AYNG-{i+1:02d}.mp4'
 v,a=probe(p)
 print(p.name, t, v['duration'], a['duration'], flush=True)
 assert (v['width'],v['height'])==(1080,1350)
 assert abs(float(v['duration'])-t)<0.16
 assert abs(float(a['duration'])-t)<0.21
tracks=[Path('broadcast')/(c['id']+'.mp3') for c in cuts]
radio=length(full/'ANGRY-YOUTHS-ng.mp3')
print('Radio',radio,flush=True)
assert abs(sum(length(p) for p in tracks)-radio)<.7
z=Path('.studio/Angry-Youths-ng-Full.zip')
with zipfile.ZipFile(z,'w',compression=zipfile.ZIP_STORED) as f:
 for p in sorted(full.glob('AYNG-??.mp4'))+[full/'ANGRY-YOUTHS-ng.mp3',full/'Credits.txt']:f.write(p,p.name)
 for c in cuts:
  p=Path('broadcast')/(c['id']+'.mp3')
  f.write(p,'Radio/'+c['creator']+' - '+c['id']+'.mp3')
with zipfile.ZipFile(z) as f:
 assert not f.testzip()
 print('Verified',z,z.stat().st_size,len(f.namelist()))
