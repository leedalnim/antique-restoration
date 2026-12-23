
T='/tmp/claude-0/s/154675063558/scratchpad/t/g/';R='/home/user/antique-restoration/'
h=open('/tmp/claude-0/s/154675063558/scratchpad/t/g/head.html').read()
js=''.join(open(T+f+'.js').read().rstrip()+'\n\n' for f in ['00_snd','10_scene','20_dirt','30_post','40_data','50_tools','45_game','60_input'])
o=h+'<style>\n'+open(T+'style.css').read()+'</style>\n</head>\n<body class="L-pc">\n'+open(T+'body.html').read()+'\n<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>\n<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>\n<script>\n'+js+'</script>\n</body>\n</html>\n'
open(R+'index.html','w').write(o);print(len(o))
