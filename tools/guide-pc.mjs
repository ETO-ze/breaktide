import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises'
import sharp from 'sharp'
import { gameData } from './data.mjs'
const { sections, controls, ids, displayCode, roles, operators, belts, tools } = await gameData()
const root = 'docs/pc/'
await mkdir(root + 'media', { recursive: true })
const version = JSON.parse(await readFile('package.json', 'utf8')).pcVersion
async function record(name, src) {
  const path = root + name + '.json'
  try {
    await copyFile('output/' + src + '.json', path)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  return JSON.parse(await readFile(path, 'utf8'))
}
const pc = await record('pc', 'pc/summary'),
  web = await record('browser', 'browser/summary'),
  perf = await record('performance', 'performance/desktop')
if (
  !pc.complete ||
  !web.complete ||
  pc.errors.length ||
  web.errors.length ||
  web.external.length ||
  pc.external.length ||
  perf.errors.length
)
  throw Error('Finish the offline QA suite before regenerating the manual.')
const img = {}
for (const [file, caption] of Object.entries({
  'pc/overview': '雾港船坞 · 首个黄色货箱',
  'pc/bindings': '键鼠设置 · 可选择通用和个人方案',
  'pc/crew-map': '战术地图 · 三人小队撤离路线',
  'pc/conquest': '临海枢纽 · 向分队下达前往标记的指令',
  'pc/station': '南侧补给站 · 靠近后按 F',
  'pc/result': '断网三人小队撤离实测',
  'characters/gallery': '八名干员的全身模型',
  'pc/rush-map': '分区攻防 · 当前进攻目标',
})) {
  const id = file.split('/').pop(),
    path = root + 'media/' + id + '.webp'
  try {
    const bytes = await readFile('output/' + file + '.png')
    await sharp(bytes).resize(1350, null, { withoutEnlargement: true }).webp({ quality: 87 }).toFile(path)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  img[id] = `<img alt="${caption}" src="data:image/webp;base64,${(await readFile(path)).toString('base64')}">`
}
const list = ids.map((id) => {
  const [section, name, code] = controls[id]
  return { section, name, code, key: displayCode(code) }
})
const samples = perf.rows
  .map(({ readings, scale, launchMs }) => {
    const fps = readings.map((s) => parseInt(s.reading)),
      avg = Math.round(fps.reduce((a, b) => a + b) / fps.length)
    return `<tr><td>${scale}v${scale}</td><td>${launchMs} ms</td><td>${Math.min(...fps)} – ${Math.max(...fps)}</td><td>${avg}</td></tr>`
  })
  .join('')
const body = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>逆潮行动 · PC 操作与实测</title>
<style>
:root{--lime:#cbfc56;--edge:#30434f;--muted:#aec3cf;color-scheme:dark}
*{box-sizing:border-box}html{background:#09141c;color:#f3f7fa;font:16px/1.65 "Microsoft YaHei UI",sans-serif;scroll-behavior:smooth}body{max-width:1260px;margin:auto;padding:28px 4vw 60px}
nav,header,footer,.filter{display:flex;flex-wrap:wrap;align-items:center;gap:16px}header,footer{justify-content:space-between}header{border-bottom:1px solid var(--edge);padding-bottom:16px}header strong,small{color:var(--lime);font:bold 13px/1.4 Consolas,monospace;letter-spacing:2px}header strong{font-size:18px}h1,h2,h3{margin:.34em 0;line-height:1.25}h1{font-size:clamp(35px,4vw,64px)}h2{font-size:clamp(26px,3vw,38px)}p{color:#c3d5df;margin:.75em 0}a{color:#e0ecf4;text-underline-offset:5px}nav a{text-decoration:none}a:hover,b{color:var(--lime)}img{width:100%;display:block;height:auto;border:1px solid var(--edge)}
section{border-bottom:1px solid var(--edge);padding:38px 0}.duo,.cards,.keylist{display:grid;gap:21px;grid-template-columns:repeat(2,minmax(0,1fr))}.duo{align-items:center;gap:28px}.cards{margin:24px 0}.cards article,.sub{padding:16px 19px;background:#12232f;border-left:2px solid #526b77}.cards p{font-size:14px}article h3{font-size:18px}article strong{color:var(--lime)}.intro{grid-template-columns: .85fr 1.15fr}
.filter{margin:18px 0 14px;gap:6px}input,button,kbd{font:inherit;background:#112631;color:#e8f0f6;padding:7px 14px;border:1px solid #415967}button{cursor:pointer}button:hover,button.on{color:#12221f;background:var(--lime);border-color:var(--lime)}input{min-width:145px;flex:1;width:100%}kbd{font:700 15px Consolas,monospace;padding:4px 9px;white-space:nowrap;border-radius:4px;box-shadow:0 2px 0 #081117}
.keylist{row-gap:1px}.keylist div{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:10px 13px;background:#132531;border-bottom:1px solid #233945}.keylist .hot{box-shadow:inset 3px 0 var(--lime);background:#294133}.keylist div[hidden]{display:none}
#hint,footer{font-size:14px;color:var(--muted)}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:9px 10px;border-bottom:1px solid var(--edge)}details{margin:20px 0;padding:12px 18px;background:#12232f}summary{cursor:pointer}ol{columns:2;line-height:1.9;color:#c4d7e0}footer{margin-top:24px}
@media(max-width:800px){.duo,.cards,.keylist{grid-template-columns:1fr}ol{columns:1}section{padding:28px 0}input{flex-basis:100%}nav{gap:12px}body{font-size:15px}td,th{padding:7px 3px}}
</style><body>
<header><strong>// BREAKTIDE　PC ${version}</strong><nav><a href="#keys">查按键</a><a href="#edit">改键</a><a href="#maps">行动地图</a><a href="#ops">干员</a><a href="#qa">实测</a></nav></header>
<main>
<section class="duo intro"><div><small>OFFLINE　/　FIELD MANUAL</small><h1>逆潮行动</h1>
<p>双击 <b>Breaktide-Web.html</b> 或 <b>Breaktide-PC-${version}.html</b>，从「搜集撤离」进入雾港船坞。按住 W 靠近画面左侧的黄箱，出现提示时按 F 回收。</p>
<p>按 M 选择「撤离点」，再按 M 回到行动。跟随黄色指引到绿色信标，在圈里停留 4 秒。地图和背包展开时，离线对局暂停。</p></div>${img.overview}</section>
<section id="keys"><small>01　/　CONTROLS</small><h2>${ids.length} 项默认键鼠操作</h2><p>在下方搜索动作名或按键。默认布局参考公开的步兵键位资料，名称和效果按本作设计。Esc 固定用于取消、返回和退出鼠标锁定。</p>
<div class="filter">${['全部', ...sections].map((s, i) => `<button data-page="${i - 1}" class="${i ? '' : 'on'}">${s}</button>`).join('')}<input aria-label="查找键位" placeholder="输入 F、侧身、支援…" type="search"></div>
<p id="hint" aria-live="polite"></p><div class="keylist">${list.map(({ name, key, section }) => `<div data-section="${section}"><span>${name}</span><kbd>${key}</kbd></div>`).join('')}</div>
<p>奔跑时按 J 飞扑。右键聚焦时按住 Shift 屏息。短按 R 充能，长按 0.38 秒选择电芯。短按 Y 同时开关测距和照明，长按可分别切换。夜视为本地画面滤镜。按 5 后使用 1、2、3 选择物资或支援。</p>
<p>倒地时左键请求支援，空格申请放弃救援。靠近队友按 H 背扶，再按 H 放下。T 打开 AI 小队指令，Enter 可输入「集合」「前往标记」「跟随」等本地指令。没有联网语音和远程玩家。</p></section>
<section id="edit" class="duo">${img.bindings}<div><small>02　/　PROFILES</small><h2>自定义与恢复默认</h2>
<p>大厅选择「游戏设置 → 键鼠设置」，局内先按 P。点选当前绑定，再按下新键。遇到冲突时先查看交换结果，按 Esc 取消。保存只影响当前浏览器及游戏地址。</p>
<p>选中指定干员，第一次改键会复制当时的通用方案。想让该干员重新使用通用方案，选择「跟随通用」。选「全部干员 · 通用 → 恢复默认」并确认，将清除全部自定义绑定，保留进度。</p>
<p>浏览器可能截获 Ctrl + W、Alt + D 等快捷键。此时可用 C 切换蹲姿、点击物品旁的「放回」，也可自行改键。持续操作不支持滚轮和 Alt 组合。</p></div></section>
<section id="maps"><small>03　/　FIELD MAPS</small><h2>导航和分队指挥</h2><p>按中键标记视野目标，或按 M 后单击地图设点。滚轮缩放，按住左键平移，右键清除。金色箭头指向绕障路线的下一段。地图可以直接选补给、中继及模式目标。每站每局可使用一次。</p>
<div class="cards"><article>${img['crew-map']}<h3>雾港船坞　/　搜集撤离</h3><p>在地图配置里开启三人小队。回收货物后可让两名 AI 随行或引导撤离。高压行动的撤离点会变化。</p></article>
<article>${img.station}<h3>补给站与中继站</h3><p>在绿色补给站按 F 补充恢复包和能量。蓝色中继站提供 12 秒扫描，刷新干员技能冷却。靠近多个物体时，以交互提示为准。</p></article>
<article>${img.conquest}<h3>临海枢纽　/　据点争夺</h3><p>同时争夺 A、B、C 三处据点。每座己方据点每秒计 1 分。选择地图目标，点击「分队前往标记」可调度 3 名 AI，持续 20 秒。</p></article>
<article>${img['rush-map']}<h3>临海枢纽　/　分区攻防</h3><p>进攻方按顺序突破三段，防守方阻止推进。两种阵地规则均支持 8v8、16v16、32v32。F6 预约下次部署的干员和战备。</p></article></div></section>
<section id="ops"><div class="duo"><div><small>04　/　ROSTER</small><h2>八名原创干员</h2><p>在干员页面进入 3D 检视，拖动可旋转，点击「行进」查看步态。装备页支持查看穿戴变化。局内按 I 检视当前装置。</p><p>角色使用分段关节，面屏、肩章和背负装备按角色区分。独立模型包内的 GLB 各含 Idle 和 Walk 动画。</p><p>战术道具有各自的冷却。按 X 使用干员技能，按 V 和 G 使用两件道具。工程干员可以按 6 恢复附近队员的护盾。</p></div>${img.gallery}</div>
<div class="cards">${roles
  .map((id) => {
    const o = operators[id],
      [a, b] = belts[id]
    return `<article><h3>${o.name}　<small>${o.job}</small></h3><strong>X　${o.skill}</strong><p>${o.effect}</p>V　${tools[a][0]}　　G　${tools[b][0]}</article>`
  })
  .join('')}</div></section>
<section id="qa"><small>05　/　VERIFICATION</small><h2>PC 断网实测</h2>
<div class="duo"><div><p>Playwright 驱动 Chrome ${pc.browser} 直接打开单文件网页。PC 专项通过 ${pc.checks.length} 项检查，包括个人键位重开保留、按键冲突、恢复默认、补给、分队指令和三人撤离。另检查 ${web.layouts} 组布局、${web.equipment} 项装备预览。两套浏览器测试没有记录到页面异常或外部网络请求。</p>
<p>分区攻防 · 自动画质 · ${perf.viewport.width} × ${perf.viewport.height}。各规模对局读取 12 次游戏帧率显示，单位为 FPS。无头浏览器短时样本包含倒地与部署阶段，不保证实际设备表现。</p>
<table><tr><th>规模</th><th>载入</th><th>范围</th><th>均值</th></tr>${samples}</table></div>${img.result}</div>
<details><summary>展开 PC 专项检查记录</summary><ol>${pc.checks.map((t) => '<li>' + t + '</li>').join('')}</ol></details>
<p>本版限本机离线。与公开参考键位有差异，未逐项对照当前国服客户端。战术设备和脉冲装置为本作机制。J、K、F6、P 等为本作补充。暂未实现载具驾驶、降落伞或多人语音。</p></section></main>
<footer><span>贴图许可　<a href="https://polyhaven.com/license">Poly Haven CC0</a>　·　键位参考　<a href="https://gl.ali213.net/html/2025-6/1664433.html">游侠网</a>　<a href="https://www.shacknews.com/article/140883/delta-force-hawk-ops-controls-keybindings?amphtml=1">Shacknews</a></span><a href="#keys">返回按键表 ↑</a></footer>
<script>
const all=Array.from(document.querySelectorAll('.keylist div')),input=document.querySelector('input'),hint=document.getElementById('hint')
let chosen=-1
function show(){
const q=input.value.trim().toUpperCase()
let n=0
for(const row of all){
const match=(!q||row.querySelector('span').textContent.toUpperCase().includes(q)||row.querySelector('kbd').textContent.toUpperCase().includes(q))
row.hidden=!match||chosen!==-1&&Number(row.dataset.section)!==chosen
if(!row.hidden)n++
}
hint.textContent=n?'显示 '+n+' / '+all.length+' 项':'没有找到匹配的操作，请清空搜索或切换分类。'
}
document.querySelectorAll('button').forEach(b=>b.onclick=()=>{document.querySelector('button.on').classList.remove('on');b.classList.add('on');chosen=Number(b.dataset.page);input.value='';show()})
input.oninput=()=>{if(chosen!==-1){chosen=-1;document.querySelector('button.on').classList.remove('on');document.querySelector('button').classList.add('on')}show()}
show()
</script></body></html>`
await writeFile(root + 'PC-Guide.html', body)
console.log(version, list.length, 'bindings', pc.checks.length, 'checks')
