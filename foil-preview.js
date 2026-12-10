// Two independently sampled Holo layers, composed like UI/CardFoil (signed additive emissions).
window.foilPreviewMath=(()=>{
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function axis(a,b,t){if(t<=0||t>=1)return 1;const x=clamp(Math.abs(a-b)/t,0,1);return 1-x*x*(3-2*x)}
  function emission(control,palette,tilt,p){if(control[0]<=0||p.alpha<=0||p.intensity===0)return [0,0,0];const g=p.tolG>0&&p.tolG<1,b=p.tolB>0&&p.tolB<1,x=axis(tilt[0],control[1],p.tolG),y=axis(tilt[1],control[2],p.tolB),match=!g&&!b?1:!g?y:!b?x:p.match<.5?x*y:Math.max(x,y),strength=clamp(match*p.intensity*p.alpha,-1,1)*control[0];return palette.map((v,i)=>v*p.tint[i]*strength)}
  function composite(art,first,second){return art.map((v,i)=>clamp(v+first[i]+second[i],0,1))}
  return {axis,emission,composite};
})();
(()=>{
  const el=id=>document.getElementById(id),view=el('foilEffectCanvas'),gl=view.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,preserveDrawingBuffer:true});
  if(!gl){el('foilStatus').textContent='当前浏览器不支持 WebGL2，无法启动双层预览';return}
  const vert=`#version 300 es
in vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.,1.);}`;
  const frag=`#version 300 es
precision highp float;
uniform sampler2D u_art,u_control0,u_palette0,u_control1,u_palette1;
uniform vec2 u_res,u_tilt,u_tol0,u_tol1,u_spatial0,u_spatial1,u_angle0,u_angle1;
uniform vec4 u_tint0,u_tint1;
uniform vec3 u_bg;
uniform float u_hasArt,u_corner,u_enabled0,u_enabled1,u_match0,u_match1,u_intensity0,u_intensity1,u_offset0,u_offset1;
out vec4 outColor;
float axisMatch(float a,float b,float t){return t<=0.||t>=1.?1.:1.-smoothstep(0.,t,abs(a-b));}
vec3 foil(sampler2D control,sampler2D palette,vec2 uv,vec2 tolerance,float mode,float intensity,float offset,vec2 spatial,vec2 angle,vec4 tint){
 float r=texture(control,uv).r;if(r<=0.||tint.a<=0.||intensity==0.)return vec3(0.);
 ivec2 size=textureSize(control,0),pixel=clamp(ivec2(floor(uv*vec2(size))),ivec2(0),size-ivec2(1));vec2 target=texelFetch(control,pixel,0).gb;
 bool g=tolerance.x>0.&&tolerance.x<1.,b=tolerance.y>0.&&tolerance.y<1.;float x=axisMatch(u_tilt.x,target.x,tolerance.x),y=axisMatch(u_tilt.y,target.y,tolerance.y);
 float matchAngle=!g&&!b?1.:!g?y:!b?x:mode<.5?x*y:max(x,y);
 float phase=fract(dot(uv,spatial)+dot(u_tilt-vec2(.5),angle)+offset);
 return texture(palette,vec2(phase,.5)).rgb*tint.rgb*clamp(matchAngle*intensity*tint.a,-1.,1.)*r;
}
void main(){vec2 uv=vec2(gl_FragCoord.x/u_res.x,1.-gl_FragCoord.y/u_res.y);vec4 art=texture(u_art,uv);vec3 base=u_hasArt>.5?art.rgb:u_bg,light=vec3(0.);
 if(u_enabled0>.5)light+=foil(u_control0,u_palette0,uv,u_tol0,u_match0,u_intensity0,u_offset0,u_spatial0,u_angle0,u_tint0);
 if(u_enabled1>.5)light+=foil(u_control1,u_palette1,uv,u_tol1,u_match1,u_intensity1,u_offset1,u_spatial1,u_angle1,u_tint1);
 vec2 q=abs(uv-.5)-(.5-u_corner);float d=length(max(q,0.))+min(max(q.x,q.y),0.)-u_corner,mask=1.-smoothstep(-.002,0.,d);
 outColor=vec4(clamp(base+light*mask,0.,1.),mask*(u_hasArt>.5?art.a:1.));}`;
  function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
  let program;try{program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vert));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,frag));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))}catch(err){el('foilStatus').textContent='双层着色器错误：'+err.message;return}
  gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);const position=gl.getAttribLocation(program,'a_pos');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const uniform=new Map(),u=name=>{if(!uniform.has(name))uniform.set(name,gl.getUniformLocation(program,name));return uniform.get(name)};
  function texture(unit,palette){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,palette?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));return t}
  const textures=[texture(0,false),texture(1,true),texture(2,false),texture(3,false),texture(4,true)],controlReady=[false,false],paletteReady=[false,false];let artReady=false;
  for(const [name,unit] of [['u_control0',0],['u_palette0',1],['u_art',2],['u_control1',3],['u_palette1',4]])gl.uniform1i(u(name),unit);
  function upload(unit,c){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,textures[unit]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,0);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c)}
  function controls(){if(!foilLayers.mounted)return;const source=el('rgbPreview');if(!source.width||!source.height)return;view.width=source.width;view.height=source.height;for(let i=0;i<2;i++){const c=foilLayers.control(i);controlReady[i]=!!c;if(c)upload(i===0?0:3,c)}}
  function palettes(){if(!foilLayers.mounted)return;for(let i=0;i<2;i++){const c=foilLayers.palette(i);paletteReady[i]=!!c;if(c)upload(i===0?1:4,c)}}
  window.addEventListener('foil:updated',controls);window.addEventListener('foil:layers-changed',controls);window.addEventListener('foil:palette-changed',palettes);window.addEventListener('foil:art',()=>{upload(2,foilMask.art);artReady=true});
  const wheel=el('foilWheel'),wc=wheel.getContext('2d'),screen=view.parentElement,n=id=>Number(el(id).value),color=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  let playing=false,manual=[.5,.5],last=performance.now(),phase=0,dragging=false;
  function play(on){playing=on;el('foilPlay').textContent=on?'暂停自动旋转':'播放自动旋转'}play(false);el('foilPlay').onclick=()=>play(!playing);el('foilResetTilt').onclick=()=>{play(false);manual=[.5,.5]};
  screen.addEventListener('pointermove',e=>{if(e.target.closest('.foil-zoom-toolbar'))return;const r=screen.getBoundingClientRect();manual=[Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),Math.max(0,Math.min(1,1-(e.clientY-r.top)/r.height))];play(false)});screen.addEventListener('pointerleave',()=>manual=[.5,.5]);
  function move(e){const r=wheel.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*180-90,y=90-(e.clientY-r.top)/r.height*180,length=Math.hypot(x,y),scale=length>83?83/length:1;manual=[.5+x*scale/166,.5+y*scale/166];play(false)}
  wheel.addEventListener('pointerdown',e=>{dragging=true;wheel.setPointerCapture(e.pointerId);move(e)});wheel.addEventListener('pointermove',e=>{if(dragging)move(e)});wheel.addEventListener('pointerup',()=>dragging=false);wheel.addEventListener('pointercancel',()=>dragging=false);
  function paintWheel(t){wc.clearRect(0,0,180,180);wc.fillStyle='#111c2b';wc.beginPath();wc.arc(90,90,83,0,Math.PI*2);wc.fill();wc.strokeStyle='#657a96';wc.stroke();wc.beginPath();wc.moveTo(7,90);wc.lineTo(173,90);wc.moveTo(90,7);wc.lineTo(90,173);wc.stroke();wc.fillStyle='#85d9ff';wc.beginPath();wc.arc(90+(t[0]-.5)*166,90-(t[1]-.5)*166,7,0,Math.PI*2);wc.fill()}
  el('foilSave').onclick=()=>{const a=document.createElement('a');a.download='foil-two-layer-preview.png';a.href=view.toDataURL('image/png');a.click()};
  function frame(now){const dt=Math.min((now-last)/1000,.1);last=now;if(foilLayers.mounted&&foilParameters.valid()){if(playing)phase+=dt*2*Math.PI/n('foilPeriod');const angle=phase+n('foilStart')*Math.PI/180,tilt=playing?[.5+Math.cos(angle)*n('foilAmpX'),.5+Math.sin(angle)*n('foilAmpY')]:manual;paintWheel(tilt);view.style.transform=`rotateX(${-(tilt[1]-.5)*40}deg) rotateY(${(tilt[0]-.5)*40}deg)`;
      gl.useProgram(program);gl.viewport(0,0,view.width,view.height);for(let unit=0;unit<textures.length;unit++){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,textures[unit])}
      gl.uniform2f(u('u_res'),view.width,view.height);gl.uniform2f(u('u_tilt'),...tilt);gl.uniform1f(u('u_hasArt'),artReady?1:0);gl.uniform1f(u('u_corner'),n('foilCorner'));gl.uniform3fv(u('u_bg'),color(el('foilBg').value));
      for(let i=0;i<2;i++){const p=foilLayers.parameters(i);gl.uniform1f(u('u_enabled'+i),foilLayers.enabled(i)&&controlReady[i]&&paletteReady[i]?1:0);gl.uniform2f(u('u_tol'+i),p.tolG,p.tolB);gl.uniform1f(u('u_match'+i),p.match);gl.uniform1f(u('u_intensity'+i),p.intensity);gl.uniform1f(u('u_offset'+i),p.offset);gl.uniform2f(u('u_spatial'+i),...p.spatial);gl.uniform2f(u('u_angle'+i),...p.angle);gl.uniform4f(u('u_tint'+i),...p.tint,p.alpha)}gl.drawArrays(gl.TRIANGLES,0,6);
    }requestAnimationFrame(frame)}requestAnimationFrame(frame);
})();
