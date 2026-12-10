// Minimal deterministic DOM/canvas fixture for editor state tests, not a browser renderer.
module.exports=function fixture(){
 const ids=new Map(),images=new Map(),downloads=[],blobs=[],listeners=new Map();let imageId=0;
 class Element{
  constructor(tag){this.tagName=tag.toLowerCase();this.children=[];this.attrs={};this.style={};this.dataset={};this._text='';this._width=300;this._height=150;this.connected=false;this.checked=false;this.hidden=false}
  connect(on){this.connected=on;if(this.id){if(on)ids.set(this.id,this);else if(ids.get(this.id)===this)ids.delete(this.id)}for(const c of this.children)c.connect(on)}
  set id(v){if(this.connected&&ids.get(this.id)===this)ids.delete(this.id);this.attrs.id=v;if(this.connected)ids.set(v,this)}get id(){return this.attrs.id}
  set width(v){this._width=Number(v);this.pixels=null}get width(){return this._width}set height(v){this._height=Number(v);this.pixels=null}get height(){return this._height}
  get type(){return this.attrs.type||'text'}set type(v){this.attrs.type=v}
  get className(){return this.attrs.class||''}set className(v){this.attrs.class=v}
  get value(){if(this._value!==undefined)return this._value;if(this.tagName==='select')return this.children.find(c=>c.tagName==='option')?.value||'';return this.attrs.value||''}set value(v){this._value=String(v)}
  set textContent(v){this._text=String(v);this.replaceChildren()}get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
  setAttribute(k,v){if(k==='id')this.id=v;else if(k==='class')this.className=v;else this.attrs[k]=String(v)}
  append(...items){for(const c of items){if(c.parentElement)c.parentElement.children.splice(c.parentElement.children.indexOf(c),1);c.parentElement=this;this.children.push(c);c.connect(this.connected)}}
  before(c){const p=this.parentElement;if(!p)return;const i=p.children.indexOf(this);c.parentElement=p;p.children.splice(i,0,c);c.connect(p.connected)}
  after(c){const p=this.parentElement;if(!p)return;const i=p.children.indexOf(this);c.parentElement=p;p.children.splice(i+1,0,c);c.connect(p.connected)}
  replaceChildren(){for(const c of this.children)c.connect(false);this.children=[]}
  matches(s){return s[0]==='#'?this.id===s.slice(1):s[0]==='.'?this.className.split(/\s+/).includes(s.slice(1)):this.tagName===s}
  querySelectorAll(s){const parts=s.split(',').map(x=>x.trim()),out=[];function visit(e){for(const c of e.children){if(parts.some(p=>c.matches(p)))out.push(c);visit(c)}}visit(this);return out}
  querySelector(s){return this.querySelectorAll(s)[0]||null}
  closest(s){for(let e=this;e;e=e.parentElement)if(e.matches(s))return e;return null}
  cloneNode(deep){const c=new Element(this.tagName);c.attrs={...this.attrs};c.style={...this.style};c.dataset={...this.dataset};c._text=this._text;c._value=this._value;c.checked=this.checked;if(deep)for(const child of this.children)c.append(child.cloneNode(true));return c}
  set innerHTML(html){this.replaceChildren();const stack=[this];for(const token of html.match(/<[^>]*>|[^<]+/g)||[]){if(!token.startsWith('<')){stack.at(-1)._text+=token;continue}if(token.startsWith('</')){const tag=token.slice(2,-1).trim();for(let i=stack.length-1;i>0;i--)if(stack[i].tagName===tag){stack.length=i;break}continue}const match=token.match(/^<([\w-]+)([\s\S]*?)\/?\s*>$/);if(!match)continue;const c=new Element(match[1]);for(const a of match[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)){const k=a[1],v=a[2]||'';if(k==='checked')c.checked=true;else if(k==='hidden')c.hidden=true;else if(k==='width'||k==='height')c[k]=v;else if(k.startsWith('data-'))c.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=v;else c.setAttribute(k,v)}stack.at(-1).append(c);if(!['input','img','br','hr','meta','link'].includes(c.tagName))stack.push(c)}}
  addEventListener(type,fn,options){(this.events||(this.events={}))[type]=fn;(this.eventOptions||(this.eventOptions={}))[type]=options}click(){this.onclick?.()}scrollIntoView(){}setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:this.width,height:this.height}}
  getContext(){const c=this;return {beginPath(){},moveTo(){},lineTo(){},bezierCurveTo(){},closePath(){},arc(){},fill(){},stroke(){},clearRect(){c.pixels=new Uint8ClampedArray(c.width*c.height*4)},fillRect(x,y,w,h){if(!c.pixels)c.pixels=new Uint8ClampedArray(c.width*c.height*4);const v=this.fillStyle==='white'?255:0;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++){const i=(yy*c.width+xx)*4;c.pixels[i]=c.pixels[i+1]=c.pixels[i+2]=v;c.pixels[i+3]=255}},putImageData(d){c.pixels=new Uint8ClampedArray(d.data)},getImageData(){if(!c.pixels)c.pixels=new Uint8ClampedArray(c.width*c.height*4);return {data:new Uint8ClampedArray(c.pixels)}},drawImage(image,x=0,y=0,w=image.width,h=image.height){const source=image.pixels||new Uint8ClampedArray(image.width*image.height*4);if(!c.pixels)c.pixels=new Uint8ClampedArray(c.width*c.height*4);for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const sy=Math.floor(yy/h*image.height),sx=Math.floor(xx/w*image.width),a=(sy*image.width+sx)*4,b=((y+yy)*c.width+x+xx)*4;for(let k=0;k<4;k++)c.pixels[b+k]=source[a+k]}},createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}}}}
  toDataURL(){const key='data:image/png;base64,'+Buffer.from(String(++imageId)).toString('base64');images.set(key,{width:this.width,height:this.height,pixels:new Uint8ClampedArray(this.pixels||this.width*this.height*4)});return key}
  toBlob(callback){callback({pixels:new Uint8ClampedArray(this.pixels||this.width*this.height*4)})}
 }
 const body=new Element('body'),head=new Element('head');body.connect(true);head.connect(true);const document={body,head,createElement:tag=>new Element(tag),getElementById:id=>ids.get(id),querySelector:s=>body.querySelector(s),querySelectorAll:s=>body.querySelectorAll(s)};
 class FakeImage{set src(url){Promise.resolve().then(()=>{const data=images.get(url);if(!data){this.onerror?.();return}this.width=this.naturalWidth=data.width;this.height=this.naturalHeight=data.height;this.pixels=data.pixels;this.onload?.()})}}
 const window={getComputedStyle:()=>({borderLeftWidth:'0px',borderRightWidth:'0px',borderTopWidth:'0px',borderBottomWidth:'0px'}),addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn)},dispatchEvent(event){for(const fn of listeners.get(event.type)||[])fn(event)}};
 const context={window,document,Image:FakeImage,ImageData:class{constructor(data,width,height){Object.assign(this,{data,width,height})}},Event:class{constructor(type){this.type=type}},Blob:class{constructor(parts){this.parts=parts;blobs.push(this)}},URL:{createObjectURL:blob=>{downloads.push(blob);return 'blob:fixture'},revokeObjectURL(){}},setTimeout:fn=>fn(),requestAnimationFrame:fn=>fn(),Uint8ClampedArray,Uint8Array,Float32Array,structuredClone};
 function canvas(w,h,data){const c=new Element('canvas');c.width=w;c.height=h;c.pixels=new Uint8ClampedArray(data||w*h*4);return c}
 return {context,document,window,Element,canvas,blobs,downloads,images};
};
