// Engraving data is independent of RGB control channels. White = engraving, black = empty.
window.foilEngraving=(()=>{
  const operations=[],assets=new Map(),undo=[],redo=[],brushButtons=[];
  let selectedAsset='line',revision=0;
  let host,view,ctx,cursor,draft=null,raw=null,masked=null,coordinates=null,width=0,height=0,serial=0,importSequence=0,hover=null,paintQueued=false;
  const el=id=>document.getElementById(id);
  const clone=value=>structuredClone(value);
  const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  function binary(rgba,threshold,invert=false){const out=new Uint8ClampedArray(rgba.length);for(let i=0;i<rgba.length;i+=4){let v=Math.round((.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2])*rgba[i+3]/255);v=v>0&&v>=threshold?255:0;if(invert)v=255-v;out[i]=out[i+1]=out[i+2]=v;out[i+3]=255}return out}
  function constrain(rgba,mask,threshold){const out=new Uint8ClampedArray(rgba.length);for(let i=0;i<rgba.length;i+=4){const v=rgba[i]>=128&&mask[i]>0&&mask[i]>=threshold?255:0;out[i]=out[i+1]=out[i+2]=v;out[i+3]=255}return out}
  const modulo=(n,m)=>((n%m)+m)%m;
  const scaledAssets=new WeakMap();
  function resizeElement(asset,w,h){
    const key=w+'x'+h;let cache=scaledAssets.get(asset);if(!cache){cache=new Map();scaledAssets.set(asset,cache)}if(cache.has(key))return cache.get(key);
    const coverage=new Float64Array(w*h),pixels=new Uint8ClampedArray(w*h*4);let peak=0;
    // Area-filter once, then normalize coverage before binarizing so thin marks survive reduction.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const x0=x*asset.width/w,x1=(x+1)*asset.width/w,y0=y*asset.height/h,y1=(y+1)*asset.height/h;let sum=0;
      for(let sy=Math.floor(y0);sy<Math.ceil(y1);sy++)for(let sx=Math.floor(x0);sx<Math.ceil(x1);sx++)if(asset.pixels[(sy*asset.width+sx)*4]===255)sum+=(Math.min(sx+1,x1)-Math.max(sx,x0))*(Math.min(sy+1,y1)-Math.max(sy,y0));
      const v=sum/((x1-x0)*(y1-y0));coverage[y*w+x]=v;peak=Math.max(peak,v);
    }
    for(let i=0;i<coverage.length;i++){const v=coverage[i]>0&&coverage[i]>=peak*.5?255:0;pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=v;pixels[i*4+3]=255}
    const result={width:w,height:h,pixels};cache.set(key,result);return result;
  }
  function sampler(asset,settings,w){
    const scale=w/settings.baseWidth,size=settings.elementSize*scale;
    const a=settings.angle*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
    // An element has one fixed integer-pixel footprint, repeated without per-tile resampling.
    const sw=Math.max(1,Math.round(size)),sh=Math.max(1,Math.round(size*asset.height/asset.width)),tile=resizeElement(asset,sw,sh),stepX=sw/settings.density,stepY=sh/settings.density;
    let lastX=NaN,lastY=NaN,lastPoint;
    const locate=(x,y)=>{if(x===lastX&&y===lastY)return lastPoint;const u=modulo(x*cos+y*sin+stepX/2,stepX)-stepX/2,v=modulo(-x*sin+y*cos+stepY/2,stepY)-stepY/2;lastX=x;lastY=y;
      for(let row=Math.ceil((v-sh/2)/stepY);row<=Math.floor((v+sh/2)/stepY);row++)for(let col=Math.ceil((u-sw/2)/stepX);col<=Math.floor((u+sw/2)/stepX);col++){
        const ix=Math.floor(u-col*stepX+sw/2),iy=Math.floor(v-row*stepY+sh/2);
        if(ix>=0&&ix<sw&&iy>=0&&iy<sh&&tile.pixels[(iy*sw+ix)*4]===255){lastPoint={value:255,u:(u-col*stepX)/sw+.5,v:(v-row*stepY)/sh+.5};return lastPoint}
      }lastPoint={value:0,u:u/sw+.5,v:v/sh+.5};return lastPoint;
    };
    const read=(x,y)=>locate(x,y).value;read.coordinates=(x,y)=>{const p=locate(x,y);return {u:p.u,v:p.v}};return read;
  }
  function sample(asset,x,y,settings,w){return sampler(asset,settings,w)(x,y)}
  function paintRegion(target,region,read,w,h,erase,uv){
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const j=y*w+x,i=j*4;if(region[i+3]<128)continue;const v=erase?0:read(x+.5,y+.5);target[i]=target[i+1]=target[i+2]=v;if(uv){uv.coverage[j]=erase?0:1;if(!erase){const p=read.coordinates(x+.5,y+.5);uv.u[j]=p.u;uv.v[j]=p.v}}}
  }
  function checkpoint(){undo.push(clone(operations));redo.length=0}
  function invalidate(){raw=null;masked=null;coordinates=null;revision++;window.dispatchEvent(new Event('foil:engraving-changed'))}
  function assetFrom(c,name){const pixels=foilImages.data(c);return {name,width:c.width,height:c.height,pixels,png:c.toDataURL('image/png')}}
  function builtinPatterns(){
    const wrap=(v,period)=>Math.abs(modulo(v+period/2,period)-period/2);
    const segment=(x,y,ax,ay,bx,by)=>{const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));return Math.hypot(x-ax-t*dx,y-ay-t*dy)};
    function honeycomb(x,y){const vertices=[[16,0],[8,14],[-8,14],[-16,0],[-8,-14],[8,-14]];
      for(let col=-1;col<=3;col++)for(let row=-1;row<=2;row++){const cx=col*24,cy=row*28+modulo(col,2)*14;for(let i=0;i<6;i++){const a=vertices[i],b=vertices[(i+1)%6];if(segment(x,y,cx+a[0],cy+a[1],cx+b[0],cy+b[1])<1.1)return true}}return false;
    }
    function scales(x,y){for(let row=-2;row<=2;row++)for(let col=-1;col<=2;col++){const cx=col*32+modulo(row,2)*16,cy=row*12;if(y>=cy&&y<=cy+16&&Math.abs(Math.hypot(x-cx,y-cy)-16)<1.2)return true}return false}
    const definitions=[
      ['doubleLine','双直线',32,32,(x,y)=>wrap(x-8,16)<1.5],
      ['diagonal','斜刻线',32,32,(x,y)=>wrap(x-y,32)<1.7],
      ['crosshatch','交叉斜纹',32,32,(x,y)=>wrap(x-y,32)<1.3||wrap(x+y,32)<1.3],
      ['grid','方格刻纹',32,32,(x,y)=>wrap(x,32)<1.5||wrap(y,32)<1.5],
      ['wave','波浪刻线',32,32,(x,y)=>wrap(x-16-6*Math.sin(y*Math.PI/16),32)<1.6],
      ['zigzag','折线刻纹',32,32,(x,y)=>wrap(x-8-16*(1-Math.abs(y/16-1)),32)<1.6],
      ['chevron','人字刻纹',32,32,(x,y)=>wrap(y-8-Math.abs(x-16)*.7,32)<1.5],
      ['ring','圆环刻纹',32,32,(x,y)=>Math.abs(Math.hypot(x-16,y-16)-10)<1.6],
      ['diamond','菱形刻纹',32,32,(x,y)=>Math.abs(Math.abs(x-16)+Math.abs(y-16)-12)<1.6],
      ['honeycomb','蜂窝刻纹',48,28,honeycomb],
      ['scales','鱼鳞刻纹',32,24,scales],
      ['weave','编织刻纹',32,32,(x,y)=>{const u=x%16,v=y%16;return (Math.floor(x/16)+Math.floor(y/16))%2===0?Math.abs(u-4)<1.2||Math.abs(u-12)<1.2:Math.abs(v-4)<1.2||Math.abs(v-12)<1.2}],
    ];
    return definitions.map(([id,name,width,height,test])=>{const pixels=new Uint8ClampedArray(width*height*4);for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*4,v=test(x+.5,y+.5)?255:0;pixels[i]=pixels[i+1]=pixels[i+2]=v;pixels[i+3]=255}return {id,name,width,height,pixels}});
  }
  function addBuiltins(){
    for(const [id,name] of [['line','直线'],['dash','短刻线'],['dot','圆点']]){const c=make(32,32),t=c.getContext('2d');t.fillStyle='black';t.fillRect(0,0,32,32);t.fillStyle='white';if(id==='line')t.fillRect(14,0,4,32);if(id==='dash')t.fillRect(14,7,4,18);if(id==='dot'){t.beginPath();t.arc(16,16,5,0,Math.PI*2);t.fill()}const b=foilImages.fromPixels(binary(foilImages.data(c),128),32,32);assets.set(id,assetFrom(b,name))}
    for(const p of builtinPatterns())assets.set(p.id,assetFrom(foilImages.fromPixels(p.pixels,p.width,p.height),p.name));
  }
  function settings(){
    if(!foilParameters.valid())throw Error('请先修正标红的数值');
    return {asset:selectedAsset,angle:Number(el('engraveAngle').value),density:Number(el('engraveDensity').value),brushSize:2*Number(el('engraveBrushRadius').value),elementSize:assets.get(selectedAsset).width*Number(el('engraveScale').value),baseWidth:width};
  }
  function renderRaw(includeDraft=false){
    if(raw&&!includeDraft)return raw;const c=make(width,height),t=c.getContext('2d'),image=t.createImageData(width,height),uv=includeDraft?null:{u:new Float32Array(width*height),v:new Float32Array(width*height),coverage:new Uint8Array(width*height)};
    for(let i=3;i<image.data.length;i+=4)image.data[i]=255;
    const region=make(width,height),r=region.getContext('2d',{willReadFrequently:true});
    for(const op of includeDraft?[...operations,draft]:operations){r.clearRect(0,0,width,height);r.fillStyle=r.strokeStyle='white';r.lineCap=r.lineJoin='round';r.beginPath();
      if(op.tool==='image'){const asset=assets.get(op.asset),tile=resizeElement(asset,width,height);image.data.set(tile.pixels);if(uv)for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=y*width+x;uv.u[i]=(x+.5)/width;uv.v[i]=(y+.5)/height;uv.coverage[i]=1}continue}
      const ps=op.points.map(p=>({x:p.x*width,y:p.y*height}));
      if(op.tool==='polygon'){r.moveTo(ps[0].x,ps[0].y);for(const p of ps.slice(1))r.lineTo(p.x,p.y);r.closePath();r.fill()}
      else{r.lineWidth=op.settings.brushSize*width/op.settings.baseWidth;if(ps.length===1){r.arc(ps[0].x,ps[0].y,r.lineWidth/2,0,Math.PI*2);r.fill()}else{r.moveTo(ps[0].x,ps[0].y);for(const p of ps.slice(1))r.lineTo(p.x,p.y);r.stroke()}}
      const area=foilImages.data(region),read=sampler(assets.get(op.settings.asset),op.settings,width);
      paintRegion(image.data,area,read,width,height,op.erase,uv);
    }
    t.putImageData(image,0,0);if(!includeDraft){raw=c;coordinates=uv}return c;
  }
  function effective(){const preview=draft&&draft.tool==='brush';if(!masked||preview){const result=foilImages.fromPixels(constrain(foilImages.data(renderRaw(preview)),foilImages.data(foilMask.render(width,height)),Number(el('engraveMaskThreshold').value)),width,height);if(preview)return result;masked=result}return masked}
  function queuePaint(){if(paintQueued)return;paintQueued=true;requestAnimationFrame(()=>{paintQueued=false;paint()})}
  function updateCursor(){
    if(!cursor)return;const radius=Number(el('engraveBrushRadius').value),rect=window.foilViewport.metrics(view),tool=el('engraveTool').value;
    const inside=hover&&window.foilViewport.contains(view,hover.x,hover.y);
    cursor.hidden=host.hidden||!inside||window.foilViewport.panning(view)||tool==='polygon'||!Number.isFinite(radius)||radius<=0;
    view.style.cursor=tool==='polygon'?'crosshair':'none';if(cursor.hidden)return;
    cursor.style.left=hover.x+'px';cursor.style.top=hover.y+'px';cursor.style.width=2*radius*rect.width/width+'px';cursor.style.height=2*radius*rect.height/height+'px';
  }
  function closesPolygon(points,p,rect){return points.length>=3&&Math.hypot((p.x-points[0].x)*rect.width,(p.y-points[0].y)*rect.height)<=10}
  function paint(){
    if(!view||!width||!height)return;const image=effective();ctx.clearRect(0,0,width,height);ctx.drawImage(image,0,0);
    if(el('engraveArt').checked&&foilMask.art){ctx.globalAlpha=Math.max(0,Math.min(1,Number(el('engraveArtOpacity').value)/100));ctx.drawImage(foilMask.art,0,0,width,height);ctx.globalAlpha=1}
    if(draft?.tool==='polygon'&&draft.points.length){const ps=draft.points,pen=1/window.foilViewport.scale(view);ctx.strokeStyle='#59d6ff';ctx.fillStyle='#59d6ff';ctx.lineWidth=2*pen;ctx.beginPath();ctx.moveTo(ps[0].x*width,ps[0].y*height);for(const p of ps.slice(1))ctx.lineTo(p.x*width,p.y*height);ctx.stroke();for(let i=0;i<ps.length;i++){const p=ps[i];ctx.beginPath();ctx.arc(p.x*width,p.y*height,(i===0?7:4)*pen,0,Math.PI*2);ctx.fillStyle=i===0?'#ffbd66':'#59d6ff';ctx.fill()}}
    updateCursor();
    el('engraveStatus').textContent=`${width} × ${height} · ${operations.length} 个绘制区域。白色为刻线，黑色为空白。`;
  }
  function sync(){const source=el('rgbPreview');if(source.width===width&&source.height===height)return;width=source.width;height=source.height;view.width=width;view.height=height;invalidate();draft=null;if(!host.hidden)paint()}
  function commit(){if(!draft)return;if(draft.tool==='polygon'&&draft.points.length<3)throw Error('多边形至少需要三个顶点');checkpoint();operations.push(draft);draft=null;invalidate();paint()}
  function run(fn){try{fn()}catch(err){el('engraveStatus').textContent=err.message}}
  function download(name,blob){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
  function exportPNG(unmasked){if(!foilParameters.valid())return;if(draft)throw Error('请先完成或取消当前绘制');const c=unmasked?renderRaw():effective();c.toBlob(blob=>{if(blob)download(unmasked?'engraving-original.png':'engraving-masked.png',blob)},'image/png')}
  function selectAsset(id){selectedAsset=id;for(const b of brushButtons)b.setAttribute('aria-pressed',String(b.dataset.asset===id));el('engraveSelected').textContent='当前画笔：'+assets.get(id).name}
  function refreshBrushList(){
    const list=el('engraveElements');list.replaceChildren();brushButtons.length=0;
    for(const [id,a] of assets){if(a.kind==='image')continue;const button=document.createElement('button');button.type='button';button.className='engrave-brush-item';button.dataset.asset=id;button.title=a.name;const img=document.createElement('img');img.src=a.png;img.alt=a.name;const name=document.createElement('span');name.textContent=a.name;button.append(img);button.append(name);button.onclick=()=>selectAsset(id);list.append(button);brushButtons.push(button)}
    selectAsset(selectedAsset);
  }
  function mount(){
    addBuiltins();host=document.createElement('section');host.id='engravingScreen';host.hidden=true;host.innerHTML=`<div class="engrave-head"><button id="engraveBack">返回闪膜与蒙版编辑</button><h1>黑白刻线编辑</h1></div><div class="engrave-layout"><aside class="engrave-tools"><label>绘制工具<select id="engraveTool"><option value="brush">刻线画笔</option><option value="polygon">多边形区域</option><option value="eraser">橡皮擦</option></select></label><label>画笔元素（点击图片选择）</label><div id="engraveElements" role="group" aria-label="画笔元素图片列表"></div><p id="engraveSelected" aria-live="polite"></p><label>上传画笔元素<input id="engraveUpload" type="file" accept="image/*"></label><label>上传元素黑白阈值<input id="engraveElementThreshold" type="number" value="128" step="any"></label><label class="check"><input id="engraveInvert" type="checkbox">上传时反转黑白</label><small>上传前设置阈值与反转。透明度计入亮度；白色为刻线，黑色为空白。</small><label>刻线角度（度）<input id="engraveAngle" type="number" value="0" step="any"></label><label>刻线密度（每个元素宽高内的排列数）<input id="engraveDensity" type="number" value="1" step="any"></label><label>画笔元素缩放（倍）<input id="engraveScale" type="number" value="1" step="any"></label><small>1 倍缩放使用元素原始尺寸。密度为 1 时，按缩放后的宽高首尾相接；密度为 3 时，元素大小不变，横纵步距均缩为三分之一并重叠。笔刷半径控制涂绘范围。</small><label>笔刷半径（像素）<input id="engraveBrushRadius" type="number" value="30" step="any"></label><small>参数作用于后续绘制区域；也可应用到最后一个区域。图案以画布为基准连续排列。</small><label>蒙版黑白阈值<input id="engraveMaskThreshold" type="number" value="128" step="any"></label><small>蒙版黑色始终排除；灰度达到阈值时允许刻线。输出始终是纯黑白，原始刻线保留。</small><label class="check"><input id="engraveArt" type="checkbox" checked>显示卡图参考（仅编辑显示）</label><label>卡图不透明度（%）<input id="engraveArtOpacity" type="number" value="30" step="any"></label><div class="mask-tools"><button id="engraveClose">完成多边形</button><button id="engraveCancel">取消当前绘制</button><button id="engraveApply">画笔参数应用到最后区域</button><button id="engraveUndo">撤销</button><button id="engraveRedo">重做</button><button id="engraveClear">清空刻线</button></div><div class="mask-tools"><button id="engraveExport">导出蒙版裁切刻线 PNG</button><button id="engraveExportRaw">导出原始刻线 PNG</button><button id="engraveSave">保存刻线工程</button></div><label>载入刻线工程<input id="engraveLoad" type="file" accept=".json"></label><p id="engraveStatus" role="status"></p></aside><div class="engrave-stage"><p>圆形笔刷表示绘制范围，拖动即可铺设刻线；多边形逐点单击，点击橙色首节点闭合。蒙版来自闪膜编辑画面，修改后自动更新。此处仅编辑刻线图。画布按原始像素显示，可滚动查看；缩放后的元素按整像素平铺。</p><canvas id="engraveCanvas"></canvas></div></div>`;
    document.body.append(host);const css=document.createElement('style');css.textContent=`#engravingScreen{padding:24px}#engravingScreen[hidden]{display:none}.engrave-brush-cursor{position:fixed;pointer-events:none;z-index:1200;transform:translate(-50%,-50%);border:1px solid white;outline:1px solid black;border-radius:50%}.engrave-brush-cursor[hidden]{display:none}.engrave-head{display:flex;gap:20px;align-items:center}.engrave-layout{display:grid;grid-template-columns:310px minmax(0,1fr);gap:25px}.engrave-tools{display:flex;flex-direction:column;gap:12px}.engrave-tools label{display:flex;flex-direction:column;gap:5px}.engrave-tools label.check{flex-direction:row}#engraveElements{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-height:320px;overflow:auto}#engravingScreen .engrave-brush-item{display:flex;flex-direction:column;gap:6px;align-items:center;min-width:0;padding:7px;background:#101722;border:2px solid #354052}#engravingScreen .engrave-brush-item[aria-pressed="true"]{border-color:#70d9ff;background:#193b55}.engrave-brush-item img{display:block;width:64px;max-width:100%;height:64px;object-fit:contain;image-rendering:pixelated;background:black}.engrave-brush-item span{max-width:100%;overflow-wrap:anywhere;font-size:11px}#engraveSelected{margin:0;color:#91d9ff;font-size:12px}.engrave-stage{min-width:0;overflow:auto;max-height:calc(100vh - 120px);text-align:center;background:#090d15;border:1px solid #354052;padding:18px;border-radius:12px}#engraveCanvas{max-width:none;max-height:none;width:auto;height:auto;margin:0;image-rendering:pixelated;touch-action:none;cursor:crosshair;border:1px solid #536781}#engravingScreen button,#openEngraving{padding:10px;border:1px solid #48739c;border-radius:6px;background:#245d86;color:white;cursor:pointer}@media(max-width:850px){.engrave-layout{grid-template-columns:1fr}}`;document.head.append(css);
    const open=document.createElement('button');open.id='openEngraving';open.textContent='进入黑白刻线编辑';el('foilEffectPanel').before(open);
    const layout=document.querySelector('.layout'),global=document.querySelector('.global-generate');
    open.onclick=()=>run(()=>{host.hidden=false;layout.hidden=true;layout.style.display='none';global.hidden=true;global.style.display='none';sync();paint()});
    el('engraveBack').onclick=()=>{host.hidden=true;hover=null;updateCursor();layout.hidden=false;layout.style.display='';global.hidden=false;global.style.display=''};
    view=el('engraveCanvas');ctx=view.getContext('2d');cursor=document.createElement('div');cursor.className='engrave-brush-cursor';cursor.hidden=true;cursor.setAttribute('aria-hidden','true');host.append(cursor);sync();refreshBrushList();el('engraveBrushRadius').oninput=updateCursor;window.addEventListener('resize',updateCursor);window.addEventListener('scroll',updateCursor,true);
    const imageTools=document.createElement('fieldset');imageTools.innerHTML=`<legend>整张刻线图</legend><label>上传刻线图片<input id="engraveImageFile" type="file" accept="image/*"></label><label>黑白转换阈值<input id="engraveImageThreshold" type="number" value="128" step="any"></label><label class="check"><input id="engraveImageInvert" type="checkbox">反转黑白</label><button id="engraveImageConvert">重新应用阈值与反转</button><small>白色表示刻痕，黑色表示未刻区域。整图按当前画布铺满，替换现有刻线，可撤销；导入后可继续用画笔和橡皮修改。</small>`;el('engraveTool').parentElement.before(imageTools);
    function imageAsset(source,name,threshold,invert){const c=foilImages.fromPixels(binary(foilImages.data(source),threshold,invert),source.width,source.height),a=assetFrom(c,name);a.kind='image';a.source=source;return a}
    el('engraveImageFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const token=++importSequence;try{if(draft)throw Error('请先完成或取消当前绘制');if(!foilParameters.valid())throw Error('请先修正标红的数值');const threshold=Number(el('engraveImageThreshold').value),invert=el('engraveImageInvert').checked,source=await foilImages.load(f);if(token!==importSequence)return;const id='image-'+(++serial);assets.set(id,imageAsset(source,f.name,threshold,invert));checkpoint();operations.splice(0,operations.length,{tool:'image',asset:id,threshold,invert});invalidate();paint();el('engraveStatus').textContent='刻线图片已转为纯黑白：'+f.name+'；按当前画布尺寸显示，可继续绘制。'}catch(err){el('engraveStatus').textContent=err.message}finally{e.target.value=''}};
    el('engraveImageConvert').onclick=()=>run(()=>{if(draft)throw Error('请先完成或取消当前绘制');if(!foilParameters.valid())throw Error('请先修正标红的数值');const op=operations.findLast(p=>p.tool==='image');if(!op)throw Error('请先上传整张刻线图片');const previous=assets.get(op.asset),threshold=Number(el('engraveImageThreshold').value),invert=el('engraveImageInvert').checked,id='image-'+(++serial);assets.set(id,imageAsset(previous.source,previous.name,threshold,invert));checkpoint();op.asset=id;op.threshold=threshold;op.invert=invert;invalidate();paint()});
    const restore=snapshot=>{operations.splice(0,operations.length,...snapshot);draft=null;invalidate();paint()};
    for(const [id,fn] of Object.entries({engraveClose:commit,engraveCancel:()=>{draft=null;paint()},engraveApply:()=>{if(!operations.length||operations.at(-1).tool==='image')throw Error('请先用画笔或多边形绘制一个区域');const next=settings();checkpoint();operations.at(-1).settings=next;invalidate();paint()},engraveUndo:()=>{if(draft){draft=null;paint();return}if(!undo.length)return;redo.push(clone(operations));restore(undo.pop())},engraveRedo:()=>{if(!redo.length)return;undo.push(clone(operations));restore(redo.pop())},engraveClear:()=>{if(!operations.length)return;checkpoint();operations.length=0;draft=null;invalidate();paint()},engraveExport:()=>exportPNG(false),engraveExportRaw:()=>exportPNG(true)}))el(id).onclick=()=>run(fn);
    el('engraveTool').onchange=()=>{draft=null;updateCursor();paint()};
    for(const id of ['engraveArt','engraveArtOpacity','engraveMaskThreshold'])el(id).oninput=()=>{if(foilParameters.valid()){masked=null;paint()}};
    el('engraveUpload').onchange=async e=>{const f=e.target.files[0];if(!f)return;const token=++importSequence,threshold=Number(el('engraveElementThreshold').value),invert=el('engraveInvert').checked;try{if(!foilParameters.valid())throw Error('请先修正标红的数值');const c=await foilImages.load(f);if(token!==importSequence)return;const b=foilImages.fromPixels(binary(foilImages.data(c),threshold,invert),c.width,c.height),id='uploaded-'+(++serial);assets.set(id,assetFrom(b,f.name));selectedAsset=id;refreshBrushList();el('engraveStatus').textContent='画笔元素已转为纯黑白：'+f.name}catch(err){el('engraveStatus').textContent=err.message}finally{e.target.value=''}};
    const pos=e=>window.foilViewport.point(view,e);
    view.onpointerdown=e=>run(()=>{if(e.button!==0)return;const p=pos(e),tool=el('engraveTool').value;hover={x:e.clientX,y:e.clientY};updateCursor();if(tool==='polygon'){if(draft&&closesPolygon(draft.points,p,window.foilViewport.metrics(view))){commit();return}if(!draft)draft={tool,erase:false,points:[],settings:settings()};draft.points.push(p);paint();return}draft={tool:'brush',erase:tool==='eraser',points:[p],settings:settings()};view.setPointerCapture(e.pointerId);paint()});
    view.onpointermove=e=>{hover={x:e.clientX,y:e.clientY};updateCursor();if(!draft||draft.tool==='polygon')return;const p=pos(e),last=draft.points.at(-1);if(Math.hypot((p.x-last.x)*width,(p.y-last.y)*height)>=1){draft.points.push(p);queuePaint()}};
    view.onpointerup=()=>run(()=>{if(draft&&draft.tool!=='polygon')commit()});view.onpointercancel=()=>{draft=null;hover=null;updateCursor();paint()};view.onpointerenter=e=>{hover={x:e.clientX,y:e.clientY};updateCursor()};view.onpointerleave=()=>{hover=null;updateCursor()};
    window.addEventListener('foil:updated',()=>{sync();if(!host.hidden)paint()});window.addEventListener('foil:mask-changed',()=>{masked=null;if(!host.hidden)paint()});window.addEventListener('foil:art',()=>{if(!host.hidden)paint()});
    window.addEventListener('foil:viewport-changed',e=>{if(e.canvas!==view)return;if(e.pointer)hover={x:e.pointer.clientX,y:e.pointer.clientY};updateCursor();if(draft?.tool==='polygon')paint()});
    el('engraveSave').onclick=()=>run(()=>{if(draft)throw Error('请先完成或取消当前绘制');const used=new Set(operations.map(op=>op.tool==='image'?op.asset:op.settings.asset));used.add(selectedAsset);download('engraving-project.json',new Blob([JSON.stringify({version:1,width,height,operations,assets:[...used].map(id=>{const a=assets.get(id),entry={id,name:a.name,png:a.png};if(a.kind==='image')entry.sourcePNG=a.source.toDataURL('image/png');return entry})})],{type:'application/json'}))});
    el('engraveLoad').onchange=async e=>{
      const f=e.target.files[0];if(!f)return;const token=++importSequence;
      try{
        const d=JSON.parse(await f.text());validateProject(d);const loaded=new Map(),imageIds=new Set(d.operations.filter(op=>op.tool==='image').map(op=>op.asset));
        async function decode(png){const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('刻线图片或画笔元素解码失败'));im.src=png});const c=make(im.naturalWidth,im.naturalHeight);c.getContext('2d').drawImage(im,0,0);return c}
        for(const a of d.assets){const c=await decode(a.png),b=foilImages.fromPixels(binary(foilImages.data(c),128),c.width,c.height),entry=assetFrom(b,a.name);if(imageIds.has(a.id)){entry.kind='image';entry.source=await decode(a.sourcePNG)}loaded.set(a.id,entry)}
        if(token!==importSequence)return;
        const ids=new Map();for(const [id,a] of loaded){const next='loaded-'+(++serial);ids.set(id,next);assets.set(next,a);}
        for(const op of d.operations){if(op.tool==='image')op.asset=ids.get(op.asset);else op.settings.asset=ids.get(op.settings.asset)}const firstBrush=d.assets.find(a=>!imageIds.has(a.id));if(firstBrush)selectedAsset=ids.get(firstBrush.id);refreshBrushList();
        checkpoint();operations.splice(0,operations.length,...d.operations);draft=null;invalidate();paint();
        el('engraveStatus').textContent='刻线工程已载入，区域按当前画布尺寸显示。';
      }catch(err){el('engraveStatus').textContent=err.message}finally{e.target.value=''}
    };
  }
  function validateProject(d){
    if(d.version!==1||!Array.isArray(d.operations)||!Array.isArray(d.assets)||!Number.isInteger(d.width)||d.width<=0||!Number.isInteger(d.height)||d.height<=0)throw Error('刻线工程格式无效');
    const assetsById=new Map();for(const a of d.assets){if(typeof a.id!=='string'||assetsById.has(a.id)||typeof a.name!=='string'||typeof a.png!=='string'||!a.png.startsWith('data:image/png;base64,'))throw Error('画笔元素数据无效');assetsById.set(a.id,a)}
    for(const op of d.operations){if(op.tool==='image'){const a=assetsById.get(op.asset);if(!a||!Number.isFinite(op.threshold)||typeof op.invert!=='boolean'||typeof a.sourcePNG!=='string'||!a.sourcePNG.startsWith('data:image/png;base64,'))throw Error('整张刻线图片数据无效');continue}
      const s=op.settings;if(!['brush','polygon'].includes(op.tool)||typeof op.erase!=='boolean'||!Array.isArray(op.points)||op.points.length<(op.tool==='polygon'?3:1)||op.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))||!s||!assetsById.has(s.asset)||![s.angle,s.density,s.brushSize,s.elementSize,s.baseWidth].every(Number.isFinite)||[s.density,s.brushSize,s.elementSize,s.baseWidth].some(v=>v<=0))throw Error('刻线区域数据无效');
    }
  }
  function snapshot(){if(draft)throw Error('请先完成或取消当前绘制');sync();const pixels=new Uint8ClampedArray(foilImages.data(renderRaw()));return {width,height,revision,pixels,coordinates:{u:new Float32Array(coordinates.u),v:new Float32Array(coordinates.v),coverage:new Uint8Array(coordinates.coverage)}}}
  return {mount,binary,constrain,sample,validateProject,closesPolygon,resizeElement,paintRegion,snapshot,builtinPatterns,elementCoordinates:(asset,x,y,settings,w)=>sampler(asset,settings,w).coordinates(x,y)};
})();
