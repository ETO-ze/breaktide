# 逆潮行动　BREAKTIDE　0.4.0

[安装 Android APK](https://github.com/ETO-ze/breaktide/releases/download/v0.4.0/Breaktide-0.4.0.apk)　·　[下载离线网页版](https://github.com/ETO-ze/breaktide/releases/download/v0.4.0/Breaktide-Web.html)　·　[发行说明与校验值](https://github.com/ETO-ze/breaktide/releases/tag/v0.4.0)

中文第一人称 3D 游戏。横屏 Android、手机浏览器和桌面浏览器共用三种规则与本机 AI。操作一名干员执行小队撤离，或在临海枢纽选择 8v8、16v16、32v32 对战。无需账号和网络，未接入远程联机或语音。

![手机实测 · 临海枢纽](docs/mobile/play.webp)

## 手机上手

Android 8.0 及以上可安装测试签名的 APK。使用网页时，下载单文件 HTML 在支持 WebGL 的浏览器里打开。手机建议横屏。两个入口的本地存档各自独立，设置中可以导出或导入进度码。

从「游戏设置 → 触屏布局」进入编辑。点选或拖动任意一个操作位，滑动调节尺寸（60% 至 160%）和不透明度（15% 至 100%）。下拉框可以选中被遮住的按键，工具面板可拖动、收起。点保存后生效。全部恢复时选择「恢复默认 → 确认恢复 → 保存」。29 项操作在三种模式共用一份布局，按屏幕安全区域的比例记忆，和键鼠设置互不影响。

![Android 编辑器 · 移动右侧脉冲键并调整透明度和大小](docs/mobile/editor.webp)

| 区域 | 常用操作 |
| --- | --- |
| 左侧 | 摇杆移动，推到底奔跑。双箭头切换自动跑，聚焦时按住可屏息。左侧脉冲适合配合右手滑动 |
| 右侧 | 长按右脉冲并拖动可转向。侧身、聚焦和蹲下均可点按切换或按住使用。向前跳可翻越，奔跑时可飞扑 |
| 底部 | 点选装置，长按主备槽位检视。点环形箭头充能，长按选电芯。点医疗键开物资或支援，长按快速恢复 |
| 技能和道具 | 点按使用，长按显示详情。靠近队员可救援，双人图标用于背扶或放下 |
| 右上 | 定位键设标记，长按清除。电台打开 AI 指令，长按输入文字。三横线提供设备开关、倍率、工程维护、健康和整备，长按进入触屏编辑 |
| 左上 | 战术地图支持双指缩放、单指平移和点选路线，可指挥 AI 分队前往标记。齿轮暂停，弹窗可用 × 或 Android 返回键关闭 |

[手机操作速查](docs/mobile/Start.txt) · [Android 测试步骤](tests/android/README.md) · [移动端验证记录](docs/mobile/README.md) · [角色与 GLB 导出](docs/角色建模.md) · [开放材质](art-source/MAP-SOURCES.md)

## 如何游玩

第一次可选「搜集撤离 → 雾港船坞 → 常规行动 → 三人小队 → 新兵」。点左上角地图或按 M 选择「找货箱」，跟随蓝色队员，靠近黄箱点「回收」或按 F。取货后再打开地图选择「引导撤离」，自己进入绿色圈并停留 4 秒。想让对手更主动，可以选「高压行动」和「精英」，留意地图上的开箱橙圈。

| 行动 | 规则与选择 |
| --- | --- |
| 搜集撤离 · 雾港船坞 | 常规 300 秒，3 名竞争者、5 架巡逻机，北岸撤离。高压 180 秒，5 名竞争者、8 架巡逻机，东西岸随机出口，估值 ×1.5。独行或带两名 AI 队友。 |
| 据点争夺 · 临海枢纽 | 选择任一方夺取 A、B、C。每控制一处每秒得 1 分，先到 240 分或 240 秒到时领先获胜。M 打开地图后选点，调动同分队的三名 AI。 |
| 分区攻防 · 临海枢纽 | 选进攻或防守方。进攻方依次突破三段，初始 180 秒，前两段突破后各加 50 秒并补充增援。防守方耗尽时间或增援即获胜。 |

两种阵地模式共用地图、职业和战备，可选 8v8、16v16、32v32，最多 63 名 AI 同场。双方同在圈内时暂停推进。倒地后有 4 秒等待时间，队友可以抢救。按 F6 或从暂停菜单「重新整备」预约下一次部署使用的干员和已拥有的装备。被救起会继续使用原配置，回到大厅也不会被本局改动覆盖。

![三人小队的战术地图](docs/mobile/route.webp)

### 干员、物资和进度

- 侦察有潜锋和云雀，突击有飞梭和燎原，支援有引航和白帆，工程有磐石和铆钉。八名干员都可以直接选择，各有技能、特长与冷却。
- 18 件虚构战备覆盖主装置、备用装置、头盔、防护服、胸挂与背包。初始 6,000 信用点，可对比、3D 查看、永久解锁、保存三套方案。手册中的试配不会扣除游戏余额。
- 14 处原箱、7 种货物。竞争者会开箱、争抢物资包和撤离。紫色包里的货物与原箱对应。仅高压精英场会在首次开箱时向双方显示固定 8 秒的橙圈，附近竞争者会前往检查。
- 三人小队可互救，每人每局最多被救起一次，倒地等待 12 秒。让队友随行、找箱、引路都在地图操作，取货与完成撤离由玩家本人完成。
- 撤离成功才会入库，仓库出售后得到信用点。成功撤离时，带回至少 3 件货物奖励 800，清除至少 2 架巡逻机另奖 1,000。失去本局货物不会清除已解锁装备。阵地对战单独计胜负与贡献，不向仓库发货。
- 设置中的「离线存档」可导出和导入存档码，导入前会预览替换内容，可还原上一个存档。设备操作偏好独立保存。保存最近 30 条结算与累计统计。切换浏览器、文件路径、应用或清除应用数据前先备份存档码。无法从关闭的游戏恢复未结算的对局。

### PC 键鼠操作

大厅「游戏设置 → 键鼠设置」，局内按 P 后进入相同入口。57 项操作分五组。可重绑键盘、Alt 加字母、鼠标和滚轮。持续动作不能用滚轮及组合键。已占用时预览交换，Esc 取消。选单个干员可复制通用方案再独立修改，「跟随通用」移除该干员的个人方案。「全部干员 · 通用 → 恢复默认」清除所有个人键位，不影响进度和画质设置。键位使用本地存储 `breaktide.controls.pc.v1`，不包含在进度转移码内。

| 功能 | 默认键鼠 |
| --- | --- |
| 移动与视角 | WASD、鼠标或方向键、左 Shift 奔跑、= 自动跑、Caps 静步 |
| 姿态 | 空格跳跃或向前翻越、Q/E 侧身、C 切换蹲姿、左 Ctrl 按住蹲下、Z 卧倒、向前奔跑时按 J 飞扑 |
| 装置 | 左键发射、右键聚焦，聚焦时按 Shift 屏息。R 充能或长按选电芯，B 切换模式，N 倍率，I 旋转检视 |
| 切换 | 1 / 2 主备装置、3 能量环、4 撤离局袖珍装置或阵地兵种工具、滚轮切换 |
| 战术设备 | Y 总开关或长按选择测距与照明，U 照明，Alt+K 夜视显示 |
| 互动援助 | F 回收、站点交互、救援，H 背扶或放下，倒地时左键求援、空格放弃救援 |
| 干员 | X 技能、V / G 两个独立道具，搭配 Alt 检视说明。6 工程维护，K 快速恢复 |
| 模式 | 5 撤离医疗或阵地支援，Tab 背包或计分板，Alt+D 放回鼠标所指物资，F6 阵地重新整备 |
| 地图与指挥 | M 地图，中键标记。在地图上单击标记、右键清除、滚轮缩放、拖动平移。T 离线小队指令，Enter 文字，F2 表情 |
| 界面 | F1 干员与指南、F3 健康、F4 / F5 确认或取消、P 暂停、Esc 固定返回 |

未获得鼠标锁定时，拖动场景转向、单击发射。浏览器可能会保留 Ctrl+W 或 Alt+D，可选择 C 切换蹲姿或点击「放回」，也可自定义键位。帧率偏低时可切换「流畅」与较小规模。「兼容」使用简化投影与光影，下一局生效。[PC 键位手册](docs/pc/PC-Guide.html)可在下载后离线查看。

## 从源码重建

本次验证环境为 Windows、Node.js 22.15.0、npm 10.9.2。首次安装依赖需要缓存或网络。已发布的单文件和安装包运行时无需 npm、网络或服务进程。

```powershell
npm ci
npm run verify
npm start
```

`verify` 执行严格类型检查、规则测试和网页构建。产物为 `dist/` 和 `releases/Breaktide-Web.html`。`npm start` 仅供本机预览，默认监听 `127.0.0.1:4178`。可直接打开单文件跳过本地预览进程。单文件、本地地址与 APK 使用独立存储，跨入口进度通过存档码传递。

### Android 测试包

准备 JDK 21、Android SDK 的 `platforms/android-35` 和 `build-tools/35.0.0`，将 `JAVA_HOME` 和 `ANDROID_HOME` 指向本机安装根目录。完成网页构建后运行以下命令。

```powershell
npm run android
powershell -NoProfile -ExecutionPolicy Bypass -File tools/check-release.ps1
```

Android 原生外壳将应用内地址映射到 APK 的 assets，禁止网络加载，清单无 INTERNET 权限。脚本调用 AAPT2、javac、D8、zipalign 与 apksigner，生成最低 API 26、目标 API 35 的 APK。签名为本机测试用途，首次构建会生成 `.scratch/breaktide-test.p12`，源码包不含密钥。不同密钥签署的安装包不能直接覆盖安装。更换密钥前请先备份进度，正式发行需另行管理签名。

### 重现测试和演示

```powershell
npm run test:mobile
npm run test:pc
npm run test:browser
npm run test:fps
npm run guide:pc
npm run test:guide:pc
npm run package
node tools/export-operators.mjs

# 下面的统计和历史图册可单独生成

npm run test:balance -- 50
npm run test:crew -- 100
npm run test:patrol -- 50
npm run guide
npm run test:guide
npm run report
npm run test:report
```

- `test:pc` 从默认设置开始，通过真实键盘鼠标事件检查改键、各类面板、地图、支援、动作与完整撤离。`guide:pc` 读取构建时相同的动作定义与本次浏览器实测结果。截图、结果和手册储存在 `docs/pc`。仅从源码重建手册时，缺失的截图会使用内附的留档。
- `npm run test:mobile` 使用 Chrome 触摸仿真，覆盖布局编辑、重启、五种屏幕尺寸、系统中断和三种模式。结果在 `output/mobile`。
- 浏览器测试和手册检查默认用已安装的 Chrome。也可先运行 `npx playwright install chromium`，再设置 `$env:BREAKTIDE_BROWSER='bundled'`。浏览器用例在独立离线上下文打开本地 HTML。结果写入 `output/`，随源码附带的实测数据在 `docs/pc/` 及历史版 `docs/data/`。
- `npm run art` 从 `art-source/` 原图重制 WebP。日常构建直接使用随包的 `public/art/`。`npm run guide` 使用 `docs/screens/` 的实测图和同一套游戏配置生成单文件交互手册。
- `npm run report` 按 `docs/data/`、`docs/screens/` 和 `docs/qa/` 的交付记录生成单文件报告。报告可以离线筛选规则、阵营、难度和规模。新测试会写入 `output/`，不会自动替换原始样本。
- 录制可按顺序运行 `npm run capture` 和 `npm run movie`。需要本机 Chrome、ffmpeg 与 ffprobe，渲染速度会影响录制时序。`node tools/capture.mjs breakthrough` 等命令可单独重录章节。四段录像展示撤离、三人指挥、据点和攻防，声音来自游戏本身。
- 完成 Android 构建后执行 `npm run package` 生成试玩包、源码包和 SHA-256 校验清单，逐一解压比对。`npm run package:pc` 只打包网页、PC 资料和源码。

### 在测试模拟器上复查

详见 [Android 触控验收](tests/android/README.md)。测试会改变模拟器中的游戏设置和对局记录，请使用专用测试环境。

### 工程入口

| 路径 | 内容 |
| --- | --- |
| `src/main.ts` 与 `src/platform/` | 大厅、对局生命周期、触摸和键盘输入、合成音效 |
| `src/game/catalog.ts`、`profile.ts`、`transfer.ts` | 干员与装备数值、仓库、结算、存档迁移与校验 |
| `src/game/simulation.ts`、`frontline.ts`、`rescue.ts` | 搜集与对抗规则、两种阵地计分、救援和重新部署 |
| `src/game/bots.ts`、`navigation.ts`、`coordination.ts`、`harbor.ts` | 独立对手、同伴、分队决策、行走图与遮挡数据 |
| `src/render/` 与 `src/ui/` | 三维场景、角色和设备模型、简化渲染、地图与界面 |
| `art-source/` 和 `public/` | 原画、生成描述、导出清单、纹理和应用图标 |
| `android/`、`tools/`、`tests/` | Android 外壳、构建与录制工具、规则与浏览器回归 |

Three.js、Lucide、Noto Sans SC、Rajdhani 的许可随网页、安装包与 `dist/THIRD-PARTY.txt` 提供。原型着重验证离线玩法，画面采用原创角色立绘与轻量实时三维场景。录像和手册中的模拟器截图不能用于推断实体手机性能。

### 历史资料

[初版计划](docs/01-制作计划.md) · [离线扩展](docs/02-离线对战扩展计划.md) · [早期验证报告](docs/03-离线实测.md) · [PC 0.3 设计与验收](docs/04-PC-设计与验收.md)。早期手册与录像中保留当时版本的键位和画面。
