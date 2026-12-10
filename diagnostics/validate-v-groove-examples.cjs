const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const directory=process.argv[2];if(!directory)throw Error('Provide a diagnostic output directory');fs.mkdirSync(directory,{recursive:true});
const context={window:{}};vm.createContext(context);for(const f of ['profile-field.js','channel-generator.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
const w=180,h=120,profile={shape:'v',coordinates:'element',width:4,halo:2,smoothing:.8,height:3,sawAngle:0,rGamma:1,rSlope:1},channel={angle:0,cycles:1,offset:0,wave:'once',min:0,max:255,axis:'horizontal',shape:'linear',reverse:false,blend:'offset',weight:.5,seed:1,phaseDirection:'cross',phaseFrequency:3,phaseOffset:0,phaseAmplitude:0};
function save(file,rgba){const rgb=Buffer.alloc(w*h*3);for(let i=0;i<w*h;i++)for(let c=0;c<3;c++)rgb[i*3+c]=rgba[i*4+c];fs.writeFileSync(path.join(directory,file+'.ppm'),Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),rgb]))}
for(const kind of ['straight','curve','ring']){
 const source=new Uint8ClampedArray(w*h*4),bits=new Uint8Array(w*h),mask=new Uint8ClampedArray(source.length).fill(255),geometry={u:new Float32Array(w*h),v:new Float32Array(w*h),coverage:new Uint8Array(w*h).fill(1)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,on=kind==='straight'?Math.abs(x-90)<=5:kind==='curve'?Math.abs(y-(40+.004*(x-90)**2))<=4:Math.abs(Math.hypot(x-90,y-60)-34)<=4;bits[i]=on?1:0;source[i*4]=source[i*4+1]=source[i*4+2]=on?255:0;source[i*4+3]=255}
 const s={mode:'profile',overlaySource:'profile',rMode:'mask',strength:255,profile,g:channel,b:{...channel,angle:-90,axis:'vertical'}},out=context.window.foilChannelGenerator.generate(source,w,h,s,geometry,mask),field=context.window.foilProfile.build(bits,w,h,profile);
 save(kind+'-source',source);save(kind+'-RGB',out);for(const [ch,c] of [['G',1],['B',2]]){const a=new Uint8ClampedArray(out.length);for(let i=0;i<w*h;i++){a[i*4]=a[i*4+1]=a[i*4+2]=out[i*4+c];a[i*4+3]=255}save(kind+'-'+ch,a)}
 for(const sign of [-1,1]){const a=new Uint8ClampedArray(out.length),lx=sign*.8,ly=.25,lz=1,len=Math.hypot(lx,ly,lz);for(let i=0;i<w*h;i++){const gx=field.gx[i],gy=field.gy[i],norm=Math.hypot(gx,gy,1),light=Math.max(0,(-gx*lx-gy*ly+lz)/norm/len),v=Math.round(255*(.1+.9*light));a[i*4]=a[i*4+1]=a[i*4+2]=v;a[i*4+3]=255}save(kind+(sign<0?'-left-light':'-right-light'),a)}
 if(kind==='straight')fs.writeFileSync(path.join(directory,'cross-section.json'),JSON.stringify({depth:profile.height,section:Array.from({length:29},(_,i)=>({x:i+76,height:field.height[60*w+i+76],gx:field.gx[60*w+i+76]}))}));
 console.log(kind+': V-groove fields and two opposite-light diagnostic views written');
}
