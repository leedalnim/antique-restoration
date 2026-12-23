import glob,os,numpy as np,sys
from PIL import Image
T='/tmp/claude-0/s/154675063558/scratchpad/t/orig/';R='/home/user/antique-restoration/'
def dec(a): a=a.astype(float)/127.5-1; return a
tot=0
import shutil
for f in sorted(glob.glob(T+'*_N.png')):
    k=os.path.basename(f)[:-4]; w=glob.glob(R+'tex*/'+k+'.webp')
    if not w or k.startswith(('dog','jade','T_RE')): continue
    a=np.asarray(Image.open(f).convert('RGB').resize((1024,1024),Image.LANCZOS) if Image.open(f).size!=(1024,1024) else Image.open(f).convert('RGB'))
    p=np.hstack([a[...,0],a[...,1]]); d=os.path.dirname(w[0])+'/'+k+'2.webp'
    q=int(sys.argv[1]); Image.fromarray(p,'L').convert('RGB').save(d,quality=q,method=6)
    b=np.asarray(Image.open(d).convert('L')).astype(float)/127.5-1; x,y=b[:,:1024],b[:,1024:]; z=np.sqrt(np.clip(1-x*x-y*y,0,1)); g=np.stack([x,y,z],2)
    o=dec(a);o/=np.linalg.norm(o,axis=2,keepdims=True); g/=np.linalg.norm(g,axis=2,keepdims=True); e=np.degrees(np.arccos(np.clip((o*g).sum(2),-1,1))); s=os.path.getsize(d)//1024; tot+=s
    print(k,'%.2f p95 %.2f'%(e.mean(),np.percentile(e,95)),s,'KB (이전',os.path.getsize(w[0])//1024,')')
print(tot)
