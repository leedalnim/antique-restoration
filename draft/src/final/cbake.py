import sys;sys.argv=['x'];import bake;from PIL import Image;import numpy as np
bake.R='';bake.RAYS=56;bake.bake({'id':'crownA','glb':'ex/crownA_bake.glb','n':'ex/crownA_bakeN.png'})
o=np.asarray(Image.open('occ/crownA.webp').convert('L'))[:,:1024];Image.fromarray(np.where(o>10,255,0).astype('uint8')).convert('RGB').save('ex/crownA_ao.webp',lossless=True);print((o>10).mean())
import numpy as np
o=np.asarray(Image.open('occ/crownA.webp').convert('RGB')).astype(float)/255; N=o.shape[0]; k=int(.752*N); a=o[:,:N]; c=o[:,N:]
a[:k]=a[:k]**.72*.92+.08; a[k:]=a[k:]*.30+.70; c[k:]=(c[k:]-.5)*.45+.5
R='/home/user/antique-restoration/';Image.fromarray((np.clip(o,0,1)*255).astype('uint8')).save(R+'occ/crown.webp',quality=82,method=6)
import shutil;shutil.copy('ex/crownA.glb',R+'crown.glb');shutil.copy('ex/crownA_ao.webp',R+'tex12/crown_ao.webp')
