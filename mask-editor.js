// Coordinates are normalized to card UVs; source channel canvases remain immutable.
window.foilMask = (() => {
  let paths=[], active=-1, selected=-1, drag=null, history=[];
  let art=null, canvas, ctx, mode, rasterMask=null;
  const clone=x=>structuredClone(x);
  const save=()=>{history.push({paths:clone(paths),rasterMask});if(history.length>80)history.shift()};
  function trace(c,n,w,h){c.moveTo(n[0].x*w,n[0].y*h);for(let i=0;i<n.length;i++){let a=n[i],b=n[(i+1)%n.length];c.bezierCurveTo((a.x+a.out.x)*w,(a.y+a.out.y)*h,(b.x+b.in.x)*w,(b.y+b.in.y)*h,b.x*w,b.y*h)}c.closePath()}
  function render(w,h){
    const m=document.createElement('canvas');m.width=w;m.height=h;
    const c=m.getContext('2d');c.fillStyle='white';c.fillRect(0,0,w,h);
    if(rasterMask)c.drawImage(rasterMask,0,0,w,h);
    for(const p of paths){if(!p.closed)continue;c.fillStyle=p.operation==='exclude'?'black':'white';c.beginPath();trace(c,p.nodes,w,h);c.fill()}
    return m;
  }
  function compose(source,ch){
    if(!['r','rgb'].includes(ch)||!rasterMask&&!paths.some(p=>p.closed))return source;
    const w=source.width,h=source.height,m=render(w,h),c=m.getContext('2d');
    const mask=c.getImageData(0,0,w,h).data;c.drawImage(source,0,0);const d=c.getImageData(0,0,w,h);
    for(let i=0;i<d.data.length;i+=4){d.data[i]=Math.round(d.data[i]*mask[i]/255);if(ch==='r')d.data[i+1]=d.data[i+2]=d.data[i]}
    c.putImageData(d,0,0);return m;
  }
  function paint(){if(!canvas)return;const pen=1/window.foilViewport.scale(canvas);ctx.clearRect(0,0,canvas.width,canvas.height);if(art)ctx.drawImage(art,0,0,canvas.width,canvas.height);
    if(rasterMask){const overlay=document.createElement('canvas');overlay.width=canvas.width;overlay.height=canvas.height;const oc=overlay.getContext('2d');oc.drawImage(rasterMask,0,0,overlay.width,overlay.height);const d=oc.getImageData(0,0,overlay.width,overlay.height);for(let i=0;i<d.data.length;i+=4){const alpha=Math.round((255-d.data[i])*.45);d.data[i]=245;d.data[i+1]=65;d.data[i+2]=85;d.data[i+3]=alpha}oc.putImageData(d,0,0);ctx.drawImage(overlay,0,0)}
    paths.forEach((p,idx)=>{const ns=p.nodes;if(!ns.length)return;ctx.beginPath();if(p.closed)trace(ctx,ns,canvas.width,canvas.height);else{ctx.moveTo(ns[0].x*canvas.width,ns[0].y*canvas.height);for(let i=1;i<ns.length;i++){let a=ns[i-1],b=ns[i];ctx.bezierCurveTo((a.x+a.out.x)*canvas.width,(a.y+a.out.y)*canvas.height,(b.x+b.in.x)*canvas.width,(b.y+b.in.y)*canvas.height,b.x*canvas.width,b.y*canvas.height)}}ctx.fillStyle=p.operation==='exclude'?'#f34b5744':'#45dbaa44';if(p.closed)ctx.fill();ctx.strokeStyle=idx===active?'#70ddff':'#dbe7ef';ctx.lineWidth=2*pen;ctx.stroke();ns.forEach((n,i)=>{if(idx===active&&i===selected)for(const k of ['in','out']){ctx.beginPath();ctx.moveTo(n.x*canvas.width,n.y*canvas.height);ctx.lineTo((n.x+n[k].x)*canvas.width,(n.y+n[k].y)*canvas.height);ctx.strokeStyle='#ffb85c';ctx.stroke();ctx.fillStyle='#ffb85c';ctx.fillRect((n.x+n[k].x)*canvas.width-4*pen,(n.y+n[k].y)*canvas.height-4*pen,8*pen,8*pen)}ctx.fillStyle=idx===active&&i===selected?'#ffb85c':'white';ctx.beginPath();ctx.arc(n.x*canvas.width,n.y*canvas.height,5*pen,0,Math.PI*2);ctx.fill()})});
  }
  function changed(){paint();window.refreshFoilMask?.();window.dispatchEvent(new Event('foil:mask-changed'))}
  function download(name,data){const u=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
  function mount(){
    const host=document.createElement('section');host.className='foil-preview-wrap';host.innerHTML=`<h3>卡图与独立闪膜蒙版</h3><label>上传卡图<input id="cardArt" type="file" accept="image/*"></label><p class="foil-help">右侧立体预览随鼠标偏转。卡图按当前通道画布比例显示，请将画布宽高设为卡图比例。蒙版坐标独立保存，最终 R = 原始 R × 蒙版，G/B 不变。</p><div class="mask-tools"><select id="maskMode" style="width:auto"><option value="exclude">排除闪膜</option><option value="include">恢复闪膜</option></select><button id="maskNew">新建路径</button><button id="maskClose">闭合路径</button><button id="maskDeleteNode">删除节点</button><button id="maskDelete">删除路径</button><button id="maskUndo">撤销</button><button id="maskSave">保存蒙版 JSON</button><label>载入蒙版 JSON<input id="maskLoad" type="file" accept=".json"></label></div><p class="foil-help">点击添加锚点，拖动新锚点拉出对称控制柄；拖动已有锚点或橙色控制柄调整。点击首点或“闭合路径”完成区域。点击其他路径节点可选中路径。多个路径按创建顺序叠加。</p><canvas id="maskCanvas" width="512" height="768"></canvas><p id="maskStatus" role="status"></p>`;
    document.querySelector('.foil-preview-wrap').after(host);canvas=document.getElementById('maskCanvas');ctx=canvas.getContext('2d');mode=document.getElementById('maskMode');
    const rasterControls=document.createElement('div');rasterControls.className='mask-tools';rasterControls.innerHTML=`<label>上传蒙版图片<input id="maskImageFile" type="file" accept="image/*"></label><label>蒙版读取方式<select id="maskImageSource"><option value="luminance">灰度亮度（乘透明度）</option><option value="a">透明度</option></select></label><label class="check"><input id="maskImageInvert" type="checkbox">反转黑白</label><button id="maskImageClear">移除图片蒙版</button><p class="foil-help">白色生效、黑色排除，灰色控制强度；图片按当前画布铺满。图片蒙版先作为底层，钢笔路径再叠加，可用“恢复闪膜”修整排除区域。蒙版 JSON 会一并保存图片蒙版。</p>`;canvas.before(rasterControls);
    const on=(id,fn)=>document.getElementById(id).onclick=fn;
    on('maskNew',()=>{save();paths.push({operation:mode.value,closed:false,nodes:[]});active=paths.length-1;selected=-1;changed()});
    on('maskClose',()=>{if(active<0||paths[active].nodes.length<3)return;save();paths[active].closed=true;changed()});
    on('maskDelete',()=>{if(active<0)return;save();paths.splice(active,1);active=-1;selected=-1;changed()});
    on('maskDeleteNode',()=>{if(active<0||selected<0)return;save();const p=paths[active];p.nodes.splice(selected,1);if(p.nodes.length<3)p.closed=false;selected=-1;changed()});
    on('maskUndo',()=>{++maskSequence;if(!history.length)return;const state=history.pop();paths=state.paths;rasterMask=state.rasterMask;active=-1;selected=-1;changed()});
    mode.onchange=()=>{if(active>=0){save();paths[active].operation=mode.value;changed()}};
    on('maskSave',()=>download('foil-mask.json',{version:2,paths,raster:rasterMask?rasterMask.toDataURL('image/png'):null}));
    let maskSequence=0;
    on('maskImageClear',()=>{++maskSequence;save();rasterMask=null;changed();document.getElementById('maskStatus').textContent='图片蒙版已移除，钢笔路径保留'});
    document.getElementById('maskImageFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const token=++maskSequence,source=document.getElementById('maskImageSource').value,invert=document.getElementById('maskImageInvert').checked;try{const image=await foilImages.load(file);if(token!==maskSequence)return;const result=foilImages.fromPixels(foilImages.mask(foilImages.data(image),source,invert),image.width,image.height);save();rasterMask=result;changed();document.getElementById('maskStatus').textContent='已导入蒙版：'+file.name}catch(err){if(token===maskSequence)document.getElementById('maskStatus').textContent=err.message}finally{e.target.value=''}};
    document.getElementById('maskLoad').onchange=async e=>{const file=e.target.files[0];if(!file)return;const token=++maskSequence;try{const d=JSON.parse(await file.text());if(![1,2].includes(d.version)||!Array.isArray(d.paths)||d.paths.length>200)throw Error('蒙版格式无效');for(const p of d.paths){if(!['include','exclude'].includes(p.operation)||typeof p.closed!=='boolean'||!Array.isArray(p.nodes)||p.nodes.length>2000||(p.closed&&p.nodes.length<3))throw Error('路径格式无效');for(const n of p.nodes)if(![n.x,n.y,n.in?.x,n.in?.y,n.out?.x,n.out?.y].every(Number.isFinite))throw Error('节点坐标无效')}let raster=null;if(d.version===2&&d.raster!==null){if(typeof d.raster!=='string'||!d.raster.startsWith('data:image/png;base64,'))throw Error('图片蒙版数据无效');const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('图片蒙版解码失败'));im.src=d.raster});raster=document.createElement('canvas');raster.width=im.naturalWidth;raster.height=im.naturalHeight;raster.getContext('2d').drawImage(im,0,0)}if(token!==maskSequence)return;save();paths=d.paths;rasterMask=raster;active=-1;selected=-1;changed();document.getElementById('maskStatus').textContent='蒙版已载入'}catch(err){if(token===maskSequence)document.getElementById('maskStatus').textContent=err.message}finally{e.target.value=''}};
    document.getElementById('cardArt').onchange=e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{art=im;const source=document.getElementById('rgbPreview');canvas.width=source.width;canvas.height=source.height;paint();window.dispatchEvent(new Event('foil:art'));URL.revokeObjectURL(u)};im.onerror=()=>{URL.revokeObjectURL(u);document.getElementById('maskStatus').textContent='卡图加载失败'};im.src=u};
    const pos=e=>window.foilViewport.point(canvas,e);
    const near=(a,b)=>{const r=window.foilViewport.metrics(canvas);return Math.hypot((a.x-b.x)*r.width,(a.y-b.y)*r.height)<10};
    canvas.onpointerdown=e=>{const q=pos(e);save();canvas.setPointerCapture(e.pointerId);
      if(active>=0&&selected>=0){const n=paths[active].nodes[selected];for(const k of ['in','out'])if(near(q,{x:n.x+n[k].x,y:n.y+n[k].y})){drag={kind:k};return}}
      for(let j=paths.length-1;j>=0;j--)for(let i=0;i<paths[j].nodes.length;i++)if(near(q,paths[j].nodes[i])){if(j===active&&i===0&&!paths[j].closed&&paths[j].nodes.length>=3){paths[j].closed=true;changed();return}active=j;selected=i;mode.value=paths[j].operation;drag={kind:'node'};paint();return}
      if(active<0||paths[active].closed){paths.push({operation:mode.value,closed:false,nodes:[]});active=paths.length-1}paths[active].nodes.push({...q,in:{x:0,y:0},out:{x:0,y:0}});selected=paths[active].nodes.length-1;drag={kind:'new'};changed();
    };
    canvas.onpointermove=e=>{if(!drag)return;const q=pos(e),n=paths[active].nodes[selected];if(drag.kind==='node'){n.x=q.x;n.y=q.y}else{const k=drag.kind==='new'?'out':drag.kind;n[k]={x:q.x-n.x,y:q.y-n.y};if(drag.kind==='new')n.in={x:-n.out.x,y:-n.out.y}}paint()};
    canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;changed()};
    window.addEventListener('foil:updated',()=>{const source=document.getElementById('rgbPreview');if(source.width!==canvas.width||source.height!==canvas.height){canvas.width=source.width;canvas.height=source.height;paint()}});paint();
    window.addEventListener('foil:viewport-changed',e=>{if(e.canvas===canvas)paint()});
  }
  return {compose,render,mount,get art(){return art}};
})();
