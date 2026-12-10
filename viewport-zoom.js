// Display-only zoom. Canvas pixels, editing coordinates and exported data stay unchanged.
window.foilViewport=(()=>{
  const states=new WeakMap(),padding=24;
  function borders(canvas){const s=window.getComputedStyle(canvas);return {left:parseFloat(s.borderLeftWidth),right:parseFloat(s.borderRightWidth),top:parseFloat(s.borderTopWidth),bottom:parseFloat(s.borderBottomWidth)}}
  function metrics(canvas){const r=canvas.getBoundingClientRect(),b=borders(canvas);return {left:r.left+b.left,top:r.top+b.top,width:r.width-b.left-b.right,height:r.height-b.top-b.bottom}}
  function point(canvas,e){const r=metrics(canvas);return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}}
  function contains(canvas,x,y){const r=metrics(canvas);if(x<r.left||y<r.top||x>r.left+r.width||y>r.top+r.height)return false;const state=states.get(canvas);if(!state)return true;const p=state.viewport.getBoundingClientRect(),v=state.viewport;return x>=p.left+v.clientLeft&&y>=p.top+v.clientTop&&x<=p.left+v.clientLeft+v.clientWidth&&y<=p.top+v.clientTop+v.clientHeight}
  function scale(canvas){const state=states.get(canvas);return state?state.scale:metrics(canvas).width/canvas.width}
  function panning(canvas){return !!states.get(canvas)?.pan}
  function change(state,pointer){const event=new Event('foil:viewport-changed');event.canvas=state.canvas;event.pointer=pointer;window.dispatchEvent(event)}
  function attach(canvas,label,initialFit,preview){
    const root=document.createElement('div'),toolbar=document.createElement('div'),viewport=document.createElement('div'),stage=document.createElement('div');root.className='foil-zoom';toolbar.className='foil-zoom-toolbar';viewport.className='foil-zoom-viewport';stage.className='foil-zoom-stage';
    const title=document.createElement('span');title.textContent=label;const percentage=document.createElement('output'),reset=document.createElement('button'),fit=document.createElement('button'),hint=document.createElement('span');reset.type=fit.type='button';reset.textContent='100%';fit.textContent='适应窗口';hint.textContent='滚轮缩放 · 中键拖动平移';hint.className='foil-zoom-hint';toolbar.append(title,percentage,reset,fit,hint);
    const parent=canvas.parentElement;canvas.before(root);root.append(toolbar,viewport);viewport.append(stage);stage.append(canvas);
    if(preview){parent.style.perspective='none';parent.style.padding='0';parent.style.display='block';parent.style.overflow='visible';stage.style.perspective='1000px'}
    if(canvas.id==='engraveCanvas'){parent.style.maxHeight='none';parent.style.overflow='visible'}
    Object.assign(canvas.style,{position:'absolute',display:'block',margin:'0',boxSizing:'content-box',maxWidth:'none',maxHeight:'none'});
    const state={canvas,viewport,stage,scale:1,mode:initialFit?'fit':'manual',frame:null,pan:null};states.set(canvas,state);
    function layout(next,anchor){
      if(!Number.isFinite(next)||next<=0||!canvas.width||!canvas.height)return;
      const r=viewport.getBoundingClientRect(),px=anchor?anchor.clientX-r.left-viewport.clientLeft:viewport.clientWidth/2,py=anchor?anchor.clientY-r.top-viewport.clientTop:viewport.clientHeight/2,old=state.frame;
      const u=old?(viewport.scrollLeft+px-old.left)/old.width:.5,v=old?(viewport.scrollTop+py-old.top)/old.height:.5;
      const b=borders(canvas),width=canvas.width*next,height=canvas.height*next,sw=Math.max(viewport.clientWidth,width+b.left+b.right+padding*2),sh=Math.max(viewport.clientHeight,height+b.top+b.bottom+padding*2),left=(sw-width-b.left-b.right)/2,top=(sh-height-b.top-b.bottom)/2;
      canvas.style.width=width+'px';canvas.style.height=height+'px';canvas.style.left=left+'px';canvas.style.top=top+'px';stage.style.width=sw+'px';stage.style.height=sh+'px';state.scale=next;state.frame={left:left+b.left,top:top+b.top,width,height};
      viewport.scrollLeft=state.frame.left+u*width-px;viewport.scrollTop=state.frame.top+v*height-py;percentage.textContent=(next*100).toLocaleString('zh-CN',{maximumFractionDigits:1})+'%';change(state,anchor);
    }
    function fitScale(){const b=borders(canvas),w=viewport.clientWidth-padding*2-b.left-b.right,h=viewport.clientHeight-padding*2-b.top-b.bottom;if(w>0&&h>0&&canvas.width&&canvas.height)layout(Math.min(w/canvas.width,h/canvas.height))}
    function refresh(){if(viewport.clientWidth<=0||viewport.clientHeight<=0)return;if(state.mode==='fit')fitScale();else layout(state.scale)}
    viewport.addEventListener('wheel',e=>{const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?viewport.clientHeight:1);if(delta===0)return;e.preventDefault();e.stopPropagation();state.mode='manual';layout(state.scale*Math.exp(-delta*.0015),e);if(state.pan)state.pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop}},{passive:false});
    reset.onclick=()=>{state.mode='manual';layout(1)};fit.onclick=()=>{state.mode='fit';fitScale()};
    viewport.addEventListener('pointerdown',e=>{if(e.button!==1)return;e.preventDefault();e.stopImmediatePropagation();viewport.setPointerCapture(e.pointerId);state.pan={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};viewport.classList.add('is-panning');change(state,e)},true);
    viewport.addEventListener('pointermove',e=>{if(!state.pan)return;e.preventDefault();e.stopImmediatePropagation();viewport.scrollLeft=state.pan.left+state.pan.x-e.clientX;viewport.scrollTop=state.pan.top+state.pan.y-e.clientY;change(state,e)},true);
    const end=e=>{if(!state.pan)return;e.preventDefault();e.stopImmediatePropagation();state.pan=null;viewport.classList.remove('is-panning');change(state,e)};viewport.addEventListener('pointerup',end,true);viewport.addEventListener('pointercancel',end,true);
    new ResizeObserver(refresh).observe(viewport);new MutationObserver(refresh).observe(canvas,{attributes:true,attributeFilter:['width','height']});layout(1);refresh();return {state,layout,refresh,reset,fit};
  }
  function mount(){const css=document.createElement('style');css.textContent=`.foil-zoom{min-width:0;width:100%;text-align:left}.foil-zoom-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0;font-size:12px;color:#c5d6e9}.foil-zoom-toolbar output{min-width:52px;color:#8fd9ff}.foil-zoom-toolbar button{padding:6px 9px;background:#243e59;color:white;border:1px solid #4b6785;border-radius:5px;cursor:pointer}.foil-zoom-hint{font-size:11px;color:#98aabd}.foil-zoom-viewport{position:relative;overflow:auto;height:min(70vh,620px);width:100%;border:1px solid #3b4f66;background:#090c12;overscroll-behavior:contain}.foil-zoom-stage{position:relative;min-width:100%;min-height:100%}.foil-zoom-viewport.is-panning,.foil-zoom-viewport.is-panning canvas{cursor:grabbing!important}.foil-screen .foil-zoom-viewport{height:min(65vh,560px)}`;document.head.append(css);
    for(const [id,label,fit,preview] of [['maskCanvas','蒙版编辑',true,false],['shapeCanvas','模板形状编辑',true,false],['engraveCanvas','刻线编辑',false,false],['foilEffectCanvas','效果预览',true,true]]){const canvas=document.getElementById(id);if(canvas)attach(canvas,label,fit,preview)}
  }
  return {mount,attach,metrics,point,scale,panning,contains};
})();
