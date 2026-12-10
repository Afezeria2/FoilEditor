from pathlib import Path
import hashlib
import json
import re
from parameter_policy import transform

root = Path(__file__).resolve().parent.parent
source = root / 'source' / 'base-editor.html'
target = root.joinpath('index.html')
s = source.read_text(encoding='utf-8')
s = s.replace('RGB 闪膜通道生成器 V17', '卡图闪膜编辑器').replace('RGB 闪膜通道生成器 V18.2', '卡图闪膜编辑器')
s = s.replace("const canvas=work[ch],a=document.createElement('a');", "const canvas=window.foilMask.compose(work[ch],ch),a=document.createElement('a');")
s = s.replace("target.getContext('2d',{alpha:false}).drawImage(source,0,0);", "target.getContext('2d',{alpha:false}).drawImage(window.foilMask.compose(source,target.id==='rgbPreview'?'rgb':ch),0,0);")
s = s.replace("function showPreview(){", "window.refreshFoilMask=()=>{showPreview();window.dispatchEvent(new Event('foil:updated'))};\nfunction showPreview(){")
s = s.replace('uniform sampler2D u_palette;', 'uniform sampler2D u_palette;\nuniform sampler2D u_art;\nuniform float u_hasArt;')
s = s.replace('clamp(brightness*u_intensity*u_tintAlpha*mask,0.0,1.0)', 'clamp(matchAngle*u_intensity*u_tintAlpha,-1.0,1.0)*r*mask')
s = s.replace('outColor=vec4(min(vec3(1.0),u_bg+emission),1.0);', 'vec4 art=texture(u_art,uv);\n vec3 base=u_hasArt>0.5?art.rgb:u_bg;\n outColor=vec4(clamp(base+emission,0.0,1.0),mask*(u_hasArt>0.5?art.a:1.0));')
s = s.replace("'u_control','u_palette','u_res'", "'u_art','u_hasArt','u_control','u_palette','u_res'")
s = s.replace('const control=tex(0),palette=tex(1);', 'const artTexture=tex(2);gl.uniform1i(uni.u_art,2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));\nwindow.addEventListener("foil:art",()=>{upload(artTexture,2,window.foilMask.art);gl.uniform1f(uni.u_hasArt,1);});\nconst control=tex(0),palette=tex(1);')
s = s.replace('paletteReady=false,playing=true', 'paletteReady=false,playing=false')
s = s.replace("$('foilPlay').onclick=()=>setPlay(!playing);", "setPlay(false);$('foilPlay').onclick=()=>setPlay(!playing);")
s = s.replace('paintWheel(tilt);', "view.style.transform=`rotateX(${-(tilt[1]-.5)*40}deg) rotateY(${(tilt[0]-.5)*40}deg)`;\npaintWheel(tilt);")
s = s.replace("const wheel=$('foilWheel')", "const screen=view.parentElement;screen.addEventListener('pointermove',e=>{const b=screen.getBoundingClientRect();manual=[clamp((e.clientX-b.left)/b.width,0,1),clamp(1-(e.clientY-b.top)/b.height,0,1)];setPlay(false)});screen.addEventListener('pointerleave',()=>{manual=[.5,.5]});\nconst wheel=$('foilWheel')")
s = s.replace('</head>', '<style>.foil-screen{perspective:1000px;align-items:center;padding:40px;min-height:580px}.foil-screen canvas{max-height:500px;max-width:90%;border-radius:12px;box-shadow:3px 4px 0 #263244,8px 15px 35px #000b;will-change:transform}#maskCanvas{max-height:620px;touch-action:none;cursor:crosshair}.mask-tools{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.mask-tools button{padding:8px;background:#245d86;color:white;border:0;border-radius:5px}</style></head>')
# Install the mask API before original scripts execute.
s = s.replace('<script>', '<script src="mask-editor.js"></script><script>', 1)
s = s.replace('</body>', '<script>foilMask.mount()</script></body>')
s = transform(s)
# Promote the existing dimension inputs to a dedicated card-level panel.
dimension_fields = []
for key, label in [('width', '整张卡宽度'), ('height', '整张卡高度')]:
    match = re.search(r'<div class="field"><label>[^<]*</label><input id="'+key+r'"[^>]*></div>', s)
    if not match:
        raise RuntimeError('Missing card dimension field: '+key)
    dimension_fields.append(re.sub(r'<label>[^<]*</label>', '<label for="'+key+'">'+label+'（像素）</label>', match.group()))
    s = s[:match.start()] + s[match.end():]
card_panel = '<fieldset id="cardDimensions"><legend>整张卡尺寸</legend><div class="grid">'+''.join(dimension_fields)+'</div><button type="button" id="applyCardDimensions">应用尺寸</button><p class="info">宽高必须为正整数。应用后按新尺寸缩放当前通道，蒙版与刻线保留相对位置；导出使用此像素尺寸。独立贴膜通道图按卡片 UV 覆盖，保留其原始分辨率。</p><p id="cardDimensionsStatus" role="status"></p></fieldset>'
s = s.replace('<section class="gb-panel" id="gbEditor">', card_panel+'<section class="gb-panel" id="gbEditor">', 1)
s = s.replace("window.dispatchEvent(new Event('foil:updated'));", "window.dispatchEvent(new Event('foil:updated'));window.dispatchEvent(new Event('foil:procedural-generated'));", 1)
s = s.replace('<script src="mask-editor.js"></script>', '<script src="image-import.js"></script><script src="mask-editor.js"></script>')
s = s.replace('<script src="mask-editor.js"></script>', '<script src="viewport-zoom.js"></script><script src="mask-editor.js"></script>')
s = s.replace('<script src="mask-editor.js"></script>', '<script src="mask-editor.js"></script><script src="foil-layers.js"></script>')
s = s.replace('foilMask.mount();foilParameters.mount()', 'foilMask.mount();foilImages.mount();foilParameters.mount()')
s = s.replace('<script src="mask-editor.js"></script>', '<script src="mask-editor.js"></script><script src="engraving-editor.js"></script>')
s = s.replace('foilImages.mount();foilParameters.mount()', 'foilImages.mount();foilEngraving.mount();foilParameters.mount()')
s = s.replace('<script src="engraving-editor.js"></script>', '<script src="engraving-editor.js"></script><script src="channel-generator.js"></script>')
s = s.replace('<script src="channel-generator.js"></script>', '<script src="profile-field.js"></script><script src="channel-generator.js"></script>')
worker_source = 'self.window=self;\n' + root.joinpath('profile-field.js').read_text(encoding='utf-8') + '\n' + root.joinpath('channel-generator.js').read_text(encoding='utf-8') + "\nself.onmessage=e=>{const d=e.data;try{const pixels=self.foilChannelGenerator.generate(d.pixels,d.width,d.height,d.settings,d.coordinates,d.mask);self.postMessage({id:d.id,pixels},[pixels.buffer])}catch(err){self.postMessage({id:d.id,error:err.message})}};"
worker_bootstrap = '<script>window.foilGenerationWorkerSource=' + json.dumps(worker_source, ensure_ascii=False).replace('<', '\\u003c') + ';</script>'
s = s.replace('<script src="channel-generator.js"></script>', worker_bootstrap+'<script src="channel-generator.js"></script>')
s = s.replace('foilEngraving.mount();foilParameters.mount()', 'foilEngraving.mount();foilChannelGenerator.mount();foilParameters.mount()')
s = s.replace('foilChannelGenerator.mount();foilParameters.mount()', 'foilChannelGenerator.mount();foilLayers.mount();foilParameters.mount()')
s = s.replace('foilLayers.mount();foilParameters.mount()', 'foilLayers.mount();foilViewport.mount();foilParameters.mount()')
s = s.replace("function pos(e){const rect=canvas.getBoundingClientRect();return{x:(e.clientX-rect.left)*480/rect.width,y:(e.clientY-rect.top)*480/rect.height}}", "function pos(e){const p=window.foilViewport.point(canvas,e);return {x:p.x*480,y:p.y*480}}")
import_hook = """
window.resizeFoilCard=()=>{
 const w=Number($g('width').value),h=Number($g('height').value);
 if(!$g('width').value.trim()||!$g('height').value.trim()||!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=0||h<=0)throw Error('整张卡宽高必须为大于零的整数像素');
 const targets=[work.r,work.g,work.b,work.rgb,liveWork.r,liveWork.g,liveWork.b];
 const resized=targets.map(c=>{const out=document.createElement('canvas');out.width=w;out.height=h;const ctx=out.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,w,h);return out});
 targets.forEach((c,i)=>{c.width=w;c.height=h;c.getContext('2d').drawImage(resized[i],0,0)});
 showPreview();window.dispatchEvent(new Event('foil:channels-imported'));window.dispatchEvent(new Event('foil:updated'));
 $g('cardDimensionsStatus').textContent='当前整张卡：'+w+' × '+h+' 像素';
};
$g('applyCardDimensions').onclick=()=>{try{window.resizeFoilCard()}catch(err){$g('cardDimensionsStatus').textContent=err.message}};
window.getFoilChannelSnapshot=()=>{if(!work.rgb.width||!work.rgb.height)return null;const c=document.createElement('canvas');c.width=work.rgb.width;c.height=work.rgb.height;c.getContext('2d').drawImage(work.rgb,0,0);return c};
window.importFoilChannels=(image,channels,source)=>{
 if(!window.foilParameters.valid())throw Error('请先修正无效参数后再导入');
 const w=image.width,h=image.height;
 if(channels!=='rgb'&&(w!==Number($g('width').value)||h!==Number($g('height').value)))throw Error('单通道图片尺寸必须与当前画布一致（'+$g('width').value+' × '+$g('height').value+'）');
 const selected=channels==='rgb'?['r','g','b']:[channels];
 const decoded=Object.fromEntries(selected.map(ch=>[ch,window.foilImages.channel(image,channels==='rgb'?ch:source)]));
 if(channels==='rgb'){$g('width').value=w;$g('height').value=h;}
 for(const ch of selected){const prefix='gb_'+ch+'_';uploadedImages[ch]=decoded[ch];configs[ch].mode='image';$g(prefix+'mode').value='image';$g(prefix+'mode').dispatchEvent(new Event('change'));$g(prefix+'imageAngle').value=0;$g(prefix+'imageTileX').value=1;$g(prefix+'imageTileY').value=1;$g(prefix+'imageInfo').textContent='已导入独立 '+ch.toUpperCase()+' 通道 · '+w+' × '+h;}
 for(const ch of selected){work[ch].width=w;work[ch].height=h;work[ch].getContext('2d').drawImage(decoded[ch],0,0);liveWork[ch].width=w;liveWork[ch].height=h;liveWork[ch].getContext('2d').drawImage(decoded[ch],0,0);}
 work.rgb.width=w;work.rgb.height=h;
 const rd=window.foilImages.data(work.r),gd=window.foilImages.data(work.g),bd=window.foilImages.data(work.b),combined=work.rgb.getContext('2d').createImageData(w,h);
 for(let i=0;i<combined.data.length;i+=4){combined.data[i]=rd[i];combined.data[i+1]=gd[i];combined.data[i+2]=bd[i];combined.data[i+3]=255}
 work.rgb.getContext('2d').putImageData(combined,0,0);showPreview();$g('commitStatus').textContent='导入通道已合成，动态预览已更新';window.dispatchEvent(new Event('foil:updated'));window.dispatchEvent(new Event('foil:channels-imported'));
};
"""
s = s.replace('let timer,pendingRegenerate=false,liveTimer=null,liveBusy=false,livePending=false;', import_hook+'\nlet timer,pendingRegenerate=false,liveTimer=null,liveBusy=false,livePending=false;')
s = s.replace("function schedule(){clearTimeout(liveTimer);", "function schedule(){if(Number($g('width').value)!==work.rgb.width||Number($g('height').value)!==work.rgb.height)return;clearTimeout(liveTimer);")
s = s.replace("window.getFoilChannelSnapshot=()=>", "window.addEventListener('foil:updated',()=>{$g('cardDimensionsStatus').textContent='当前整张卡：'+work.rgb.width+' × '+work.rgb.height+' 像素'});\nwindow.getFoilChannelSnapshot=()=>", 1)
palette_source = re.search(r"paletteImg.src='([^']+)';", s).group(1)
preview_marker = s.index("const $=id=>document.getElementById(id),view=$('foilEffectCanvas')")
preview_start = s.rfind('<script>', 0, preview_marker)
preview_end = s.index('</script>', preview_marker) + len('</script>')
s = s[:preview_start] + '<script>window.foilDefaultPaletteSource=' + json.dumps(palette_source) + ';</script><script src="foil-preview.js"></script>' + s[preview_end:]
s = s.replace('RGB · 最终合成图', '通道编辑器 · RGB（可指定给任意贴膜）')
s = re.sub(r'(<div class="foil-help" id="foilStatus">)[^<]*(</div>)', r'\1为两层分别指定通道图与参数，鼠标移动可观察叠加效果。\2', s)
target.write_text(s, encoding='utf-8')
standalone = s.replace('<script src="mask-editor.js"></script>', '<script>'+root.joinpath('mask-editor.js').read_text(encoding='utf-8')+'</script>')
standalone = standalone.replace('<script src="parameter-policy.js"></script>', '<script>'+root.joinpath('parameter-policy.js').read_text(encoding='utf-8')+'</script>')
standalone = standalone.replace('<script src="image-import.js"></script>', '<script>'+root.joinpath('image-import.js').read_text(encoding='utf-8')+'</script>')
standalone = standalone.replace('<script src="engraving-editor.js"></script>', '<script>'+root.joinpath('engraving-editor.js').read_text(encoding='utf-8')+'</script>')
standalone = standalone.replace('<script src="channel-generator.js"></script>', '<script>'+root.joinpath('channel-generator.js').read_text(encoding='utf-8')+'</script>')
standalone = standalone.replace('<script src="profile-field.js"></script>', '<script>'+root.joinpath('profile-field.js').read_text(encoding='utf-8')+'</script>')
for module in ['foil-layers.js', 'foil-preview.js', 'viewport-zoom.js']:
    standalone = standalone.replace('<script src="'+module+'"></script>', '<script>'+root.joinpath(module).read_text(encoding='utf-8')+'</script>')
root.joinpath('foil-editor.html').write_text(standalone, encoding='utf-8')
print(target)
print('source SHA256:',hashlib.sha256(source.read_bytes()).hexdigest())
