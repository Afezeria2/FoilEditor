// G/B encode target tilt, not visible rainbow colors. R remains unmasked until shared composition.
window.foilChannelGenerator=(()=>{
  const el=id=>document.getElementById(id),sat=v=>Math.max(0,Math.min(1,v)),byte=v=>Math.round(Math.max(0,Math.min(255,v)));
  let result=null,resultLayer=0,preview,channelSelect,lastGeneration=null,stale=false,applying=false,worker=null,workerId=0;
  const pending=new Map();
  function background(source,settings,mask){
    if(!worker){if(typeof Worker!=='function'||typeof window.foilGenerationWorkerSource!=='string')throw Error('当前环境无法启动后台生成线程');const url=URL.createObjectURL(new Blob([window.foilGenerationWorkerSource],{type:'text/javascript'}));worker=new Worker(url);URL.revokeObjectURL(url);
      worker.onmessage=e=>{const job=pending.get(e.data.id);if(!job)return;pending.delete(e.data.id);if(e.data.error)job.reject(Error(e.data.error));else job.resolve(e.data.pixels)};
      worker.onerror=()=>{for(const job of pending.values())job.reject(Error('后台生成线程运行失败'));pending.clear();worker.terminate();worker=null};
    }
    return new Promise((resolve,reject)=>{const id=++workerId;pending.set(id,{resolve,reject});try{worker.postMessage({id,pixels:source.pixels,width:source.width,height:source.height,settings,coordinates:source.coordinates,mask})}catch(err){pending.delete(id);reject(err)}});
  }
  function wave(t,kind){if(kind==='once')return sat(t);if(kind==='repeat')return ((t%1)+1)%1;if(kind==='pingpong')return 1-Math.abs((((t%2)+2)%2)-1);throw Error('未知的渐变循环方式')}
  function spatial(x,y,w,h,p){const a=p.angle*Math.PI/180,dx=Math.cos(a),dy=Math.sin(a),u=(x+.5)/w,v=(y+.5)/h;return wave((((u-.5)*dx+(v-.5)*dy)/(Math.abs(dx)+Math.abs(dy))+.5)*p.cycles+p.offset,p.wave)}
  function spans(bits,w,h,vertical){const out=new Float32Array(w*h);out.fill(.5);const rows=vertical?w:h,cols=vertical?h:w,index=(row,col)=>vertical?col*w+row:row*w+col;
    for(let row=0;row<rows;row++){let col=0;while(col<cols){if(!bits[index(row,col)]){col++;continue}const start=col;while(col<cols&&bits[index(row,col)])col++;const length=col-start;for(let j=0;j<length;j++)out[index(row,start+j)]=length===1?.5:j/(length-1)}}return out;
  }
  function regions(bits,w,h){const labels=new Int32Array(w*h),queue=new Int32Array(w*h);let count=0;
    for(let start=0;start<bits.length;start++){if(!bits[start]||labels[start])continue;count++;let head=0,tail=1;queue[0]=start;labels[start]=count;while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w);for(const n of [x>0?i-1:-1,x+1<w?i+1:-1,y>0?i-w:-1,y+1<h?i+w:-1])if(n>=0&&bits[n]&&!labels[n]){labels[n]=count;queue[tail++]=n}}}return labels;
  }
  function random(id,seed){let n=(Math.imul(id,374761393)^Math.imul(seed|0,668265263))|0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296}
  function local(t,shape,reverse){if(shape==='edgeCenter')t=1-Math.abs(t*2-1);else if(shape==='centerEdge')t=Math.abs(t*2-1);else if(shape!=='linear')throw Error('未知的刻线内部曲线');return reverse?1-t:t}
  function blend(space,inner,kind,weight){let target;if(kind==='lerp')target=inner;else if(kind==='offset')target=space+inner-.5;else if(kind==='multiply')target=space*inner;else if(kind==='screen')target=1-(1-space)*(1-inner);else throw Error('未知的叠加方式');return space+(target-space)*weight}
  function validate(s){
    if(!['spatial','profile','internal','region','overlay'].includes(s.mode)||!['profile','internal','region'].includes(s.overlaySource)||!['mask','profile','slope'].includes(s.rMode)||!Number.isFinite(s.strength))throw Error('生成模式或强度无效');
    for(const p of [s.g,s.b])if(![p.angle,p.cycles,p.offset,p.min,p.max,p.weight,p.seed,p.phaseFrequency,p.phaseOffset,p.phaseAmplitude].every(Number.isFinite)||p.cycles<=0||p.phaseFrequency<=0||!['cross','horizontal','vertical'].includes(p.phaseDirection)||!['horizontal','vertical'].includes(p.axis)||!['linear','edgeCenter','centerEdge'].includes(p.shape)||typeof p.reverse!=='boolean'||!['once','repeat','pingpong'].includes(p.wave)||!['lerp','offset','multiply','screen'].includes(p.blend))throw Error('通道生成参数无效');
    if(s.mode==='profile'||s.mode==='overlay'&&s.overlaySource==='profile'||s.rMode!=='mask')window.foilProfile.validate(s.profile);
  }
  function generate(pixels,w,h,s,geometry,mask){
    validate(s);if(!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0||pixels.length!==w*h*4)throw Error('刻线图尺寸无效');
    const bits=new Uint8Array(w*h);let exists=false;for(let i=0;i<bits.length;i++){bits[i]=pixels[i*4]>=128?1:0;if(bits[i])exists=true}if(!exists)throw Error('刻线图没有白色刻线，请先绘制刻线');
    const useProfile=s.mode==='profile'||s.mode==='overlay'&&s.overlaySource==='profile',needProfile=useProfile||s.rMode!=='mask';
    if(useProfile&&(!geometry||!geometry.u||!geometry.v||!geometry.coverage||[geometry.u.length,geometry.v.length,geometry.coverage.length].some(n=>n!==w*h)||!mask||mask.length!==pixels.length))throw Error('连续剖面需要刻线局部坐标、绘制区域和独立蒙版数据');
    const profile=needProfile?window.foilProfile.build(bits,w,h,s.profile):null;
    const needInternal=s.mode==='internal'||s.mode==='overlay'&&s.overlaySource==='internal',needRegion=s.mode==='region'||s.mode==='overlay'&&s.overlaySource==='region';
    const horizontal=needInternal?spans(bits,w,h,false):null,vertical=needInternal?spans(bits,w,h,true):null,labels=needRegion?regions(bits,w,h):null,out=new Uint8ClampedArray(pixels.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,k=i*4;let intensity=1;
      if(s.rMode==='profile')intensity=Math.pow(sat(profile.profile[i]),s.profile.rGamma);else if(s.rMode==='slope')intensity=Math.pow(sat(Math.hypot(profile.gx[i],profile.gy[i])*s.profile.rSlope),s.profile.rGamma);
      out[k]=bits[i]?byte(s.strength*intensity):0;out[k+3]=255;
      for(const [p,ch] of [[s.g,1],[s.b,2]]){const space=spatial(x,y,w,h,p);let t=space;
        if(useProfile&&geometry.coverage[i]&&(s.profile.shape!=='v'||bits[i])){
          const length=Math.hypot(profile.gx[i],profile.gy[i],1),normal=ch===1?-profile.gx[i]/length:profile.gy[i]/length;
          const coordinate=p.phaseDirection==='cross'?profile.distance[i]/(s.profile.width+s.profile.halo):s.profile.coordinates==='element'?(p.phaseDirection==='horizontal'?geometry.u[i]:geometry.v[i]):(p.phaseDirection==='horizontal'?(x+.5)/w:(y+.5)/h);
          let inner=.5+.5*normal;if(s.profile.shape!=='v')inner+=p.phaseAmplitude*Math.sin(2*Math.PI*(coordinate*p.phaseFrequency+p.phaseOffset));if(p.reverse)inner=1-inner;
          const amount=s.profile.shape==='v'?1:mask[k]/255;t=s.mode==='overlay'?blend(space,inner,p.blend,p.weight*amount):space+(inner-space)*amount;
        }else if(!useProfile&&bits[i]&&s.mode!=='spatial'){const source=s.mode==='overlay'?s.overlaySource:s.mode;const inner=source==='region'?random(labels[i],p.seed):local((p.axis==='horizontal'?horizontal:vertical)[i],p.shape,p.reverse);t=s.mode==='overlay'?blend(space,inner,p.blend,p.weight):inner}
        out[k+ch]=byte(p.min+(p.max-p.min)*t);
      }
    }return out;
  }
  function read(){const p=ch=>({angle:Number(el('gen_'+ch+'_angle').value),cycles:Number(el('gen_'+ch+'_cycles').value),offset:Number(el('gen_'+ch+'_offset').value),wave:el('gen_'+ch+'_wave').value,min:Number(el('gen_'+ch+'_min').value),max:Number(el('gen_'+ch+'_max').value),axis:el('gen_'+ch+'_axis').value,shape:el('gen_'+ch+'_shape').value,reverse:el('gen_'+ch+'_reverse').checked,blend:el('gen_'+ch+'_blend').value,weight:Number(el('gen_'+ch+'_weight').value),seed:Number(el('gen_'+ch+'_seed').value),phaseDirection:el('gen_'+ch+'_phaseDirection').value,phaseFrequency:Number(el('gen_'+ch+'_phaseFrequency').value),phaseOffset:Number(el('gen_'+ch+'_phaseOffset').value),phaseAmplitude:Number(el('gen_'+ch+'_phaseAmplitude').value)});
    return {targetLayer:Number(el('genTargetLayer').value),mode:el('genMode').value,overlaySource:el('genOverlaySource').value,strength:Number(el('genStrength').value),rMode:el('genRMode').value,profile:{shape:el('genProfileShape').value,coordinates:el('genProfileCoordinates').value,width:Number(el('genProfileWidth').value),halo:Number(el('genProfileHalo').value),height:Number(el('genProfileHeight').value),smoothing:Number(el('genProfileSmoothing').value),sawAngle:Number(el('genProfileSawAngle').value),rGamma:Number(el('genRGamma').value),rSlope:Number(el('genRSlope').value)},g:p('g'),b:p('b')};
  }
  function refresh(){if(!result)return;let c=window.foilLayers.compose(result,resultLayer);const ch=channelSelect.value;if(ch!=='rgb')c=foilImages.channel(c,ch);preview.width=c.width;preview.height=c.height;preview.getContext('2d').drawImage(c,0,0)}
  function mount(){
    const host=document.createElement('section');host.className='foil-preview-wrap';host.id='channelGenerationPanel';
    const number=(id,label,value,positive=false)=>`<label>${label}<input id="${id}" type="number" step="any" value="${value}"${positive?' data-parameter-key="period"':''}></label>`;
    const select=(id,label,options)=>`<label>${label}<select id="${id}">${options.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
    const fields=ch=>`<fieldset><legend>${ch.toUpperCase()} 通道 · ${ch==='g'?'横向':'纵向'}倾斜匹配目标</legend><div class="grid">${number('gen_'+ch+'_min','输出起始灰度',0)}${number('gen_'+ch+'_max','输出结束灰度',255)}<div class="gen-spatial">${number('gen_'+ch+'_angle','空间渐变方向（度）',ch==='g'?0:-90)}${number('gen_'+ch+'_cycles','空间渐变周期数',1,true)}${number('gen_'+ch+'_offset','空间渐变相位偏移',0)}${select('gen_'+ch+'_wave','空间渐变循环',[['once','单次'],['repeat','循环'],['pingpong','往返']])}</div><div class="gen-local">${select('gen_'+ch+'_axis','局部波纹方向 / 简单截面方向',ch==='g'?[['horizontal','横向截面'],['vertical','纵向截面']]:[['vertical','纵向截面'],['horizontal','横向截面']])}</div><div class="gen-internal">${select('gen_'+ch+'_shape','截面灰度变化',[['linear','一侧至另一侧'],['edgeCenter','两侧边缘至中心'],['centerEdge','中心至两侧边缘']])}</div><div class="gen-local"><label class="check"><input id="gen_${ch}_reverse" type="checkbox">反转局部角度</label></div><div class="gen-phase">${select('gen_'+ch+'_phaseDirection','局部周期方向',[['cross','随刻线轮廓变化（距离场）'],['horizontal','横向坐标'],['vertical','纵向坐标']])}${number('gen_'+ch+'_phaseFrequency','局部周期数（每个剖面宽度或坐标周期）',3,true)}${number('gen_'+ch+'_phaseOffset','局部相位偏移',ch==='g'?0:.25)}${number('gen_'+ch+'_phaseAmplitude','局部周期振幅（0 为仅剖面坡度）',.15)}</div><div class="gen-region">${number('gen_'+ch+'_seed','连通区域随机种子',ch==='g'?1024:2048)}</div><div class="gen-overlay">${select('gen_'+ch+'_blend','叠加方式',[['offset','以空间渐变为基准偏移'],['lerp','加权混合'],['multiply','相乘'],['screen','滤色']])}${number('gen_'+ch+'_weight','叠加强度（0 为空间渐变，1 为完整叠加）',.5)}</div></div></fieldset>`;
    host.innerHTML=`<h2>从刻线图生成通道</h2><div class="grid">${select('genTargetLayer','生成目标贴膜',[['0','贴膜 1'],['1','贴膜 2']])}${select('genMode','生成模式',[['profile','刻痕两侧斜面角度'],['overlay','空间与局部叠加'],['spatial','整体空间渐变'],['internal','简单横纵截面'],['region','连通区域随机']])}${select('genOverlaySource','叠加的局部数据',[['profile','刻痕两侧斜面角度'],['internal','简单横纵截面'],['region','连通区域随机']])}${number('genStrength','R 通道最大强度（灰度值）',255)}${select('genRMode','R 强度来源',[['mask','刻痕固定强度'],['profile','槽深 / 剖面高度'],['slope','斜面坡度强度']])}</div><fieldset id="genProfileControls"><legend>刻痕几何与独立强度</legend><div class="grid">${select('genProfileShape','剖面形状',[['v','V 形凹刻（两个斜面）'],['round','圆弧起伏'],['triangle','三角起伏'],['saw','锯齿起伏']])}${number('genProfileWidth','剖面半宽（像素）',4,true)}${number('genProfileHalo','沟槽外延（像素）',2)}${number('genProfileHeight','V 槽深度 / 起伏高度（像素）',4)}${number('genProfileSmoothing','方向 / 剖面平滑（像素，0 为关闭）',.8)}${number('genProfileSawAngle','锯齿朝向（度）',0)}${select('genProfileCoordinates','横向 / 纵向周期的坐标来源',[['element','跟随绘制元素'],['image','整幅图像坐标']])}${number('genRGamma','R 强度曲线指数',1,true)}${number('genRSlope','R 坡度强度倍率',1,true)}</div></fieldset><p class="foil-help">白色刻线是槽口范围，中心线是槽底。V 槽宽度跟随刻线图和元素缩放，槽深决定左右斜面的坡度；直线每侧是一个朝向一致的面，弯线两侧朝向随曲线转动。方向平滑只用于曲线朝向，不把 V 槽圆化；V 槽不叠加周期波纹。R 默认控制整条刻痕的强度，最终只合成一次蒙版。单像素宽度无法显示两个面，可放大画笔元素后生成。</p><div class="gen-fields">${fields('g')}${fields('b')}</div><div class="mask-tools"><button id="genRun">生成 RGB 并更新闪膜预览</button><button id="genViewFoil">返回立体卡片预览</button>${select('genPreviewChannel','生成结果预览',[['rgb','RGB 合成'],['r','R · 生效区域'],['g','G · 横向角度'],['b','B · 纵向角度']])}</div><p id="genStatus" role="status">完成刻线绘制后选择模式生成。</p><canvas id="genPreview" width="0" height="0"></canvas>`;
    el('engravingScreen').append(host);preview=el('genPreview');channelSelect=el('genPreviewChannel');
    const jump=document.createElement('button');jump.type='button';jump.textContent='从刻线生成 RGB 通道';jump.onclick=()=>host.scrollIntoView({block:'start',behavior:'smooth'});el('engravingScreen').querySelector('.engrave-head').append(jump);
    const css=document.createElement('style');css.textContent=`#channelGenerationPanel{margin-top:24px}.gen-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px}.gen-fields .grid>div{display:flex;flex-direction:column;gap:10px}.gen-fields label,#channelGenerationPanel>.grid label{display:flex;flex-direction:column;gap:5px}.gen-fields .check{flex-direction:row}#channelGenerationPanel [hidden]{display:none!important}#genPreview{max-width:100%;height:auto;image-rendering:pixelated}#channelGenerationPanel button{padding:10px;background:#245d86;color:white;border:1px solid #48739c;border-radius:6px}@media(max-width:850px){.gen-fields{grid-template-columns:1fr}}`;document.head.append(css);
    function sync(){const m=el('genMode').value,overlay=m==='overlay',source=overlay?el('genOverlaySource').value:m,profile=source==='profile';
      el('genOverlaySource').parentElement.hidden=!overlay;el('genProfileControls').hidden=!profile&&el('genRMode').value==='mask';
      const v=profile&&el('genProfileShape').value==='v';el('genProfileHeight').dataset.parameterKey=el('genProfileShape').value==='v'?'period':'';for(const id of ['genProfileWidth','genProfileHalo','genProfileSawAngle','genProfileCoordinates'])el(id).parentElement.hidden=el('genProfileShape').value==='v';for(const ch of ['g','b'])el('gen_'+ch+'_axis').parentElement.hidden=v;const visible={spatial:m==='spatial'||overlay,local:profile||source==='internal',phase:profile&&!v,internal:source==='internal',region:source==='region',overlay};
      for(const [name,show] of Object.entries(visible))host.querySelectorAll('.gen-'+name).forEach(e=>e.hidden=!show);
    }
    let changeRevision=0,ownership=0,busy=false,queued=null,active=null;
    function dirty(){stale=true;changeRevision++;el('genStatus').textContent=busy?'后台计算中；当前新改动尚未生成。':result?'参数或刻线已变化，请重新生成。':'完成刻线绘制后选择模式生成。'}
    el('genProfileShape').onchange=()=>{sync();dirty()};el('genRMode').onchange=()=>{sync();dirty()};el('genMode').onchange=()=>{sync();dirty()};el('genOverlaySource').onchange=()=>{sync();dirty()};host.querySelectorAll('input,select').forEach(e=>e.addEventListener('input',dirty));sync();
    async function enqueue(source,settings,revision){
      queued={source,settings,revision,ownership};if(busy)return;busy=true;el('genRun').disabled=true;
      try{while(queued){active=queued;queued=null;const job=active;el('genStatus').textContent='正在后台计算刻痕中心、两侧斜面与 RGB 通道…';
        const pixels=await background(job.source,job.settings,foilImages.data(foilMask.render(job.source.width,job.source.height)));
        if(job.ownership!==ownership||queued)continue;
        const c=foilImages.fromPixels(pixels,job.source.width,job.source.height);applying=true;try{if(job.settings.targetLayer===0)window.importFoilChannels(c,'rgb','luminance');window.foilLayers.assignGenerated(job.settings.targetLayer,c)}finally{applying=false}result=c;resultLayer=job.settings.targetLayer;lastGeneration=job;refresh();stale=changeRevision!==job.revision;
        el('genStatus').textContent='RGB 通道已生成并应用到贴膜 '+(resultLayer+1)+'。'+(stale?'后续参数或刻线改动仍需重新生成。':'返回立体预览观察双层效果，通过对应贴膜的导出按钮保存。');
      }}catch(err){if(active?.ownership===ownership)el('genStatus').textContent=err.message}finally{busy=false;active=null;el('genRun').disabled=false}
    }
    el('genRun').onclick=async()=>{try{if(!foilParameters.valid())throw Error('请先修正标红的数值');const source=foilEngraving.snapshot(),settings=read();validate(settings);await enqueue(source,settings,changeRevision)}catch(err){el('genStatus').textContent=err.message}};
    el('genViewFoil').onclick=()=>{el('engraveBack').click();el('foilEffectPanel').scrollIntoView({block:'start',behavior:'smooth'})};channelSelect.onchange=refresh;
    window.addEventListener('foil:mask-changed',async()=>{try{const job=active||lastGeneration;if(job&&job.settings.profile.shape!=='v'&&(job.settings.mode==='profile'||job.settings.mode==='overlay'&&job.settings.overlaySource==='profile')){if(job.source.width!==el('rgbPreview').width||job.source.height!==el('rgbPreview').height){dirty();return}await enqueue(job.source,job.settings,job.revision)}else refresh()}catch(err){el('genStatus').textContent=err.message}});window.addEventListener('foil:engraving-changed',dirty);
    function detach(){if(!applying){ownership++;queued=null;lastGeneration=null;if(result||busy)el('genStatus').textContent='当前通道已由其他操作更新；后台结果不会覆盖它。'}}window.addEventListener('foil:channels-imported',detach);window.addEventListener('foil:procedural-generated',detach);
    window.addEventListener('foil:layer-assigned',e=>{const target=active?active.settings.targetLayer:lastGeneration?lastGeneration.settings.targetLayer:resultLayer;if(e.layer===target)detach()});window.addEventListener('foil:layers-changed',refresh);
  }
  return {generate,spatial,spans,regions,blend,validate,mount};
})();
