const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context={window:{},Uint8ClampedArray,Uint8Array,Int32Array,Float32Array,Float64Array};vm.createContext(context);
for(const file of ['profile-field.js','channel-generator.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),context);
const field=context.window.foilProfile,generator=context.window.foilChannelGenerator;
for(const [w,h] of [[1,1],[9,7],[3,11],[12,4]]){
 const bits=new Uint8Array(w*h);for(let i=0;i<bits.length;i++)bits[i]=(i*37%11)<4?1:0;
 for(const feature of [0,1]){const actual=field.distances(bits,w,h,feature);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let expected=Infinity;for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(bits[yy*w+xx]===feature)expected=Math.min(expected,Math.hypot(xx-x,yy-y));assert(Math.abs(actual[y*w+x]-expected)<1e-5||actual[y*w+x]===expected,'distance transform agrees with exhaustive Euclidean search')}}
}
const w=33,h=25,bits=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=13;x<=19;x++)bits[y*w+x]=1;
const profile={shape:'round',coordinates:'element',width:3.5,halo:2,smoothing:.6,height:4,sawAngle:0,rGamma:1,rSlope:1};
const center=12*w;
const distances=field.signedDistance(bits,w,h);assert.equal(distances[center+16],3.5);assert.equal(distances[center+12],-.5);assert.equal(distances[center+13],.5);
const round=field.build(bits,w,h,profile),triangle=field.build(bits,w,h,{...profile,shape:'triangle'}),saw=field.build(bits,w,h,{...profile,shape:'saw',smoothing:0});
assert(round.height[center+16]>round.height[center+13]);assert(round.gx[center+13]>0);assert(round.gx[center+19]<0);
assert(Math.abs(round.height[center+13]-round.height[center+19])<1e-6);assert.notEqual(saw.height[center+13],saw.height[center+19],'saw profile has directed asymmetric sides');
assert.notEqual(round.height[center+13],triangle.height[center+13]);assert(round.height[center+12]>0,'halo crosses the black groove boundary');
const flat=field.build(bits,w,h,{...profile,height:0});assert(flat.gx.every(v=>v===0));assert(flat.gy.every(v=>v===0));
const full=field.build(new Uint8Array(9).fill(1),3,3,profile);assert([...full.height].every(Number.isFinite),'full-white canvas has a well-defined exterior boundary');
const pixels=new Uint8ClampedArray(w*h*4),mask=new Uint8ClampedArray(w*h*4).fill(255),geometry={u:new Float32Array(w*h),v:new Float32Array(w*h),coverage:new Uint8Array(w*h).fill(1)};
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=bits[i]*255;pixels[i*4+3]=255;geometry.u[i]=(x+.5)/w;geometry.v[i]=(y+.5)/h}
const channel={angle:0,cycles:1,offset:0,wave:'once',min:0,max:255,axis:'horizontal',shape:'linear',reverse:false,blend:'offset',weight:.7,seed:1,phaseDirection:'cross',phaseFrequency:3,phaseOffset:0,phaseAmplitude:0};
const s={mode:'profile',overlaySource:'profile',rMode:'profile',strength:255,profile,g:{...channel},b:{...channel,angle:-90,axis:'vertical'}};
const at=(out,x,y,ch)=>out[(y*w+x)*4+ch];let out=generator.generate(pixels,w,h,s,geometry,mask);
assert(at(out,16,12,0)>at(out,13,12,0),'R height creates non-binary intensity');assert(at(out,13,12,1)<128);assert(at(out,19,12,1)>128,'opposite ridge slopes encode opposite G angles');
assert.equal(at(out,12,12,0),0);assert.notEqual(at(out,12,12,1),Math.round(255*generator.spatial(12,12,w,h,s.g)),'black grooves can carry local angle variation');
const binaryR=generator.generate(pixels,w,h,{...s,rMode:'mask'},geometry,mask),slopeR=generator.generate(pixels,w,h,{...s,rMode:'slope'},geometry,mask);
assert.equal(at(binaryR,13,12,0),255);assert.notEqual(at(out,13,12,0),255);assert.notEqual(at(slopeR,16,12,0),at(out,16,12,0));
const micro=generator.generate(pixels,w,h,{...s,rMode:'mask',g:{...channel,phaseAmplitude:.3},b:{...s.b,phaseAmplitude:.2}},geometry,mask);
assert.equal(at(micro,15,12,0),255);assert.notEqual(at(micro,15,12,1),at(binaryR,15,12,1),'microphase varies independently of R strength');
const off=new Uint8ClampedArray(mask.length);const blocked=generator.generate(pixels,w,h,s,geometry,off);assert.equal(at(blocked,13,12,0),at(out,13,12,0),'R is still unmasked until shared composition');assert.equal(at(blocked,13,12,1),Math.round(255*generator.spatial(13,12,w,h,s.g)),'excluded regions retain only spatial base');
const half=new Uint8ClampedArray(mask.length).fill(128),attenuated=generator.generate(pixels,w,h,s,geometry,half);assert.equal(at(attenuated,13,12,0),at(out,13,12,0),'grayscale mask is not pre-applied to R');
const noCoverage={...geometry,coverage:new Uint8Array(w*h)};const outside=generator.generate(pixels,w,h,s,noCoverage,mask);assert.equal(at(outside,13,12,1),at(blocked,13,12,1),'unpainted canvas has no local texture');
assert.throws(()=>generator.generate(pixels,w,h,s,null,mask),/局部坐标/);assert.throws(()=>field.validate({...profile,width:0}));assert.throws(()=>field.validate({...profile,smoothing:-1}));
for(const item of [round,triangle,saw])for(const array of [item.distance,item.profile,item.height,item.gx,item.gy])assert([...array].every(Number.isFinite));
console.log('Passed: exact EDT, boundaries, round/triangle/directed saw, smooth ridge slopes, independent R, black-valley angles, local phase, drawing coverage and single-mask R semantics.');
