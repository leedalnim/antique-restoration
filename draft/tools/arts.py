import re
R='/home/user/antique-restoration/'
s=open(R+'index.html').read()
A=[]
for m in re.finditer(r"\{id:'(\w+)', playable:(true|false), name:'([^']+)'.*?material:'([^']+)'.*?assets:\{(.*?)\}",s,re.S):
    d=dict(re.findall(r"(\w+):'([^']+)'",m[5])); A.append(dict(id=m[1],play=m[2]=='true',name=m[3],mat=m[4],**d))
P=[a for a in A if a['play']]
