import json,struct,numpy as np
src=open('crown.py').read();exec(src[src.index('def glb('):src.index("glb('ex/crownA.glb'")])
z=np.load('ex/bk.npz');glb('ex/crownA_bake.glb',z['P'],z['N'],[z['G']],z['I'])
