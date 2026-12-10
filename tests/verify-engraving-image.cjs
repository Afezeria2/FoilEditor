const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path'),fixture=require('./test-dom.cjs');
async function main(){
 const f=fixture(),ctx=f.context;vm.createContext(ctx);const root=new f.Element('div');root.innerHTML='<div class="layout"><section id="foilEffectPanel"></section><canvas id="rgbPreview" width="4" height="4"></canvas></div><div class="global-generate"></div>';f.document.body.append(root);
 ctx.foilParameters={valid:()=>true};ctx.foilMask={art:null,render:(w,h)=>f.canvas(w,h,new Uint8ClampedArray(w*h*4).fill(255))};
 for(const file of ['image-import.js','viewport-zoom.js','engraving-editor.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ctx);ctx.foilImages=ctx.window.foilImages;ctx.foilImages.load=async file=>file.canvas;
 const editor=ctx.window.foilEngraving;editor.mount();const el=id=>f.document.getElementById(id),source=f.canvas(2,2,[255,255,255,255,100,100,100,255,255,0,0,255,255,255,255,0]);
 await el('engraveImageFile').onchange({target:{files:[{name:'whole-map.png',canvas:source}],value:'x'}});let raw=editor.snapshot();const originalPixels=[...raw.pixels];assert.equal(raw.pixels[0],255);assert.equal(raw.pixels[(3*4+3)*4],0);assert(raw.coordinates.coverage.every(v=>v===1));
 el('engraveSave').onclick();const saved=JSON.parse(f.blobs.at(-1).parts[0]);editor.validateProject(saved);assert(saved.assets.some(a=>a.sourcePNG));
 el('engraveClear').onclick();assert(editor.snapshot().pixels.every((v,i)=>i%4===3||v===0));
 await el('engraveLoad').onchange({target:{files:[{text:async()=>JSON.stringify(saved)}],value:'x'}});assert.deepEqual([...editor.snapshot().pixels],[...raw.pixels],'whole-map pixels survive project save/reload');
 el('engraveImageThreshold').value='50';el('engraveImageConvert').onclick();raw=editor.snapshot();assert.equal([...raw.pixels].filter((v,i)=>i%4===0&&v===255).length,12,'original gray and red pixels survive reload and can be re-thresholded');
 el('engraveUndo').onclick();assert.deepEqual([...editor.snapshot().pixels],originalPixels);
 const choices=el('engraveElements').querySelectorAll('img');assert(!choices.some(img=>img.alt==='whole-map.png'),'whole image is not mixed into brush element choices');
 console.log('Passed: whole-map save/load, preserved original RGBA for re-thresholding, pure-binary pixels, image coordinates, undo and separate brush choices.');
}
main().catch(err=>{console.error(err);process.exitCode=1});
