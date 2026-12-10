const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context={window:{}};vm.createContext(context);for(const f of ['profile-field.js','channel-generator.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context);
const api=context.window.foilProfile,generator=context.window.foilChannelGenerator,w=61,h=81,profile={shape:'v',coordinates:'element',width:4,halo:2,smoothing:.8,height:3,sawAngle:0,rGamma:1,rSlope:1};
const bits=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=25;x<=35;x++)bits[y*w+x]=1;
const result=api.build(bits,w,h,profile),row=40*w,slope=3/5.5;
for(let x=25;x<30;x++){assert(Math.abs(result.gx[row+x]+slope)<1e-5,'left facet has constant descending slope');assert(Math.abs(result.gy[row+x])<1e-7)}
for(let x=31;x<=35;x++){assert(Math.abs(result.gx[row+x]-slope)<1e-5,'right facet has constant ascending slope');assert(Math.abs(result.gy[row+x])<1e-7)}
assert.equal(result.height[row+30],-3,'centerline is the groove floor');assert.equal(result.height[row+24],0,'uncut surface remains at zero');assert(Math.abs(result.gx[row+30])>.5,'center pixel chooses a facet instead of flattening the V');
const deeper=api.build(bits,w,h,{...profile,height:6});assert.equal(deeper.height[row+30],-6);assert(Math.abs(deeper.gx[row+27]-2*result.gx[row+27])<1e-5);
const widened=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=20;x<=41;x++)widened[y*w+x]=1;const wide=api.build(widened,w,h,profile);assert(Math.abs(wide.gx[row+23])<Math.abs(result.gx[row+27]),'wider groove with the same depth has shallower facets');
const unchanged=api.build(bits,w,h,{...profile,width:100,halo:99});assert.deepEqual([...unchanged.height],[...result.height],'V width comes from the actual engraving, never the old profile clamp');
const horizontal=new Uint8Array(w*h);for(let y=30;y<=40;y++)for(let x=0;x<w;x++)horizontal[y*w+x]=1;const rotated=api.build(horizontal,w,h,profile);assert(Math.abs(rotated.gy[32*w+30]+slope)<1e-5);assert(Math.abs(rotated.gy[38*w+30]-slope)<1e-5);assert(Math.abs(rotated.gx[32*w+30])<1e-7);
const rw=91,rh=91,cx=45,cy=45,ring=new Uint8Array(rw*rh);for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){const r=Math.hypot(x-cx,y-cy);if(r>=19&&r<=25)ring[y*rw+x]=1}const curve=api.build(ring,rw,rh,profile);
assert(curve.gx[cy*rw+cx+20]<0&&curve.gx[cy*rw+cx+24]>0,'inner and outer ring facets have opposing radial slopes');assert(curve.gy[(cy+20)*rw+cx]<0&&curve.gy[(cy+24)*rw+cx]>0,'ring normals turn with the curve');
assert(Math.abs(curve.gx[(cy+15)*rw+cx+15])>.05&&Math.abs(curve.gy[(cy+15)*rw+cx+15])>.05,'curved facet direction is not locked to image axes');
const pixels=new Uint8ClampedArray(w*h*4),mask=new Uint8ClampedArray(pixels.length).fill(255),geometry={u:new Float32Array(w*h),v:new Float32Array(w*h),coverage:new Uint8Array(w*h).fill(1)};for(let i=0;i<bits.length;i++){pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=bits[i]*255;pixels[i*4+3]=255}
const channel={angle:0,cycles:1,offset:0,wave:'once',min:0,max:255,axis:'horizontal',shape:'linear',reverse:false,blend:'offset',weight:.5,seed:1,phaseDirection:'cross',phaseFrequency:3,phaseOffset:0,phaseAmplitude:.9},settings={mode:'profile',overlaySource:'profile',rMode:'mask',strength:255,profile,g:channel,b:{...channel,angle:-90,axis:'vertical'}};
const rgb=generator.generate(pixels,w,h,settings,geometry,mask),g=x=>rgb[(row+x)*4+1];assert(g(27)>128&&g(33)<128,'G encodes opposing V facets');assert.equal(g(25),g(26));assert.equal(g(26),g(27));assert.equal(g(33),g(34));assert.equal(g(34),g(35));
const noWaves=generator.generate(pixels,w,h,{...settings,g:{...channel,phaseAmplitude:0},b:{...settings.b,phaseAmplitude:0}},geometry,mask);assert.deepEqual([...rgb],[...noWaves],'periodic waves cannot split V facets');
for(const value of [0,128]){const masked=generator.generate(pixels,w,h,settings,geometry,new Uint8ClampedArray(mask.length).fill(value));assert.deepEqual([...masked],[...rgb],'the mask only gates final R; it never rotates V facets')}
for(let x=25;x<=35;x++)assert.equal(rgb[(row+x)*4],255,'both facets keep the full R activation area');assert.equal(rgb[(row+24)*4],0);
assert.throws(()=>api.validate({...profile,height:0}));assert.throws(()=>api.validate({...profile,height:-1}));
for(const f of [result,deeper,wide,curve])for(const values of [f.height,f.gx,f.gy,f.halfWidth])assert([...values].every(Number.isFinite));
console.log('Passed: actual V floor, two constant-slope facets, no central flat face, depth/width geometry, rotated/curved normals, independent R and wave-free facet encoding.');
