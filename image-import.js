// Pixel operations shared by channel import and raster masks.
window.foilImages=(()=>{
  function extract(rgba,source){
    const out=new Uint8ClampedArray(rgba.length),indices={r:0,g:1,b:2,a:3};
    if(source!=='luminance'&&!(source in indices))throw Error('未知的通道读取方式');
    for(let i=0;i<rgba.length;i+=4){const v=source==='luminance'?Math.round(.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2]):rgba[i+indices[source]];out[i]=out[i+1]=out[i+2]=v;out[i+3]=255}return out;
  }
  function mask(rgba,source,invert){const out=extract(rgba,source);for(let i=0;i<out.length;i+=4){let v=out[i];if(source!=='a')v=Math.round(v*rgba[i+3]/255);if(invert)v=255-v;out[i]=out[i+1]=out[i+2]=v}return out}
  function fromPixels(data,width,height){const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').putImageData(new ImageData(data,width,height),0,0);return c}
  async function load(file){if(!file)throw Error('请选择图片');const url=URL.createObjectURL(file);try{const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('图片读取失败：'+file.name));im.src=url});const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d').drawImage(im,0,0);return c}finally{URL.revokeObjectURL(url)}}
  function data(c){return c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data}
  function channel(c,source){return fromPixels(extract(data(c),source),c.width,c.height)}
  function mount(){
    const host=document.createElement('section');host.className='foil-preview-wrap';host.innerHTML=`<h3>导入通道图</h3><div class="grid"><label>上传 RGB 合成通道图<input id="importRGB" type="file" accept="image/*"></label><div class="foil-help">按原始红、绿、蓝分量拆分为三个独立灰度通道，画布尺寸同步为图片尺寸，并立即更新合成图和闪膜预览。不会把 RGB 合成图转换成亮度。</div><label>单通道图片读取方式<select id="importChannelSource"><option value="luminance">灰度亮度</option><option value="r">红色分量</option><option value="g">绿色分量</option><option value="b">蓝色分量</option><option value="a">透明度分量</option></select></label><div class="foil-help">单通道导入仅替换指定通道；图片尺寸须与当前画布相同。导入后仍可使用该通道的图片旋转、平铺参数。</div>${['r','g','b'].map(ch=>`<label>上传 ${ch.toUpperCase()} 通道<input id="importSingle_${ch}" type="file" accept="image/*"></label>`).join('')}</div><p id="channelImportStatus" role="status" class="foil-help"></p>`;
    document.getElementById('foilEffectPanel').before(host);
    let sequence=0;
    function bind(id,channels){document.getElementById(id).onchange=async e=>{const file=e.target.files[0];if(!file)return;const token=++sequence,source=document.getElementById('importChannelSource').value,status=document.getElementById('channelImportStatus');status.textContent='正在读取通道图…';try{const c=await load(file);if(token!==sequence)return;window.importFoilChannels(c,channels,source);status.textContent=`已导入 ${file.name}（${c.width} × ${c.height}），${channels==='rgb'?'RGB 已独立拆分':channels.toUpperCase()+' 通道已替换'}。`}catch(err){if(token===sequence)status.textContent=err.message}finally{e.target.value=''}}}
    bind('importRGB','rgb');for(const ch of ['r','g','b'])bind('importSingle_'+ch,ch);
  }
  return {extract,mask,fromPixels,load,data,channel,mount};
})();
