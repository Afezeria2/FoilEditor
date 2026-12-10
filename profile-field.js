// Exact separable Euclidean distance transform and continuous ridge profiles.
window.foilProfile=(()=>{
  const clamp=v=>Math.max(0,Math.min(1,v));
  function lineDistance(f,out,n,sites,breaks,nearest){let k=-1;
    for(let q=0;q<n;q++){if(!Number.isFinite(f[q]))continue;let s=-Infinity;
      while(k>=0){const p=sites[k];s=((f[q]+q*q)-(f[p]+p*p))/(2*(q-p));if(s>breaks[k])break;k--}
      k++;sites[k]=q;breaks[k]=k===0?-Infinity:s;breaks[k+1]=Infinity;
    }
    if(k<0){out.fill(Infinity,0,n);if(nearest)nearest.fill(-1,0,n);return}let envelope=0;for(let q=0;q<n;q++){while(envelope<k&&breaks[envelope+1]<q)envelope++;const d=q-sites[envelope];out[q]=d*d+f[sites[envelope]];if(nearest)nearest[q]=sites[envelope]}
  }
  function distances(bits,w,h,feature,nearest){
    const temp=new Float64Array(w*h),result=new Float32Array(w*h),n=Math.max(w,h),f=new Float64Array(n),out=new Float64Array(n),sites=new Int32Array(n),breaks=new Float64Array(n+1);
    const rowSites=nearest?new Int32Array(w*h):null,index=nearest?new Int32Array(n):null;
    for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=bits[y*w+x]===feature?0:Infinity;lineDistance(f,out,w,sites,breaks,index);for(let x=0;x<w;x++){temp[y*w+x]=out[x];if(nearest)rowSites[y*w+x]=index[x]}}
    for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=temp[y*w+x];lineDistance(f,out,h,sites,breaks,index);for(let y=0;y<h;y++){const i=y*w+x;result[i]=Math.sqrt(out[y]);if(nearest){nearest.y[i]=index[y];nearest.x[i]=index[y]<0?-1:rowSites[index[y]*w+x]}}}return result;
  }
  function signedDistance(bits,w,h,nearest){
    // The canvas exterior is explicitly empty, including for a full-white engraving.
    const pw=w+2,ph=h+2,padded=new Uint8Array(pw*ph);for(let y=0;y<h;y++)padded.set(bits.subarray(y*w,(y+1)*w),(y+1)*pw+1);
    const paddedNearest=nearest?{x:new Int32Array(pw*ph),y:new Int32Array(pw*ph)}:null;
    const inside=distances(padded,pw,ph,0,paddedNearest),outside=distances(padded,pw,ph,1),out=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,j=(y+1)*pw+x+1;out[i]=bits[i]?inside[j]-.5:-(outside[j]-.5);if(nearest){nearest.x[i]=paddedNearest.x[j]-1;nearest.y[i]=paddedNearest.y[j]-1}}return out;
  }
  function blur(field,w,h,sigma){if(sigma===0)return new Float32Array(field);const radius=Math.ceil(3*sigma),weights=new Float64Array(radius*2+1);let total=0;
    for(let k=-radius;k<=radius;k++){const v=Math.exp(-k*k/(2*sigma*sigma));weights[k+radius]=v;total+=v}for(let i=0;i<weights.length;i++)weights[i]/=total;
    const temp=new Float32Array(field.length),out=new Float32Array(field.length);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sum=0;for(let k=-radius;k<=radius;k++)sum+=field[y*w+Math.max(0,Math.min(w-1,x+k))]*weights[k+radius];temp[y*w+x]=sum}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sum=0;for(let k=-radius;k<=radius;k++)sum+=temp[Math.max(0,Math.min(h-1,y+k))*w+x]*weights[k+radius];out[y*w+x]=sum}return out;
  }
  function gradient(field,w,h){const x=new Float32Array(field.length),y=new Float32Array(field.length);for(let row=0;row<h;row++)for(let col=0;col<w;col++){const i=row*w+col,l=Math.max(0,col-1),r=Math.min(w-1,col+1),t=Math.max(0,row-1),b=Math.min(h-1,row+1);x[i]=r===l?0:(field[row*w+r]-field[row*w+l])/(r-l);y[i]=b===t?0:(field[b*w+col]-field[t*w+col])/(b-t)}return {x,y}}
  function rayExit(bits,distance,w,h,x,y,dx,dy){let cx=Math.floor(x),cy=Math.floor(y),travel=0;
    while(cx>=0&&cy>=0&&cx<w&&cy<h&&bits[cy*w+cx]){
      // A conservative empty-boundary distance permits skipping wide solid regions.
      const safe=distance[cy*w+cx]-1;if(safe>1){x+=dx*safe;y+=dy*safe;travel+=safe;cx=Math.floor(x);cy=Math.floor(y);continue}
      const tx=dx>0?(cx+1-x)/dx:dx<0?(cx-x)/dx:Infinity,ty=dy>0?(cy+1-y)/dy:dy<0?(cy-y)/dy:Infinity,step=Math.min(tx,ty);
      x+=dx*step;y+=dy*step;travel+=step;if(Math.abs(tx-step)<1e-9)cx+=dx>0?1:-1;if(Math.abs(ty-step)<1e-9)cy+=dy>0?1:-1;
    }return travel;
  }
  function vGroove(bits,w,h,p){
    const nearest={x:new Int32Array(bits.length),y:new Int32Array(bits.length)},distance=signedDistance(bits,w,h,nearest),profile=new Float32Array(bits.length),height=new Float32Array(bits.length),gx=new Float32Array(bits.length),gy=new Float32Array(bits.length),halfWidth=new Float32Array(bits.length),face=new Int8Array(bits.length);
    const xx=new Float32Array(bits.length),yy=new Float32Array(bits.length),xy=new Float32Array(bits.length);
    // Smooth unoriented facet directions, so opposing faces cannot cancel into a flat normal.
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!bits[i])continue;const dx=x-nearest.x[i],dy=y-nearest.y[i],length=Math.hypot(dx,dy);xx[i]=dx*dx/(length*length);yy[i]=dy*dy/(length*length);xy[i]=dx*dy/(length*length)}
    const sx=blur(xx,w,h,p.smoothing),sy=blur(yy,w,h,p.smoothing),sxy=blur(xy,w,h,p.smoothing);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!bits[i])continue;
      const bx=x-nearest.x[i],by=y-nearest.y[i];let nx,ny;
      if(Math.hypot(sx[i]-sy[i],2*sxy[i])<1e-7){const length=Math.hypot(bx,by);nx=bx/length;ny=by/length}else{const angle=.5*Math.atan2(2*sxy[i],sx[i]-sy[i]);nx=Math.cos(angle);ny=Math.sin(angle);if(nx*bx+ny*by<0){nx=-nx;ny=-ny}}
      const left=rayExit(bits,distance,w,h,x+.5,y+.5,-nx,-ny),right=rayExit(bits,distance,w,h,x+.5,y+.5,nx,ny),span=left+right,t=left/span,side=t<=.5?-1:1;
      profile[i]=1-Math.abs(2*t-1);height[i]=-p.height*profile[i];halfWidth[i]=span*.5;gx[i]=side*nx;gy[i]=side*ny;
      const canonical=nx>1e-7||Math.abs(nx)<=1e-7&&ny>=0?1:-1;face[i]=side*canonical;
    }
    const weight=blur(bits,w,h,p.smoothing),smoothWidth=blur(halfWidth,w,h,p.smoothing);
    for(let i=0;i<bits.length;i++)if(bits[i]){halfWidth[i]=smoothWidth[i]/weight[i];const slope=p.height/halfWidth[i];gx[i]*=slope;gy[i]*=slope}
    return {distance,profile,height,gx,gy,halfWidth,face};
  }
  function validate(p){if(!p||!['v','round','triangle','saw'].includes(p.shape)||!['element','image'].includes(p.coordinates)||![p.width,p.halo,p.smoothing,p.height,p.sawAngle,p.rGamma,p.rSlope].every(Number.isFinite)||p.width<=0||p.halo<0||p.smoothing<0||p.rGamma<=0||p.rSlope<=0||p.shape==='v'&&p.height<=0)throw Error('剖面参数无效：V 槽深度、宽度、强度曲线与坡度尺度须大于零，平滑不能为负数')}
  function build(bits,w,h,p){validate(p);if(p.shape==='v')return vGroove(bits,w,h,p);const distance=signedDistance(bits,w,h),direction=gradient(distance,w,h),shape=new Float32Array(bits.length),angle=p.sawAngle*Math.PI/180;
    for(let i=0;i<shape.length;i++){const q=clamp((distance[i]+p.halo)/(p.width+p.halo));if(q===0){shape[i]=0;continue}if(p.shape==='round')shape[i]=Math.sqrt(q*(2-q));else if(p.shape==='triangle')shape[i]=q;else{const side=direction.x[i]*Math.cos(angle)+direction.y[i]*Math.sin(angle);shape[i]=side>=0?q*.5:1-q*.5}}
    const smooth=blur(shape,w,h,p.smoothing),height=new Float32Array(shape.length);for(let i=0;i<height.length;i++)height[i]=smooth[i]*p.height;
    const g=gradient(height,w,h);return {distance,profile:smooth,height,gx:g.x,gy:g.y};
  }
  return {distances,signedDistance,blur,gradient,validate,build,rayExit};
})();
