"""Apply the editor's Chinese labels and open numeric input policy."""
import re


def transform(s):
    labels = {
        'Foil Intensity': '闪膜强度', 'Tint Alpha': '闪膜不透明度',
        'Palette Offset': '调色板偏移', 'Spatial X': '横向空间颜色扩散',
        'Spatial Y': '纵向空间颜色扩散', 'Angle X': '横向倾斜颜色偏移',
        'Angle Y': '纵向倾斜颜色偏移', 'Tint<input': '闪膜染色<input',
        'All（同时匹配）': '同时匹配', 'Any（任意匹配）': '任意匹配',
        'X倾斜幅度': '横向倾斜幅度', 'Y倾斜幅度': '纵向倾斜幅度',
        'X方向平铺次数': '横向平铺次数', 'Y方向平铺次数': '纵向平铺次数',
        'G容差（0/1忽略）': 'G 通道角度容差（≤0 或 ≥1 时忽略）',
        'B容差（0/1忽略）': 'B 通道角度容差（≤0 或 ≥1 时忽略）',
        'X位置抖动': '横向位置抖动', 'Y位置抖动': '纵向位置抖动',
        '平滑噪声尺度(px)': '平滑噪声尺度（像素）',
        '数值扰动(±0～255)': '灰度扰动幅度',
        '规律序列 (0～255，逗号分隔)': '规律灰度序列（逗号分隔）',
        'R灰度（0～255）': 'R 通道灰度',
        '(px)': '（像素）', '±px': '±像素',
        '<label>X <input': '<label>横向倍率 <input',
        '<label>Y <input': '<label>纵向倍率 <input',
        "<label>${key}</label>": "<label>${({min:'最小灰度值',max:'最大灰度值',constant:'固定灰度值',angle:'渐变方向',period:'渐变周期数',tileX:'横向平铺次数',tileY:'纵向平铺次数',scale:'噪声尺度',jitter:'灰度扰动幅度',seed:'随机种子'})[key]}</label>",
    }
    for a, b in labels.items():
        s = s.replace(a, b)
    # Remove HTML bounds from both static markup and generated markup strings.
    s = re.sub(r'(?<![\w-])(?:min|max)="-?[\d.]+"', '', s)
    s = s.replace('el.min=options[0];el.max=options[1];', '')
    s = s.replace("el.type='number';el.step=options[2]", "el.type='number';el.dataset.parameterKey=key;el.step=options[2]")
    s = s.replace('el.min=hardMin;el.max=hardMax;', '')
    s = s.replace('lo=clamp(lo,r.hardMin,r.hardMax);hi=clamp(hi,r.hardMin,r.hardMax);', '')
    s = s.replace('||lo<r.hardMin||hi>r.hardMax', '')
    # These values now describe existing random presets only, never input limits.
    s = s.replace("function inputBounds(id){const el=$(id);if(id==='pulseRates'||id==='vPulseRates')return [0,100];return [Number(el.min||-1000000),Number(el.max||1000000)]}",
                  "function inputBounds(id){if(id==='width'||id==='height')return [64,8192];if(id==='pulseRates'||id==='vPulseRates')return [0,100];const base=id.replace(/^v([A-Z])/,(_,c)=>c.toLowerCase());return baseRanges[base]||[-360,360]}")
    # buildRanges executes after baseRanges is initialized.
    start = s.index('if(p.verticalEnabled&&(!p.vPulseRates.length')
    end = s.index('return p}', start)
    s = s[:start] + """if(p.verticalEnabled&&(!p.vPulseRates.length||p.vPulseRates.some(v=>!Number.isFinite(v))))throw Error('竖向突变序列必须为有限数字');
if(!p.pulseRates.length||p.pulseRates.some(v=>!Number.isFinite(v)))throw Error('突变序列必须为有限数字');
for(const k of ['width','height','diameter','spacingX','spacingY'])if(!(p[k]>0))throw Error('画布尺寸、直径和间距必须大于零');
for(const k of ['width','height','slowDownRows','fastDownRows','lowMin','lowMax','pulseCount','tailLowRows','fastUpRows','slowUpRows','topHoldRows','vSlowDownRows','vFastDownRows','vLowMin','vLowMax','vPulseCount','vTailLowRows','vFastUpRows','vSlowUpRows','vTopHoldRows'])if(!Number.isInteger(p[k])||p[k]<0)throw Error('像素尺寸、行列数与次数必须是非负整数');
if(p.lowMin>p.lowMax||p.verticalEnabled&&p.vLowMin>p.vLowMax)throw Error('低密度最少行列数不能大于最多行列数');
""" + s[end:]
    # Remove parameter coercion; retain pixel-format saturation and Shader math.
    for a,b in {
        'clamp(Number(sc.cutRatio??0.92),0.05,2.5)': 'Number(sc.cutRatio)',
        'clamp(Number(sc.cutX??-0.20),-1.5,1.5)': 'Number(sc.cutX)',
        'clamp(Number(sc.cutY??-0.12),-1.5,1.5)': 'Number(sc.cutY)',
        'clamp(sc.arm,0.05,0.85)': 'sc.arm',
        'Math.max(1,Math.round(p.tileX||1))': 'p.tileX',
        'Math.max(1,Math.round(p.tileY||1))': 'p.tileY',
        'Math.max(1,p.period)': 'p.period',
        'Math.max(1,p.scale)': 'p.scale',
        "Number(rf(a,b).toFixed(step===0.1?2:step===0.05?3:2))": 'rf(a,b)',
        "p[key]=key==='scale'||key==='period'||key==='tileX'||key==='tileY'||key==='seed'||key==='constant'||key==='min'||key==='max'||key==='jitter'?Math.round(v):Number(v.toFixed(2))": "p[key]=key==='seed'?Math.round(v):v",
        "Math.max(1,Number($g('spacingX').value))": "Number($g('spacingX').value)",
        "Math.max(1,Number($g('spacingY').value))": "Number($g('spacingY').value)",
        "Math.max(1,Math.min(100,Math.round(Number($g(prefix+'imageTileX').value)||1)))": "Number($g(prefix+'imageTileX').value)",
        "Math.max(1,Math.min(100,Math.round(Number($g(prefix+'imageTileY').value)||1)))": "Number($g(prefix+'imageTileY').value)",
        'Math.max(.1,p.exponent)': 'p.exponent',
        'Math.max(2,Math.min(256,Math.round(p.layers)))': 'p.layers',
        'curve(k/(levels-1))': 'curve(levels===1?0:k/(levels-1))',
        "Math.max(.2,n('foilPeriod'))": "n('foilPeriod')",
        "const n=id=>Number($(id).value)||0;": "const n=id=>Number($(id).value);",
        'Math.max(0,Math.min(1,.5+Math.cos(ang)*n(\'foilAmpX\')))': ".5+Math.cos(ang)*n('foilAmpX')",
        'Math.max(0,Math.min(1,.5+Math.sin(ang)*n(\'foilAmpY\')))': ".5+Math.sin(ang)*n('foilAmpY')",
        'lo>hi){alert': "lo>hi||!window.foilParameters.accepts($g(prefix+key),lo)||!window.foilParameters.accepts($g(prefix+key),hi)){alert",
        'lo>hi)throw Error(\'随机范围无效': "lo>hi||!window.foilParameters.accepts($(id),lo)||!window.foilParameters.accepts($(id),hi))throw Error('随机范围无效",
        "function frame(now){": "function frame(now){if(!window.foilParameters.valid()){last=now;requestAnimationFrame(frame);return;}",
        "function num(id){const v=Number($(id).value);if(!Number.isFinite(v))": "function num(id){const v=Number($(id).value);if(!window.foilParameters.accepts($(id),v))",
        'const w=Number($g(\'width\').value),h=Number($g(\'height\').value);': "const w=Number($g('width').value),h=Number($g('height').value);",
        'w<64||h<64||w*h>35000000': 'w<=0||h<=0||!Number.isInteger(w)||!Number.isInteger(h)',
    }.items():
        s = s.replace(a,b)
    # Validation is available before any original handlers or generation run.
    s = s.replace('<script src="mask-editor.js"></script>', '<script src="parameter-policy.js"></script><script src="mask-editor.js"></script>')
    s = s.replace('<script>foilMask.mount()</script>', '<script>foilMask.mount();foilParameters.mount()</script>')
    return s
