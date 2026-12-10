const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const directory=process.argv[2];if(!directory)throw Error('Provide a diagnostic output directory');fs.mkdirSync(directory,{recursive:true});
const context={window:{},Uint8Array,Uint8ClampedArray,Int32Array,Float32Array,Float64Array};vm.createContext(context);for(const f of ['profile-field.js','channel-generator.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
const w=180,h=120,channel={angle:0,cycles:1,offset:0,wave:'once',min:128,max:255,axis:'horizontal',shape:'linear',reverse:false,blend:'offset',weight:.8,seed:1,phaseDirection:'cross',phaseFrequency:3,phaseOffset:0,phaseAmplitude:.15};
const profile={shape:'round',coordinates:'element',width:2.5,halo:1.5,smoothing:.6,height:4,sawAngle:0,rGamma:1,rSlope:1};
function save(file,rgba){const rgb=Buffer.alloc(w*h*3);for(let i=0;i<w*h;i++)for(let c=0;c<3;c++)rgb[i*3+c]=rgba[i*4+c];fs.writeFileSync(path.join(directory,file+'.ppm'),Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`),rgb]))}
for(const kind of ['line','dot','curve']){
 const source=new Uint8ClampedArray(w*h*4),mask=new Uint8ClampedArray(w*h*4).fill(255),bits=new Uint8Array(w*h),geometry={u:new Float32Array(w*h),v:new Float32Array(w*h),coverage:new Uint8Array(w*h).fill(1)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,dx=(x+10)%20-10,dy=(y+10)%20-10,curved=y+.0025*(x-w/2)**2;const on=kind==='line'?Math.abs(dx)<3:kind==='dot'?dx*dx+dy*dy<25:Math.sin(curved*Math.PI/9)>.8;bits[i]=on?1:0;source[i*4]=source[i*4+1]=source[i*4+2]=on?255:0;source[i*4+3]=255;geometry.u[i]=((x+10)%20)/20;geometry.v[i]=kind==='curve'?((curved%18)+18)%18/18:((y+10)%20)/20}
 const s={mode:'overlay',overlaySource:'profile',rMode:'profile',strength:255,profile,g:{...channel},b:{...channel,angle:-90,axis:'vertical',phaseOffset:.25}},out=context.window.foilChannelGenerator.generate(source,w,h,s,geometry,mask),height=context.window.foilProfile.build(bits,w,h,profile).profile;
 save(kind+'-source',source);save(kind+'-RGB',out);for(let c=0;c<3;c++){const gray=new Uint8ClampedArray(out.length);for(let i=0;i<w*h;i++){gray[i*4]=gray[i*4+1]=gray[i*4+2]=out[i*4+c];gray[i*4+3]=255}save(kind+'-'+'RGB'[c],gray)}
 const heightPixels=new Uint8ClampedArray(out.length);for(let i=0;i<w*h;i++){heightPixels[i*4]=heightPixels[i*4+1]=heightPixels[i*4+2]=Math.round(height[i]*255);heightPixels[i*4+3]=255}save(kind+'-height',heightPixels);
 console.log(kind+': actual generator output written');
}
