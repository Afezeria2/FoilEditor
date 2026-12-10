const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context={window:{},Uint8ClampedArray,structuredClone};vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','engraving-editor.js'),'utf8'),context);
const api=context.window.foilEngraving;
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','profile-field.js'),'utf8'),context);
const patterns=api.builtinPatterns(),fingerprints=new Set();assert.equal(patterns.length,12);
for(const p of patterns){const on=[];for(let i=0;i<p.pixels.length;i+=4){assert([0,255].includes(p.pixels[i]));assert.equal(p.pixels[i],p.pixels[i+1]);assert.equal(p.pixels[i],p.pixels[i+2]);assert.equal(p.pixels[i+3],255);on.push(p.pixels[i]/255)}assert(on.some(Boolean)&&on.some(v=>!v),p.name+' has both engraving and empty space');fingerprints.add(p.width+'x'+p.height+':'+on.join(''));
 const settings={angle:0,density:1,elementSize:p.width,baseWidth:100};for(const [x,y] of [[.5,.5],[3.5,8.5],[15.5,19.5]]){const v=api.sample(p,x,y,settings,100);assert.equal(v,api.sample(p,x+p.width,y,settings,100));assert.equal(v,api.sample(p,x,y+p.height,settings,100))}
 const field=context.window.foilProfile.build(Uint8Array.from(on),p.width,p.height,{shape:'v',coordinates:'element',width:4,halo:2,smoothing:.8,height:3,sawAngle:0,rGamma:1,rSlope:1});assert([...field.gx,...field.gy,...field.height].every(Number.isFinite),p.name+' generates finite V facets');
}assert.equal(fingerprints.size,12,'new brush styles are distinct');
const pixels=new Uint8ClampedArray([0,0,0,255,255,255,255,255,127,127,127,255,128,128,128,255,255,255,255,0,255,255,255,128]);
const blackWhite=api.binary(pixels,128);assert.deepEqual([...blackWhite].filter((_,i)=>i%4===0),[0,255,0,255,0,255]);
for(let i=0;i<blackWhite.length;i+=4){assert([0,255].includes(blackWhite[i]));assert.equal(blackWhite[i],blackWhite[i+1]);assert.equal(blackWhite[i],blackWhite[i+2]);assert.equal(blackWhite[i+3],255)}
assert.deepEqual([...api.binary(pixels,128,true)].filter((_,i)=>i%4===0),[255,0,255,0,255,0]);
const engraving=new Uint8ClampedArray([255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255]);
const mask=new Uint8ClampedArray([0,0,0,255,127,127,127,255,128,128,128,255,255,255,255,255]);
assert.deepEqual([...api.constrain(engraving,mask,128)].filter((_,i)=>i%4===0),[0,0,255,255]);
assert.deepEqual([...api.constrain(engraving,mask,1)].filter((_,i)=>i%4===0),[0,255,255,255]);
assert.deepEqual([...api.constrain(engraving,mask,-1)].filter((_,i)=>i%4===0),[0,255,255,255]);
assert.deepEqual([...engraving],[255,255,255,255,255,255,255,255,255,255,255,255,255,255,255,255]);
const whiteMask=new Uint8ClampedArray(16).fill(255);assert.deepEqual([...api.constrain(engraving,whiteMask,128)],[...engraving],'mask changes restore original engraving');
// Repainting replaces the complete region, including the pattern's black pixels.
const repainted=new Uint8ClampedArray(16).fill(255),region=new Uint8ClampedArray([0,0,0,0,0,0,0,255,0,0,0,255,0,0,0,0]);
api.paintRegion(repainted,region,x=>x<2?0:255,4,1,false);
assert.deepEqual([...repainted].filter((_,i)=>i%4===0),[255,0,255,255],'new pattern clears old white marks only inside its region');
api.paintRegion(repainted,region,()=>255,4,1,true);
assert.deepEqual([...repainted].filter((_,i)=>i%4===0),[255,0,0,255],'eraser respects region boundaries');
const asset={width:4,height:4,pixels:new Uint8ClampedArray(64)};for(let y=0;y<4;y++){const i=(y*4+2)*4;asset.pixels[i]=asset.pixels[i+1]=asset.pixels[i+2]=255;asset.pixels[i+3]=255}
const settings={angle:0,density:1,elementSize:20,baseWidth:100};
assert.equal(api.sample(asset,1,7,settings,100),255);
assert.equal(api.sample(asset,7,1,settings,100),0);
assert.equal(api.sample(asset,7,1,{...settings,angle:90},100),255,'rotation changes engraving direction');
assert.equal(api.sample(asset,11,7,settings,100),0);
assert.equal(api.sample(asset,11,7,{...settings,density:2},100),255,'increased density adds repetitions without resizing the element');
assert.equal(api.sample(asset,21,7,settings,100),255,'pattern tiles consistently');
assert.equal(api.sample(asset,2,14,settings,200),255,'normalized operations scale with canvas');
const uv=api.elementCoordinates(asset,1,7,settings,100),rotatedUV=api.elementCoordinates(asset,-7,1,{...settings,angle:90},100),scaledUV=api.elementCoordinates(asset,2,14,settings,200);
assert(Math.abs(uv.u-rotatedUV.u)<1e-6&&Math.abs(uv.v-rotatedUV.v)<1e-6,'local element coordinates rotate with the brush');
assert(Math.abs(uv.u-scaledUV.u)<1e-6&&Math.abs(uv.v-scaledUV.v)<1e-6,'local element coordinates survive canvas resizing');
// At density 1, changing scale must never introduce gaps along an edge-to-edge line.
for(const size of [2,5,10,20,40,65])for(let y=-120;y<=120;y+=.75){assert.equal(api.sample(asset,size/8,y,{...settings,elementSize:size},100),255,'line stays continuous at every scale')}
assert.equal(api.sample(asset,20/3+1,3,settings,100),0);
assert.equal(api.sample(asset,20/3+1,3,{...settings,density:3},100),255,'density 3 repeats within one unchanged element width');
// Compare rectangular, rotated overlapping tiles against independently placed full-size stamps.
const rect={width:4,height:8,pixels:new Uint8ClampedArray(4*8*4)};
for(let y=0;y<8;y++)for(let x=0;x<4;x++)if(x===2||y===6)rect.pixels[(y*4+x)*4]=255;
function reference(x,y,s){const rad=s.angle*Math.PI/180,u=x*Math.cos(rad)+y*Math.sin(rad),v=-x*Math.sin(rad)+y*Math.cos(rad),sw=s.elementSize,sh=sw*2,dx=sw/s.density,dy=sh/s.density;for(let row=-20;row<=20;row++)for(let col=-20;col<=20;col++){const tx=(u-col*dx)/sw+.5,ty=(v-row*dy)/sh+.5;if(tx>=0&&tx<1&&ty>=0&&ty<1&&rect.pixels[(Math.floor(ty*8)*4+Math.floor(tx*4))*4]===255)return 255}return 0}
for(const angle of [0,17,90,-60])for(const density of [.5,1,1.4,3])for(const size of [12,28])for(const [x,y] of [[1.37,3.82],[-18.43,21.17],[26.13,-23.79],[38.33,47.87]]){const s={...settings,angle,density,elementSize:size};assert.equal(api.sample(rect,x,y,s,100),reference(x,y,s),'rectangular tiles use width and height separately while preserving overlapping pixels')}
const project={version:1,width:100,height:100,assets:[{id:'a',name:'元素',png:'data:image/png;base64,AAAA'}],operations:[{tool:'brush',erase:false,points:[{x:.5,y:.5}],settings:{...settings,asset:'a',brushSize:10}}]};
// Regression: fractional-size circles must be identical in EVERY tile, not form beat patterns.
const circle={width:32,height:32,pixels:new Uint8ClampedArray(32*32*4)};
for(let y=0;y<32;y++)for(let x=0;x<32;x++)if((x+.5-16)**2+(y+.5-16)**2<=25)circle.pixels[(y*32+x)*4]=255;
for(const factor of [.07,.1,.18,.37,.65,1,1.23]){
 const size=32*factor,period=Math.max(1,Math.round(size)),s={...settings,elementSize:size};
 const tile=api.resizeElement(circle,period,period);assert(tile.pixels.some((v,i)=>i%4===0&&v===255),'small dots survive reduction');
 let count=0;
 for(let y=0;y<100;y++)for(let x=0;x<100;x++){const v=api.sample(circle,x+.5,y+.5,s,100);count+=v/255;assert.equal(v,api.sample(circle,x+period+.5,y+.5,s,100),'adjacent columns use identical tiles');assert.equal(v,api.sample(circle,x+.5,y+period+.5,s,100),'adjacent rows use identical tiles')}
 assert(count>0);for(let i=0;i<tile.pixels.length;i+=4){assert([0,255].includes(tile.pixels[i]));assert.equal(tile.pixels[i+3],255)}
}
api.validateProject(project);
for(const change of [d=>d.operations[0].settings.density=0,d=>d.operations[0].settings.asset='missing',d=>d.operations[0].points[0].x=NaN,d=>d.assets[0].png='https://example.com/a.png']){const bad=structuredClone(project);change(bad);assert.throws(()=>api.validateProject(bad))}
vm.runInContext(fs.readFileSync(path.join(__dirname,'..','parameter-policy.js'),'utf8'),context);
for(const id of ['engraveDensity','engraveScale','engraveBrushRadius']){const accepts=v=>context.window.foilParameters.accepts({id,value:String(v),dataset:{}},v);assert(!accepts(0));assert(!accepts(-1));assert(accepts(.01));assert(accepts(100000))}
console.log('Passed: binary brush conversion, alpha/inversion, binary mask clipping and restoration, tiling, brush angle/density, canvas scaling, project validation and positive-only dimensions.');
