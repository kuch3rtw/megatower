/** Bake chef colour, or use --depth to export matching Komachi actor Z passes. */
const {chromium}=require('playwright')
const fs=require('fs')
const {deflateSync,crc32}=require('node:zlib')
const depth=process.argv.includes('--depth')
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function grayscale(width,height,rows){
 const chunk=(tag,body)=>{
    const payload=Buffer.concat([Buffer.from(tag),body])
    return Buffer.concat([word(body.length),payload,word(crc32(payload))])
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([word(width),word(height),Buffer.from([8,0,0,0,0])])),
    chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try{
 const page=await b.newPage()
 page.on('console',m=>{if(m.type()!=='debug')console.log(m.text())})
 await page.goto(process.env.LAB_URL||'http://localhost:5174/shift.html')
 const dir='/tmp/komachi-stage'
 fs.mkdirSync(dir+'/chef',{recursive:true})
 await page.exposeFunction('save', (name,data)=>fs.writeFileSync(dir+'/'+name+'.webp',Buffer.from(data.split(',')[1],'base64')))
 if(depth)fs.mkdirSync(dir+'/depth',{recursive:true})
 await page.exposeFunction('saveDepth',(name,w,h,data)=>
    fs.writeFileSync(dir+'/depth/'+name+'.png',grayscale(w,h,Buffer.from(data,'base64'))))
 const actors=[dir+'/chef.bin']
 if(depth)for(const kind of ['mechanic','courier'])actors.push('../megastack-materials/night-crew/art/shift/'+kind+'.bin')
 await page.evaluate(async ({meshes,depth})=>{
 const {createStage}=await import('/src/pages/shift/figures.ts')
 const {Motion}=await import('/src/pages/shift/motion.ts')
 const {add,unit,mul,cross}=await import('/src/pages/shift/vectors.ts')
 const {softwareStage}=await import('/src/pages/shift/software-stage.ts')
 const z=new Float32Array(384*384)
 const stage=depth ? softwareStage(await Promise.all(meshes.map(async url=>(await fetch(url)).arrayBuffer())),undefined,undefined,undefined,z)
    : await createStage(meshes,undefined,576)
 const motion=new Motion(false),bind=motion.bind.bind(motion),segment=motion.segment.bind(motion)
 const {sin,cos,PI}=Math,tau=2*PI
 const clamp=t=>Math.max(0,Math.min(t,1)),ease=t=>clamp(t)**2*(3-2*clamp(t))
 const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t))
 const lean=a=>[0,sin(a),cos(a)]
 function limb(id,a,c,pole,n){
    const d=add(c,mul(a,-1)),axis=unit(d),perp=unit(cross(cross(axis,pole),axis))
    const elbow=add(mix(a,c,.5),mul(perp,Math.sqrt(Math.max(0,n*n-(Math.hypot(...d)/2)**2))))
    segment(id,a,elbow,n);segment(id+1,elbow,c,n)
 }
 function pose(type,i){
    motion.bones.fill(0)
    const sit=type==='guest'?ease((i-7)/4):0,eat=type==='guest'&&i===12
    let walk=type==='guest'&&i<8?i:type==='shift'&&i>0?i-1:type==='greens'&&i<8?i:type==='simmer'&&i>=16?i-16:type==='noodles'&&i>=8&&i<16?i-8:-1
    const a=walk<0?0:tau*walk/8,stride=walk<0?0:cos(a),bob=walk<0?0:sin(a)**2*3
    let bend=walk<0?.035:.105,nod=.05,turn=.08*stride
    const hands=[[-30,7-22*stride,86-5*stride],[30,7+22*stride,86+5*stride]]
    const grip=(s,p,k=1)=>hands[s]=mix(hands[s],p,k)
    function bowl(p,full=true,k=1){
        bind(17,p);if(full)bind(18,p)
        for(let j=0;j<2;j++)grip(j,add(p,[(j?1:-1)*15,-2,4]),k)
    }
    function sticks(start,end,noodles=0){
        const y=unit(add(end,mul(start,-1))),x=unit(cross(y,[0,0,1]))
        bind(19,end,cross(x,y),x)
        for(let k=4;k<7;k++)motion.bones[19*16+k]*=Math.hypot(...add(end,mul(start,-1)))/25
        if(noodles>0){bind(20,end);motion.bones[20*16+10]=noodles/25}
    }
    if(sit){
        bend=.09+.17*eat;nod=eat?.27:.08
        grip(0,[-22,36,95],sit)
        grip(1,eat?[19,34,132]:[21,38,96],sit)
        if(eat){bind(19,[15,35,131],lean(.27),unit([.8,.6,0]));bind(20,[3,50,126])}
    }
    if(type==='shift'&&i>8)bowl([0,41,108+bob])
    if(type==='serve'){
        const reach=ease((i-6)/26),back=ease((i-36)/22)
        bend=.04+.29*reach*(1-back);nod=.15
        bowl([0,41+19*reach,108-14*reach+7*sin(PI*reach)],true,1-back)
    }
    if(type==='simmer'||type==='noodles'){
        const stove=type==='simmer',ready=[-19,32,114],travel=[-9,35,104+bob],receive=[-1,39,121]
        let p=travel
        if(stove&&i<16){
            const k=ease(i/4),lift=ease((i-11)/4),w=(i-4)*tau/8
            p=mix(mix(travel,[-45,11,111],k),ready,lift)
            bend=.23*k-.1*lift;nod=.2*k
            const hand=[23+6*cos(w),37+7*sin(w),138+25*lift]
            grip(1,hand,k)
            if(i>=2)sticks(hand,[4+10*cos(w),63+10*sin(w),122+27*lift],26*lift)
        }else if(!stove&&i<8){
            const t=ease((i+1)/3),drop=ease((i-2)/3),away=ease((i-5)/2)
            p=mix(mix(ready,receive,t),travel,away)
            const hand=[21,34,163-21*drop-33*away]
            grip(1,hand);nod=.18;bend=.13
            if(i<7)sticks(hand,[3+12*away,62-23*t,149+9*t-25*drop],26*(1-drop))
        }else if(!stove&&i>=16){
            const t=ease((i-15)/5);p=mix(travel,[7,53,100],t);p[2]+=8*sin(t*PI)
            bend=.06+.25*t-.27*ease((i-20)/3);nod=.23
        }
        if(stove||i<20){bind(17,p);if(!stove&&i>2)bind(18,p)}
        grip(0,add(p,[p[0]<-30?8:-10,-3,0]),stove?1:1-ease((i-20)/3))
    }
    if(type==='greens'){
        let p=[-1,36,107+bob]
        if(i>=8&&i<16){const t=ease((i-8)/6);p=mix([-31,53,113],p,t);bend=.31-.23*t}
        if(i>=16&&i<28){const t=ease((i-16)/4),w=tau*(i-20)/8;p=mix(p,[10+4*cos(w),53+4*sin(w),97+3*sin(2*w)],t);bend=.11+.29*t}
        if(i>=28){const t=ease((i-27)/4);p=mix(p,[-13,53,98],t);bend=.09+.28*t}
        nod=.29;bind(21,p)
        grip(0,add(p,[-13,-3,0]));grip(1,add(p,[13,-3,0]))
        if(i>=8&&i<=13)grip(1,[0,36,94],1-ease((i-11)/2))
    }
    if(type==='work'&&i<16){
        const k=ease(i/3),reach=ease((i-3)/4)
        bend=.08*k+.24*reach;nod=.13;turn=.19*reach
        grip(1,[10-12*k,38-11*k,92],k);grip(0,[-32,51,111],reach)
    }
    if(type==='work'&&i>=48){
        const j=i-48,finish=ease((j-8)/4)
        const press=6*(1-cos((j-3)*tau/3)),drop=sin((j-11)*PI/2)
        bend=.34;nod=.33
        grip(0,[-7,44,102+10*finish])
        const palm=[22-13*finish,41+4*finish,103+press*(1-finish)+finish*(19+5*drop)]
        grip(1,palm);if(j<=8)bind(22,palm)
    }
    const hip=[0,-sit*3,87+bob-31*sit]
    const axis=lean(bend),shoulder=add(hip,mul(axis,47)),head=add(hip,mul(axis,58))
    bind(0,hip);bind(1,hip,axis,[cos(turn),-sin(turn),0]);bind(2,head,lean(nod))
    for(let j=0;j<2;j++){
        const s=j?1:-1,h=add(hip,[s*11,0,0])
        const lift=walk<0?0:Math.max(0,s*sin(a))**2
        const ankle=mix([s*11,s*stride*20,11.5+11*lift],[s*13,36,11.5],sit)
        limb(3+j*3,h,ankle,[s*.11,1,.04],40)
        bind(5+j*3,ankle,lean(.37*lift))
        const arm=9+j*3,root=add(shoulder,[s*22,-s*turn*22,0]),p=hands[j]
        limb(arm,root,p,[s*.42,-.8,-1],28)
        bind(arm+2,p,unit([s*.08,-clamp((p[1]-11)/18),.26+clamp((28-p[1])/15)]))

    }
 }
 // Half-size tiles. A byte encodes distance towards the camera from the
 // foot anchor in 1/64-room units. Zero is outside the silhouette.
 const types={shift:17,serve:49,work:24,simmer:24,greens:32,noodles:24}
 const frame=(type,i)=>type==='work'&&i>=8?i+40:type==='serve'?i+6+(i>26?4:0):i
 if(depth){
    for(const angle of [0,90,180,270]){
      for(const [name,count] of Object.entries({...types,mechanic:13,courier:13})){
        const id=name==='mechanic'?1:name==='courier'?2:0
        const scale=id?1.35:1.415,anchor=id?396:404
        const w=id?192:176,h=id?248:232,width=8*w,height=Math.ceil(count/8)*h
        const rows=new Uint8Array((width+1)*height)
        for(let i=0;i<count;i++){
          pose(id?'guest':name,frame(name,i))
          stage(id,motion.bones,angle*PI/180)
          for(let j=0;j<h;j++)for(let k=0;k<w;k++){
            const x=Math.floor(192+(2*k+1-w)/scale),y=Math.floor(304+(2*j+1-anchor)/scale)
            if(x<1||y<1||x>=383||y>=383)continue
            const a=y*384+x
            // Extend the edge by one sample for antialiased sprite pixels.
            const d=Number.isFinite(z[a])?z[a]:Math.min(z[a-1],z[a+1],z[a-384],z[a+384])
            if(!Number.isFinite(d))continue
            rows[(Math.floor(i/8)*h+j)*(width+1)+1+(i%8)*w+k]=Math.max(1,Math.min(255,Math.round(64+(40-d)*scale*48)))
          }
        }
        let bytes=''
        for(let n=0;n<rows.length;n+=32768)bytes+=String.fromCharCode(...rows.subarray(n,n+32768))
        await window.saveDepth(name+'_'+angle,width,height,btoa(bytes))
      }
      console.log('Depth',angle)
    }
    return
 }
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 function draw(angle,x,y){
    const w=352,h=464
    const scale=1.415
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip()
    ctx.drawImage(stage(0,motion.bones,angle*PI/180),w/2-192*scale,404-304*scale,384*scale,384*scale)
    ctx.restore()
 }
 async function write(name){
    const data=canvas.toDataURL('image/webp',.84)
    if(!data.startsWith('data:image/webp'))throw Error(name)
    await window.save(name,data)
 }
 for(const angle of [0,90,180,270]){
    for(const [type,count] of Object.entries(types)){
        canvas.width=264*8;canvas.height=348*Math.ceil(count/8);ctx.scale(.75,.75);ctx.imageSmoothingQuality="high"
        for(let i=0;i<count;i++){
            const k=frame(type,i)
            pose(type,k);draw(angle,(i%8)*352,Math.floor(i/8)*464)
        }
        await write('chef/'+type+'_'+angle)
    }
    console.log('Done',angle)
 }
 },{depth,meshes:actors.map(file=>'data:application/octet-stream;base64,'+fs.readFileSync(file).toString('base64'))})
 }finally{await b.close()}
})()
