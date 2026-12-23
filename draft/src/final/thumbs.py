import os,shutil,json,random,math
from PIL import Image,ImageFilter,ImageOps
import numpy as np
R='/home/user/antique-restoration/';T='/tmp/claude-0/s/154675063558/scratchpad/t/';D=R+'draft/'
for i in json.load(open(T+'arts.json')):
    c=Image.open(T+f'm/{i}_c.jpg').convert('RGB').resize((378,432),Image.LANCZOS);d=Image.open(T+f'm/{i}_d.jpg').convert('RGB').resize((378,432),Image.LANCZOS)
    c.save(R+f'thumbs/{i}_c.webp',quality=80,method=6);d.save(R+f'thumbs/{i}_d.webp',quality=80,method=6)
    g=np.asarray(ImageOps.grayscale(d)).astype(float)/255; g=np.clip((g-.5)*.62+.5,0,1)*1.95*.98; al=np.clip(1-g,0,1)*.62
    o=np.zeros(g.shape+(4,),np.uint8);o[...,:3]=(74,62,44);o[...,3]=(al*255).astype(np.uint8);Image.fromarray(o).save(R+f'thumbs/{i}_g.webp',quality=70,method=6)
