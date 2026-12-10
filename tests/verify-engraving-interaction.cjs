async function main(){
// Exercise the real event handlers with a DOM/canvas fixture; this is not a browser visual test.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const elements=new Map(),created=[],draws=[],lineWidths=[],blobs=[];
class Element{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.style={};this.dataset={};this.attributes={};this.children=[];this.width=100;this.height=200;this.value='';this.checked=false;this.hidden=false;created.push(this)}
 set id(id){this._id=id;elements.set(id,this)}get id(){return this._id}
 set innerHTML(html){this.html=html;this.parsed=[];for(const m of html.matchAll(/<(input|select|canvas|button|p|div|fieldset)\b([^>]*\bid="([^"]+)"[^>]*)>/g)){const e=new Element(m[1]);e.id=m[3];e.parentElement=new Element('label');this.parsed.push(e);e.value=m[2].match(/\bvalue="([^"]*)"/)?.[1]||'';e.checked=/\bchecked\b/.test(m[2]);if(m[1]==='select')e.value=html.slice(m.index+m[0].length).split('</select>')[0].match(/<option value="([^"]*)"/)?.[1]||''}}
 append(e){this.children.push(e)}replaceChildren(){this.children=[]}before(){}setAttribute(k,v){this.attributes[k]=v}setPointerCapture(){}click(){this.onclick?.()}addEventListener(){}scrollIntoView(){}querySelector(){return new Element()}querySelectorAll(s){return s==='input,select'?(this.parsed||[]).filter(e=>['INPUT','SELECT'].includes(e.tagName)):[]}
 getBoundingClientRect(){return {left:20,top:40,width:50,height:100}}
 getContext(){if(this.ctx)return this.ctx;const owner=this;let lw=1;this.ctx={globalAlpha:1,fillStyle:'black',clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},arc(){},stroke(){},fill(){},fillRect(){},drawImage(image){draws.push({owner,image,alpha:this.globalAlpha})},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(d){owner.pixels=d.data},getImageData(){return {data:owner.pixels||new Uint8ClampedArray(owner.width*owner.height*4)}},set lineWidth(v){lw=v;lineWidths.push(v)},get lineWidth(){return lw}};return this.ctx}
 toDataURL(){return 'data:image/png;base64,AAAA'}
}
const layout=new Element(),globalPanel=new Element(),body=new Element(),head=new Element();
for(const id of ['rgbPreview','foilEffectPanel']){const e=new Element();e.id=id}
const events=new Map(),art={reference:true};
const context={window:{addEventListener(type,fn){events.set(type,fn)}},document:{getElementById:id=>elements.get(id),createElement:tag=>new Element(tag),querySelector:s=>s==='.layout'?layout:globalPanel,body,head},foilParameters:{valid:()=>true},foilMask:{art,render(w,h){const c=new Element('canvas');c.width=w;c.height=h;c.pixels=new Uint8ClampedArray(w*h*4).fill(255);return c}},Uint8ClampedArray,structuredClone,requestAnimationFrame:fn=>{fn()},ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}}};
context.Blob=class{constructor(parts){this.parts=parts;blobs.push(this)}};context.URL={createObjectURL:()=> 'blob:test',revokeObjectURL(){}};context.setTimeout=fn=>fn();context.Event=class{constructor(type){this.type=type}};context.window.dispatchEvent=()=>{};
context.window.foilViewport={metrics:c=>c.getBoundingClientRect(),point(c,e){const r=c.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}},scale:c=>c.getBoundingClientRect().width/c.width,panning:()=>false,contains(c,x,y){const r=c.getBoundingClientRect();return x>=r.left&&y>=r.top&&x<=r.left+r.width&&y<=r.top+r.height}};
context.foilImages={data:c=>c.getContext('2d').getImageData().data,fromPixels(data,w,h){const c=new Element('canvas');c.width=w;c.height=h;c.pixels=data;return c}};
vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','engraving-editor.js'),'utf8'),context);context.window.foilEngraving.mount();
const el=id=>elements.get(id),view=el('engraveCanvas'),api=context.window.foilEngraving,realSnapshot=api.snapshot;
el('openEngraving').onclick();assert(el('engraveArt').checked,'uploaded card art is visible by default');
const brushes=el('engraveElements').children;assert.equal(brushes.length,15);assert(brushes.every(b=>b.children[0].tagName==='IMG'),'brush choices are images');assert.equal(brushes[0].attributes['aria-pressed'],'true');
brushes[1].onclick();assert.equal(brushes[1].attributes['aria-pressed'],'true');assert.equal(brushes[0].attributes['aria-pressed'],'false');assert(el('engraveSelected').textContent.includes('短刻线'));
el('engraveScale').value='2';
assert(draws.some(d=>d.owner===view&&d.image===art&&d.alpha===.3),'default art opacity is 30%');
el('engraveArtOpacity').value='70';el('engraveArtOpacity').oninput();assert(draws.some(d=>d.owner===view&&d.image===art&&d.alpha===.7),'opacity input changes card rendering');
const ring=created.find(e=>e.className==='engrave-brush-cursor');assert(ring);
view.onpointermove({clientX:40,clientY:80});assert(!ring.hidden);assert.equal(ring.style.width,'30px');assert.equal(ring.style.height,'30px');
el('engraveBrushRadius').value='8';el('engraveBrushRadius').oninput();assert.equal(ring.style.width,'8px','radius scales to CSS pixels');
view.onpointerdown({button:0,clientX:40,clientY:80,pointerId:1});assert(lineWidths.includes(16),'radius 8 paints diameter 16');view.onpointerup();
assert(el('engraveStatus').textContent.includes('1 个绘制区域'));
view.onpointerleave();assert(ring.hidden);
el('engraveTool').value='polygon';el('engraveTool').onchange();
for(const [x,y] of [[30,60],[60,60],[60,130]])view.onpointerdown({button:0,clientX:x,clientY:y,pointerId:1});
assert(el('engraveStatus').textContent.includes('1 个绘制区域'),'polygon remains pending until closed');
view.onpointerdown({button:0,clientX:31,clientY:61,pointerId:1});assert(el('engraveStatus').textContent.includes('2 个绘制区域'),'clicking first vertex commits polygon without button');assert(ring.hidden);
el('engraveSave').onclick();const saved=JSON.parse(blobs.at(-1).parts[0]);assert.equal(saved.operations[0].settings.asset,'dash');assert.equal(saved.operations[0].settings.elementSize,64,'2x scale doubles original 32px element width');assert.equal(saved.operations[0].settings.density,1,'scale leaves repetition density unchanged');
assert(!api.closesPolygon([{x:0,y:0},{x:1,y:0}],{x:0,y:0},{width:50,height:100}),'cannot close fewer than 3 vertices');
assert(api.closesPolygon([{x:0,y:0},{x:1,y:0},{x:1,y:1}],{x:.1,y:0},{width:50,height:100}),'closure tolerance uses displayed pixels');
assert(!api.closesPolygon([{x:0,y:0},{x:1,y:0},{x:1,y:1}],{x:.5,y:0},{width:50,height:100}));
el('engraveBack').onclick();assert(ring.hidden);assert.equal(layout.style.display,'');
console.log('Passed: thumbnail brush selection, independent scale and density, saved brush settings, card opacity, circular cursor/radius, polygon closure and cleanup.');
// Exercise generation UI -> shared RGB import -> result preview with the real generator handlers.
const source=new Uint8ClampedArray(3*3*4).fill(255);context.foilEngraving=api;api.snapshot=()=>({width:3,height:3,pixels:source,coordinates:{u:new Float32Array(9).fill(.5),v:new Float32Array(9).fill(.5),coverage:new Uint8Array(9).fill(1)}});context.foilMask.compose=c=>c;let applied;
let applyCount=0;context.window.importFoilChannels=(c,channels)=>{applyCount++;applied={c,channels}};
const assignedLayers=[];context.window.foilLayers={compose:c=>c,assignGenerated:(i,c)=>{assignedLayers[i]=c}};
context.window.foilGenerationWorkerSource='fixture';context.Worker=class{postMessage(m){Promise.resolve().then(()=>{try{const pixels=context.window.foilChannelGenerator.generate(m.pixels,m.width,m.height,m.settings,m.coordinates,m.mask);this.onmessage({data:{id:m.id,pixels}})}catch(err){this.onmessage({data:{id:m.id,error:err.message}})}})}terminate(){}};vm.runInContext(fs.readFileSync(path.join(__dirname,'..','profile-field.js'),'utf8'),context);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','channel-generator.js'),'utf8'),context);context.window.foilChannelGenerator.mount();
for(const mode of ['spatial','profile','internal','overlay','region']){el('genRMode').value='mask';el('genMode').value=mode;el('genMode').onchange();await el('genRun').onclick();assert(el('genStatus').textContent.includes('RGB 通道已生成'),el('genStatus').textContent);assert.equal(applied.channels,'rgb');assert.equal(applied.c.width,3);assert.equal(applied.c.height,3);assert.equal(applied.c.pixels[0],255);assert.equal(el('genPreview').width,3)}
el('genPreviewChannel').value='r';context.foilImages.channel=c=>c;el('genPreviewChannel').onchange();assert.equal(el('genPreview').height,3);
const firstLayer=assignedLayers[0],beforeSecond=applyCount;el('genTargetLayer').value='1';await el('genRun').onclick();assert(assignedLayers[1]);assert.equal(assignedLayers[0],firstLayer);assert.equal(applyCount,beforeSecond,'second-layer generation never replaces the first editor map');el('genTargetLayer').value='0';
el('genProfileShape').value='round';el('genProfileShape').onchange();el('genMode').value='profile';el('genMode').onchange();await el('genRun').onclick();el('rgbPreview').width=el('rgbPreview').height=3;
const previousCount=applyCount;await events.get('foil:mask-changed')();assert.equal(applyCount,previousCount+1,'mask edits regenerate local angles for the active generated result');
events.get('foil:channels-imported')();const detachedCount=applyCount;await events.get('foil:mask-changed')();assert.equal(applyCount,detachedCount,'mask edits never overwrite an externally imported channel map');
const beforeConcurrentImport=applyCount,pendingGeneration=el('genRun').onclick();events.get('foil:channels-imported')();await pendingGeneration;assert.equal(applyCount,beforeConcurrentImport,'an in-flight worker never overwrites a newer imported map');
console.log('Passed: generation UI modes apply RGB through shared import and refresh channel previews.');
// Whole-map upload is separate from brush-element upload and retains the original for re-thresholding.
api.snapshot=realSnapshot;el('rgbPreview').width=el('rgbPreview').height=4;realSnapshot();context.foilImages.load=async file=>file.canvas;
const picture=new Element('canvas');picture.width=picture.height=2;picture.pixels=new Uint8ClampedArray([255,255,255,255,100,100,100,255,255,0,0,255,255,255,255,0]);
await el('engraveImageFile').onchange({target:{files:[{name:'engraving.png',canvas:picture}],value:'file'}});let snap=realSnapshot();assert.equal(snap.pixels[0],255);assert.equal(snap.pixels[(3*4+3)*4],0);assert(snap.coordinates.coverage.every(v=>v===1));for(let i=0;i<snap.pixels.length;i+=4)assert([0,255].includes(snap.pixels[i]));
el('engraveImageThreshold').value='300';el('engraveImageConvert').onclick();assert(realSnapshot().pixels.every((v,i)=>i%4===3||v===0));el('engraveUndo').onclick();assert.equal(realSnapshot().pixels[0],255,'threshold conversion can be undone');
el('engraveImageThreshold').value='128';el('engraveImageInvert').checked=true;el('engraveImageConvert').onclick();assert.equal(realSnapshot().pixels[0],0);assert.equal(realSnapshot().pixels[(3*4+3)*4],255);
el('engraveSave').onclick();const pictureProject=JSON.parse(blobs.at(-1).parts[0]);assert.equal(pictureProject.operations[0].tool,'image');assert(pictureProject.assets.find(a=>a.id===pictureProject.operations[0].asset).sourcePNG);api.validateProject(pictureProject);const incomplete=structuredClone(pictureProject);delete incomplete.assets.find(a=>a.id===incomplete.operations[0].asset).sourcePNG;assert.throws(()=>api.validateProject(incomplete));
console.log('Passed: whole engraving image upload, pure binary conversion, threshold/inversion, undo, local coordinates and project source preservation.');

}
main().catch(err=>{console.error(err);process.exitCode=1});
