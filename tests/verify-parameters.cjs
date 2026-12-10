const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=require('node:path');
global.window={};vm.runInThisContext(fs.readFileSync(path.join(__dirname,'..','parameter-policy.js'),'utf8'));
const accepts=(id,v,dataset={})=>window.foilParameters.accepts({id,value:String(v),dataset},v);
for(const id of ['width','height','diameter','spacingX','spacingY','foilPeriod','gb_g_period','gb_b_scale','gb_r_imageTileX']){
  assert.equal(accepts(id,0),false,id+' rejects zero');assert.equal(accepts(id,-1),false,id+' rejects negative');
  assert.equal(accepts(id,100000),true,id+' has no upper bound');
}
for(const id of ['foilIntensity','foilOffset','foilSpatialX','foilAngleY','rotation','gb_g_angle']){
  for(const v of [-9000,0,9000])assert.equal(accepts(id,v),true,id+' supports signed values');
}
assert.equal(accepts('foilPeriod',0.001),true);
assert.equal(accepts('gb_g_scale',0.001),true);
assert.equal(accepts('width',0.5),false);
assert.equal(accepts('vSlowDownRows',0),true);
assert.equal(accepts('vSlowDownRows',-1),false);
assert.equal(accepts('vSlowDownRows',1.5),false);
assert.equal(accepts('',0,{parameterKey:'layers'}),false);
assert.equal(accepts('',1,{parameterKey:'layers'}),true);
assert.equal(accepts('',1.5,{parameterKey:'layers'}),false);
assert.equal(accepts('',0,{prop:'sx'}),false);
assert.equal(accepts('rr_min_spacingX',0),false);
assert.equal(accepts('gb_g_lo_period',0),false);
assert.equal(accepts('foilPeriod',Infinity),false);
assert.equal(accepts('foilPeriod',NaN),false);
for(const file of ['index.html','foil-editor.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);
 assert(!/\b(?:min|max)="-?[\d.]+"/.test(html),'no numeric input bounds');
 for(const label of ['Foil Intensity','Tint Alpha','Palette Offset','Spatial X','Angle X','<label>${key}</label>'])assert(!html.includes(label),label+' translated');
 assert(html.includes('el.dataset.parameterKey=key'),'dynamic parameter semantics');
 assert(!html.includes('w*h>35000000'),'canvas cap removed');
 assert(!html.includes('Math.max(.2,n(\'foilPeriod\'))'),'period clamp removed');
 console.log(file+': syntax, Chinese labels and numeric policy passed');
}
console.log('Numeric behavior checks passed');
