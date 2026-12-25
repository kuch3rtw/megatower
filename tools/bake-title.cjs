/** Render the title loop through the actual mission shader and joint transforms. */
const {chromium}=require('playwright')
const fs=require('node:fs')
const dir='/tmp/komachi-stage'
const {actor:[width,height],feet,tile}=require('../src/pages/home/title-scene.json')
const fps=16,seconds=10
const chunk=(id,body)=>{
  const header=Buffer.alloc(8)
  header.write(id)
  header.writeUInt32LE(body.length,4)
  return Buffer.concat([header,body,Buffer.alloc(body.length%2)])
}
function animatedWebp(frames){
  const ext=Buffer.alloc(10)
  ext[0]=0x12 // animation and alpha
  ext.writeUIntLE(width-1,4,3)
  ext.writeUIntLE(height-1,7,3)
  const chunks=[Buffer.from('WEBP'),chunk('VP8X',ext),chunk('ANIM',Buffer.alloc(6))]
  frames.forEach((frame,i)=>{
    const info=Buffer.alloc(16)
    info.writeUIntLE(width-1,6,3)
    info.writeUIntLE(height-1,9,3)
    info.writeUIntLE(Math.round((i+1)*1000/fps)-Math.round(i*1000/fps),12,3)
    info[15]=2
    const data=[info]
    for(let n=12;n<frame.length;){
      const size=frame.readUInt32LE(n+4),end=n+8+size+size%2
      if(['ALPH','VP8 ','VP8L'].includes(frame.toString('ascii',n,n+4)))data.push(frame.subarray(n,end))
      n=end
    }
    chunks.push(chunk('ANMF',Buffer.concat(data)))
  })
  return chunk('RIFF',Buffer.concat(chunks))
}

;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
 try {
  const page=await b.newPage()
  const url=process.env.LAB_URL||'http://127.0.0.1:5187'
  await page.route(url+'/title-bake',route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(url+'/title-bake')
  const frames=[]
  await page.exposeFunction('saveFrame',(i,src)=>{
    const data=Buffer.from(src.split(',')[1],'base64')
    frames.push(data)
    if(i%4===0)fs.writeFileSync(dir+'/pose'+i+'.webp',data)
  })
  await page.evaluate(async ({model,width,height,fps,seconds,feet,tile})=>{
    const {createStage}=await import('/src/pages/shift/figures.ts')
    const {RenMotion}=await import('/src/pages/shift/ren-motion.ts')
    const {add,unit,mul,cross}=await import('/src/pages/shift/vectors.ts')
    const {seatHeights}=await (await fetch('/src/pages/lab/komachi.json')).json()
    const {stool}=await (await fetch('/src/pages/home/quarters.json')).json()
    const stage=await createStage(['data:application/octet-stream;base64,'+model],undefined,768)
    const motion=new RenMotion({loadout:[]})
    const bind=motion.bind.bind(motion),segment=motion.segment.bind(motion)
    const {sin,cos,PI}=Math
    const ease=k=>{k=Math.min(1,Math.max(0,k));return k*k*(3-2*k)}
    const lean=a=>[0,sin(a),cos(a)]
    const diff=(a,b)=>add(a,mul(b,-1))
    const mix=(a,b,t)=>add(a,mul(diff(b,a),t))
    const c=Object.assign(document.createElement('canvas'),{width,height}).getContext('2d')
    function limb(id,a,b,pole,len){
      const d=diff(b,a),axis=unit(d),dir=unit(cross(cross(axis,pole),axis))
      const hinge=add(mix(a,b,.5),mul(dir,Math.sqrt(Math.max(0,len*len-Math.hypot(...d)**2/4))))
      segment(id,a,hinge,len)
      segment(id+1,hinge,b,len)
      return hinge
    }
    for(let frame=0;frame<seconds*fps;frame++){
      const t=frame/fps,cycle=t%3.1
      const beat=(p,a,b,r)=>ease((p-a)/r)*ease((b-p)/r)
      const eat=t<6.2?beat(cycle,.24,2.52,.83):0
      const swallow=t<6.2?beat(cycle,1.19,2.58,.44):0
      const check=beat(t,6.37,9.79,.74),screen=beat(t,7.02,9.13,.37)
      const breath=sin(t*PI*.6)
      const hip=[0,0,stool.height/.0119+14]
      const tilt=.088+.15*eat+.018*swallow+.04*check+.014*breath
      const spine=lean(tilt),neck=add(hip,mul(spine,58))
      motion.bones.fill(0)
      bind(0,hip);bind(1,hip,spine)
      const nod=.26-.12*eat+.04*swallow-.12*check
      const head=add(neck,[0,0,4])
      bind(2,head,lean(nod),unit([1,.21*check,0]))
      const mouth=add(head,[0,16.5*cos(nod)+7.8*sin(nod),7.8*cos(nod)-16.5*sin(nod)])
      bind(21,[0,0,0])
      motion.bones[21*16]=motion.bones[21*16+5]=stool.radius/.44
      motion.bones[21*16+10]=stool.height/seatHeights.stool
      const bowl=[12+4*check,48+.72*breath,92+eat*2+breath-2*check]
      bind(17,bowl);bind(18,bowl)
      // Lift clear of the rim first. Hold the tips outside the lips and
      // close the remaining distance with the noodle, never the sticks.
      const dip=add(bowl,[-1,3,14.4])
      const bite=add(mouth,[0,7,-3])
      const tip=mix(mix(dip,bite,eat),[-14,51,107],check)
      tip[2]+=sin(PI*eat)*4
      const axis=unit([-1,-.28+.43*eat,.68-.56*eat])
      const grip=add(tip,mul(axis,22))
      const y=mul(axis,-1),x=unit(cross(y,[0,0,1]))
      // Project onto the torso's forward axis. Use the runner mesh's
      // maximum jacket depth (19.3 cm) and the widest rim (16.3 cm).
      const forward=p=>p[1]*cos(tilt)-(p[2]-hip[2])*sin(tilt)
      const rim=add(bowl,[0,-16.3,11])
      const end=add(tip,mul(axis,25))
      if(Math.min(forward(rim),forward(end)-2,forward(tip)-2)<19.3)
        throw Error('Meal intersects jacket at frame '+frame)
      if(tip[1]-mouth[1]<5 || tip[2]<bowl[2]+13)
        throw Error('Chopsticks too close to face or bowl at frame '+frame)
      bind(19,tip,cross(x,y),x)
      if(eat>.02 && cycle<1.63){
        bind(20,tip)
        motion.bones[20*16+10]=Math.min(1,(tip[2]-dip[2])/25)*(1-swallow)
      }
      const sip=beat(cycle,.99,1.64,.11)
      if(eat>.99 && sip>0){
        bind(24,tip,unit(diff(tip,mouth)))
        for(let j=8;j<=10;j++)motion.bones[24*16+j]*=sip*Math.hypot(...diff(tip,mouth))/10
      }
      for(let i=0;i<2;i++){
        const s=i*2-1
        const ankle=[s*17,44+s*4,13]
        limb(3+i*3,add(hip,[s*11,0,0]),ankle,[s*.10,1,0],40)
        bind(5+i*3,ankle,lean(.15),unit([1,-s*.2,0]))
        const root=add(add(hip,mul(spine,47)),[s*22,0,0])
        // Support the bowl underneath, keeping the glove outside the ceramic.
        const palm=i?add(bowl,[4,-2,-7]):grip
        const wrist=add(palm,i?[9,-5,0]:[-5,-7,-2])
        if(Math.hypot(...diff(root,wrist))>56)throw Error('Unreachable wrist '+frame+' '+i)
        const elbow=limb(9+i*3,root,wrist,[s*.78,-.56,-1],28)
        bind(11+i*3,wrist,unit(diff(wrist,palm)))
        if(!i){
          const mount=add(mix(wrist,elbow,.25),[0,0,7])
          bind(22,mount)
          if(screen>0){
            bind(23,add(mount,[0,5,3]),lean((1-screen)*1.51))
            for(let j=8;j<=10;j++)motion.bones[23*16+j]*=screen
          }
        }
        bind(15+i,add(neck,[s*6,-12,-2]),unit([s*.22,.45+.048*sin(t*PI*.8+i),1]))
      }
      const actor=stage(0,motion.bones,1.56)
      if(actor.width!==768)throw Error('WebGL 2 required for title export')
      c.clearRect(0,0,width,height)
      const scale=tile/96
      c.drawImage(actor,feet[0]-192*scale,feet[1]-304*scale,384*scale,384*scale)
      await window.saveFrame(frame,c.canvas.toDataURL('image/webp',.88))
    }
  },{model:fs.readFileSync(dir+'/supper.bin').toString('base64'),width,height,fps,seconds,feet,tile})
  fs.writeFileSync(dir+'/renMeal.webp',animatedWebp(frames))
  fs.writeFileSync(dir+'/renMealStart.webp',frames[0])
 }finally{await b.close()}
})()
