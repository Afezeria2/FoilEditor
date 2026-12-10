// Independent control maps and Holo parameters; shared art, card pose and optional mask.
window.foilLayers=(()=>{
  const keys=['Match','Intensity','TolG','TolB','Offset','SpatialX','SpatialY','AngleX','AngleY','Tint','TintAlpha','PaletteFile'];
  const states=[{assigned:null,palette:null,name:'',mapSequence:0},{assigned:null,palette:null,name:'',mapSequence:0}];let mounted=false;
  const el=id=>document.getElementById(id),id=(i,key)=>(i===0?'foil':'foil2')+key;
  function changed(type,index){const e=new Event(type);e.layer=index;window.dispatchEvent(e)}
  function copy(c){const out=document.createElement('canvas');out.width=c.width;out.height=c.height;out.getContext('2d').drawImage(c,0,0);return out}
  function raw(i){if(!mounted)throw Error('贴膜图层尚未初始化');return el('film'+i+'Source').value==='editor'?window.getFoilChannelSnapshot():states[i].assigned}
  function compose(c,i){return el('film'+i+'Mask').checked?foilMask.compose(c,'rgb'):c}
  function control(i){const c=raw(i);return c&&c.width&&c.height?compose(c,i):null}
  function enabled(i){return mounted&&el('film'+i+'Enabled').checked}
  function parameters(i){const n=k=>Number(el(id(i,k)).value),color=el(id(i,'Tint')).value;return {match:n('Match'),intensity:n('Intensity'),tolG:n('TolG'),tolB:n('TolB'),offset:n('Offset'),spatial:[n('SpatialX'),n('SpatialY')],angle:[n('AngleX'),n('AngleY')],tint:[1,3,5].map(k=>parseInt(color.slice(k,k+2),16)/255),alpha:n('TintAlpha')}}
  function assign(i,c,name,editor){if(![0,1].includes(i)||!c||!c.width||!c.height)throw Error('贴膜图层或通道图尚未就绪');states[i].mapSequence++;states[i].assigned=copy(c);states[i].name=name;el('film'+i+'Source').value=editor?'editor':'assigned';el('film'+i+'Enabled').checked=true;el('film'+i+'State').textContent=name+' · '+c.width+' × '+c.height;changed('foil:layer-assigned',i);changed('foil:layers-changed',i)}
  function assignGenerated(i,c){assign(i,c,'刻线生成通道',i===0)}
  function download(name,blob){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function exportMap(i,masked){const c=masked?control(i):raw(i);if(!c)throw Error('请先为此层指定通道图');c.toBlob(blob=>{if(blob)download('foil-layer-'+(i+1)+(masked?'-final':'-raw')+'.png',blob)},'image/png')}
  function exportParameters(i){const p=parameters(i),suffix=i===0?'':'2',settings={};for(const [k,v] of Object.entries({_Intensity:i===0&&!enabled(i)?0:p.intensity,_AngleMatchMode:p.match,_ToleranceG:p.tolG,_ToleranceB:p.tolB,_PaletteOffset:p.offset}))settings[k+suffix]=v;settings['_Color'+suffix]=[...p.tint,p.alpha];settings['_PaletteSpatial'+suffix]=[...p.spatial,0,0];settings['_PaletteAngle'+suffix]=[...p.angle,0,0];if(i===1)settings._EnableLayer2=enabled(i)?1:0;download('foil-layer-'+(i+1)+'-parameters.json',new Blob([JSON.stringify({layer:i+1,enabled:enabled(i),applyMask:el('film'+i+'Mask').checked,settings},null,2)],{type:'application/json'}))}
  function mount(){
    const panel=el('foilEffectPanel'),container=document.createElement('div');container.className='film-panels';panel.querySelector('h3').textContent='双层闪膜 · 共用卡图与鼠标倾斜';panel.append(container);
    for(let i=0;i<2;i++){const section=document.createElement('fieldset');section.innerHTML=`<legend>贴膜 ${i+1} · 独立通道与参数</legend><label class="check"><input id="film${i}Enabled" type="checkbox"${i===0?' checked':''}>启用本层</label><div class="grid"><label>通道来源<select id="film${i}Source"><option value="editor">跟随通道编辑器</option><option value="assigned">独立通道图</option></select></label><label>上传本层 RGB 通道图<input id="film${i}File" type="file" accept="image/*"></label><label class="check"><input id="film${i}Mask" type="checkbox" checked>应用当前蒙版到 R</label></div><div class="mask-tools"><button id="film${i}UseCurrent">指定当前编辑器通道副本</button><button id="film${i}Export">导出本层最终通道</button><button id="film${i}ExportRaw">导出本层原始通道</button><button id="film${i}Params">导出本层参数 JSON</button></div><p id="film${i}State" role="status"></p><div class="foil-settings" id="film${i}Fields"></div>`;container.append(section);
      // Reuse the existing parameter definitions and initial values; each layer owns its controls.
      for(const key of keys){const source=el('foil'+key),label=i===0?source.closest('label'):source.closest('label').cloneNode(true);if(i===1){const input=label.querySelector('input,select');input.id=id(i,key);if(input.type!=='file')input.value=source.value}section.querySelector('#film'+i+'Fields').append(label)}
    }
    panel.append(container);const css=document.createElement('style');css.textContent='.film-panels{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}.film-panels label:not(.check){display:flex;flex-direction:column;gap:5px}.film-panels input[type=checkbox]{width:auto}.film-panels button{padding:9px;background:#245d86;border:1px solid #48739c;color:white;border-radius:6px;cursor:pointer}@media(max-width:1000px){.film-panels{grid-template-columns:1fr}}';document.head.append(css);
    mounted=true;
    for(let i=0;i<2;i++){const state=states[i],status=el('film'+i+'State');el('film'+i+'Source').value=i===0?'editor':'assigned';status.textContent=i===0?'跟随当前通道编辑器':'尚未指定通道图，请上传图片或指定编辑器通道副本';let paletteSequence=0;
      const run=fn=>{try{fn()}catch(err){status.textContent=err.message}};
      el('film'+i+'Enabled').onchange=()=>run(()=>{state.mapSequence++;if(enabled(i)&&!raw(i)){el('film'+i+'Enabled').checked=false;throw Error('请先为此层指定通道图')}changed('foil:layers-changed',i)});
      el('film'+i+'Source').onchange=()=>run(()=>{state.mapSequence++;if(enabled(i)&&!raw(i)){el('film'+i+'Enabled').checked=false;status.textContent='独立通道图尚未指定，本层未启用'}changed('foil:layer-assigned',i);changed('foil:layers-changed',i)});
      el('film'+i+'Mask').onchange=()=>changed('foil:layers-changed',i);
      el('film'+i+'UseCurrent').onclick=()=>run(()=>assign(i,window.getFoilChannelSnapshot(),'编辑器通道副本',false));
      el('film'+i+'File').onchange=async e=>{const f=e.target.files[0];if(!f)return;const token=++state.mapSequence;try{const c=await foilImages.load(f);if(token===state.mapSequence)assign(i,c,f.name,false)}catch(err){if(token===state.mapSequence)status.textContent=err.message}finally{e.target.value=''}};
      el(id(i,'PaletteFile')).onchange=async e=>{const f=e.target.files[0];if(!f)return;const token=++paletteSequence;try{const c=await foilImages.load(f);if(token===paletteSequence){state.palette=c;changed('foil:palette-changed',i)}}catch(err){if(token===paletteSequence)status.textContent=err.message}finally{e.target.value=''}};
      el('film'+i+'Export').onclick=()=>run(()=>exportMap(i,true));el('film'+i+'ExportRaw').onclick=()=>run(()=>exportMap(i,false));el('film'+i+'Params').onclick=()=>run(()=>exportParameters(i));
    }
    const note=document.createElement('p');note.className='foil-help';note.textContent='两层分别计算闪膜后叠加到同一卡图。通道图按卡片 UV 覆盖；若上传图的 R 已包含蒙版，可关闭本层“应用当前蒙版”，避免再次裁切。姿态、背景与圆角为卡片共用设置。';panel.append(note);
    const image=new Image();image.onload=()=>{const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;c.getContext('2d').drawImage(image,0,0);for(let i=0;i<2;i++){if(states[i].palette===null){states[i].palette=c;changed('foil:palette-changed',i)}}};image.onerror=()=>{el('foilStatus').textContent='内置调色板加载失败'};image.src=window.foilDefaultPaletteSource;
    changed('foil:layers-changed',0);
  }
  return {mount,raw,compose,control,enabled,parameters,assignGenerated,palette:i=>states[i].palette,get mounted(){return mounted}};
})();
