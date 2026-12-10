// No arbitrary numeric bounds. Positive quantities and discrete counts retain their semantics.
window.foilParameters=(()=>{
  const positive=new Set(['width','height','diameter','spacingX','spacingY','foilPeriod','engraveDensity','engraveScale','engraveBrushRadius','genProfileWidth','genRGamma','genRSlope']);
  const positiveKeys=new Set(['sx','sy','thickness','cutRatio','arm','period','tileX','tileY','scale','imageTileX','imageTileY','inheritLayers','inheritExponent','layers','exponent']);
  const counts=/^(?:v)?(?:slowDownRows|fastDownRows|lowMin|lowMax|pulseCount|tailLowRows|fastUpRows|slowUpRows|topHoldRows)$/i;
  function key(el){return el.dataset.prop||el.dataset.parameterKey||el.id.replace(/^gb_[rgb]_/, '').replace(/^(?:lo_|hi_)/,'').replace(/^rr_(?:min|max)_/,'')}
  function accepts(el,v){if(!el||el.value.trim()===''||!Number.isFinite(v))return false;const k=key(el);if((positive.has(k)||positiveKeys.has(k))&&v<=0)return false;if((counts.test(k)||['genProfileHalo','genProfileSmoothing','foilTintAlpha','foil2TintAlpha'].includes(k))&&v<0)return false;return !(['width','height','layers','inheritLayers','imageTileX','imageTileY'].includes(k)||counts.test(k))||Number.isInteger(v)}
  function label(el){const explicit=el.labels?.[0]?.textContent;return explicit?.trim()||el.closest('.field,.range-row')?.querySelector('label')?.textContent?.trim()||'数值参数'}
  function check(el){const okay=accepts(el,Number(el.value));el.setCustomValidity(okay?'':label(el)+'：请输入有限数字；尺寸、比例、周期和尺度须大于零，像素尺寸、层数与行列次数须为整数。');el.setAttribute('aria-invalid',String(!okay));return okay}
  function valid(){return [...document.querySelectorAll('input[type=number]')].every(el=>check(el))}
  function mount(){const status=document.createElement('p');status.id='parameterStatus';status.className='info error';status.setAttribute('role','status');document.querySelector('.stage').prepend(status);
    function configure(){document.querySelectorAll('input[type=number]').forEach(el=>{el.removeAttribute('min');el.removeAttribute('max');el.step='any';check(el)})}
    configure();new MutationObserver(configure).observe(document.body,{childList:true,subtree:true});
    for(const event of ['input','change'])document.addEventListener(event,e=>{if(!e.target.matches('input[type=number]'))return;if(!check(e.target)){status.textContent=e.target.validationMessage;e.stopImmediatePropagation()}else status.textContent=''},true);
    document.addEventListener('click',e=>{if(!e.target.closest('button'))return;const id=e.target.closest('button').id;if(['generate','download','exportR','exportG','exportB','exportRGB','foilSave','shapeApply'].includes(id)&&!valid()){status.textContent='请先修正标红的无效数值。';e.preventDefault();e.stopImmediatePropagation()}},true);
  }
  return {accepts,valid,mount};
})();
