const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
class Canvas{
 constructor(w=1,h=1,bytes){this.width=w;this.height=h;this.bytes=new Uint8ClampedArray(bytes||w*h*4)}
 getContext(){return {putImageData:d=>{this.bytes=new Uint8ClampedArray(d.data)},getImageData:()=>({data:this.bytes}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),drawImage:c=>{this.bytes=new Uint8ClampedArray(c.bytes)}}}
}
const context={window:{},document:{createElement:()=>new Canvas()},Uint8ClampedArray,ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}},Event:class{constructor(type){this.type=type}}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','image-import.js'),'utf8'),context);
const images=context.window.foilImages;
const bytes=new Uint8ClampedArray([10,80,230,255,210,40,90,128]);
const reds=images.extract(bytes,'r'),greens=images.extract(bytes,'g'),blues=images.extract(bytes,'b');
assert.deepEqual([...reds],[10,10,10,255,210,210,210,255]);
assert.deepEqual([...greens],[80,80,80,255,40,40,40,255]);
assert.deepEqual([...blues],[230,230,230,255,90,90,90,255]);
assert.deepEqual([...images.extract(bytes,'a')],[255,255,255,255,128,128,128,255]);
const maskInput=new Uint8ClampedArray([255,255,255,255,0,0,0,255,128,128,128,128]);
assert.deepEqual([...images.mask(maskInput,'luminance',false)].filter((_,i)=>i%4===0),[255,0,64]);
assert.deepEqual([...images.mask(maskInput,'luminance',true)].filter((_,i)=>i%4===0),[0,255,191]);
assert.deepEqual([...images.mask(maskInput,'a',false)].filter((_,i)=>i%4===0),[255,255,128]);
assert.throws(()=>images.extract(bytes,'invalid'));
const controls=new Map();context.$g=id=>{if(!controls.has(id))controls.set(id,{value:id==='width'?2:id==='height'?1:'',dispatchEvent(){}});return controls.get(id)};
Object.assign(context,{work:{r:new Canvas(2,1),g:new Canvas(2,1),b:new Canvas(2,1),rgb:new Canvas(2,1)},liveWork:{r:new Canvas(2,1),g:new Canvas(2,1),b:new Canvas(2,1)},configs:{r:{},g:{},b:{}},uploadedImages:{},showPreview:()=>{context.previews=(context.previews||0)+1}});
context.window.foilParameters={valid:()=>true};let updates=0;context.window.dispatchEvent=e=>{if(e.type==='foil:updated')updates++};
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),hook=html.match(/window\.importFoilChannels=\(image,channels,source\)=>\{[\s\S]*?\n\};/);
assert(hook,'import entry point is wired');vm.runInContext(hook[0],context);
context.window.importFoilChannels(new Canvas(2,1,bytes),'rgb','luminance');
assert.deepEqual([...context.work.rgb.bytes],[10,80,230,255,210,40,90,255]);
assert.equal(context.previews,1);assert.equal(updates,1);
const beforeR=[...context.work.r.bytes],beforeB=[...context.work.b.bytes];
context.window.importFoilChannels(new Canvas(2,1,[1,2,33,255,4,5,66,255]),'g','b');
assert.deepEqual([...context.work.r.bytes],beforeR);assert.deepEqual([...context.work.b.bytes],beforeB);
assert.deepEqual([...context.work.rgb.bytes],[10,33,230,255,210,66,90,255]);
const before=[...context.work.rgb.bytes];assert.throws(()=>context.window.importFoilChannels(new Canvas(3,1),'r','r'),/尺寸/);assert.deepEqual([...context.work.rgb.bytes],before);
context.window.importFoilChannels(new Canvas(3,1,[1,2,3,255,4,5,6,255,7,8,9,255]),'rgb','luminance');
assert.equal(context.$g('width').value,3);assert.equal(context.work.rgb.width,3);
assert.deepEqual([...context.work.rgb.bytes],[1,2,3,255,4,5,6,255,7,8,9,255]);
console.log('Passed: exact RGB split/recombine, single-channel isolation, dimension validation, image sizing, mask grayscale/alpha/inversion and immediate preview updates.');
const resize=html.match(/window\.resizeFoilCard=\(\)=>\{[\s\S]*?\n\};/);assert(resize,'card resize entry point is wired');
vm.runInContext(resize[0],context);
context.$g('width').value='640';context.$g('height').value='960';context.window.resizeFoilCard();
for(const c of [...Object.values(context.work),...Object.values(context.liveWork)]){assert.equal(c.width,640);assert.equal(c.height,960)}
for(const value of ['0','-1','1.5','','Infinity']){context.$g('width').value=value;assert.throws(()=>context.window.resizeFoilCard(),/整数像素/);assert.equal(context.work.rgb.width,640)}
assert.equal((html.match(/id="width"/g)||[]).length,1);assert.equal((html.match(/id="height"/g)||[]).length,1);
assert(html.indexOf('id="cardDimensions"')<html.indexOf('id="gbEditor"'));
console.log('Passed: card-wide resize updates every committed/live channel, rejects invalid dimensions before mutation, and reuses one visible dimension control pair.');
