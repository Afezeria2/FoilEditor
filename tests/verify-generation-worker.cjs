const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),{Worker}=require('node:worker_threads');
async function main(){
 const html=fs.readFileSync(path.join(__dirname,'..','foil-editor.html'),'utf8'),match=html.match(/window\.foilGenerationWorkerSource=("(?:[^"\\]|\\.)*");<\/script>/);assert(match,'standalone embeds a worker without fetching external files');const source=JSON.parse(match[1]);
 const context={window:{}};vm.createContext(context);
 // Use the modules directly for the expected output; run the exact embedded source in a real thread.
 for(const file of ['profile-field.js','channel-generator.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context);
 const w=33,h=25,pixels=new Uint8ClampedArray(w*h*4),mask=new Uint8ClampedArray(pixels.length).fill(255),coordinates={u:new Float32Array(w*h),v:new Float32Array(w*h),coverage:new Uint8Array(w*h).fill(1)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,v=x%12<4?255:0;pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=v;pixels[i*4+3]=255;coordinates.u[i]=(x%12)/12;coordinates.v[i]=(y%12)/12}
 const p={angle:0,cycles:1,offset:0,wave:'once',min:128,max:255,axis:'horizontal',shape:'linear',reverse:false,blend:'offset',weight:.5,seed:1,phaseDirection:'cross',phaseFrequency:3,phaseOffset:0,phaseAmplitude:.15},settings={mode:'overlay',overlaySource:'profile',rMode:'mask',strength:255,profile:{shape:'v',coordinates:'element',width:4,halo:2,smoothing:.8,height:4,sawAngle:0,rGamma:1,rSlope:1},g:p,b:{...p,angle:-90,phaseOffset:.25}};
 const expected=context.window.foilChannelGenerator.generate(pixels,w,h,settings,coordinates,mask);
 const bridge="const {parentPort}=require('node:worker_threads');globalThis.self=globalThis;self.postMessage=(d,t)=>parentPort.postMessage(d,t);parentPort.on('message',data=>self.onmessage({data}));\n";
 const worker=new Worker(bridge+source,{eval:true});
 try{
  const send=data=>new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject);worker.postMessage(data)});
  const good=await send({id:1,pixels,width:w,height:h,settings,coordinates,mask});assert.equal(good.id,1);assert.deepEqual([...good.pixels],[...expected]);
  const bad=await send({id:2,pixels:new Uint8ClampedArray(pixels.length),width:w,height:h,settings,coordinates,mask});assert.equal(bad.id,2);assert.match(bad.error,/没有白色/);
  assert.equal(pixels.byteLength,w*h*4,'source data remains owned by the main thread');
  if(process.argv.includes('--benchmark')){const width=1038,height=1516,big=new Uint8ClampedArray(width*height*4),bigMask=new Uint8ClampedArray(big.length).fill(255),uv={u:new Float32Array(width*height),v:new Float32Array(width*height),coverage:new Uint8Array(width*height).fill(1)};for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x,v=(y+Math.round(.0003*(x-width/2)**2))%24<4?255:0;big[i*4]=big[i*4+1]=big[i*4+2]=v;big[i*4+3]=255;uv.u[i]=(x%32)/32;uv.v[i]=(y%32)/32}const started=performance.now(),output=await send({id:3,pixels:big,width,height,settings,coordinates:uv,mask:bigMask});assert(!output.error,output.error);assert.equal(output.pixels.length,big.length);console.log('Actual background worker: 1038x1516 completed in '+Math.round(performance.now()-started)+'ms')}
 }finally{await worker.terminate()}
 console.log('Passed: exact bundled worker output, transferable result, source preservation and worker error reporting.');
}
main().catch(err=>{console.error(err);process.exitCode=1});
