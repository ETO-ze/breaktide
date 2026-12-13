# 逆潮行动 · 场景美术与开放素材

雾港船坞与临海枢纽采用本作自建的 Three.js 几何体，路牌、路面印字、站点投影和海面波纹由代码绘制。下表的五份纹理采用 Poly Haven 公共领域资源，均按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 提供，参见 [Poly Haven 许可说明](https://polyhaven.com/license)。仅使用资源作者发布的原始材质通道，没有采用网站缩略图或示例渲染。

| 来源 | 作者 | 本地资源 | 用途 |
| --- | --- | --- | --- |
| [Wood Planks](https://polyhaven.com/a/wood_planks) | Amal Kumar | site-planks.webp | 货箱与木托 |
| [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) | Dimitrios Savva | site-asphalt.webp | 码头南北通道与枢纽横向车道 |
| [Concrete](https://polyhaven.com/a/concrete) | Rob Tuytel | site-concrete.webp | 混凝土隔离墩与灯塔基座 |
| [Worn Corrugated Iron](https://polyhaven.com/a/worn_corrugated_iron) | Dimitrios Savva 摄影、Jenelle van Heerden 处理 | site-iron.webp | 仓库外墙与门面 |
| [Metal Plate](https://polyhaven.com/a/metal_plate) | Rob Tuytel | site-plate.webp | 路侧钢板和检修区域 |

## 离线重建

原始 JPEG 存放在 `art-source/site/`，文件名与 Poly Haven 资源编号相同，均为 1K 分辨率的 Diffuse 通道。导入时已核对发布方文件摘要。脚本另存每份原始文件的 SHA-256，重建前逐项检查。

在工程根目录完成依赖安装后执行 `node tools/site-art.mjs`，即可基于随包原图离线生成 `public/art/site-*.webp`。该步骤使用现有 Sharp 依赖。防滑钢板贴图另做提亮与降低饱和度，其余只缩放与编码。五张游戏纹理合计 160,970 字节。常规构建直接使用已生成的文件。单文件网页从内嵌数据读取，运行时不请求素材网站。署名摘要见 [map-credits.txt](map-credits.txt)。

## 场景与交互

- 雾港船坞使用冷色天光。橙色门架引导玩家分辨东西两侧，北岸灯塔是方位参照。高压行动出口仍由本局规则决定，请看 HUD 和地图标记。
- 临海枢纽使用暖色天光。中继天桥跨过 B 区并落在两侧既有屋顶上。A、C 在争夺与攻防中的位置不同，周边标牌只标地名，具体字母由游戏按规则显示。
- 地图每张各有两个补给点和两个中继点。青绿色十字与蓝色信号图标表示不同功能，站点可通行，消耗后悬浮标志熄灭，地面光环变暗。位置与可用状态使用 `src/game/field.ts` 的数据。
- WebGL 绘制将所有场景标牌合并成一张图集和一个网格。常规图集最大 2048 × 2048，紧凑版为 1024 × 1024。新地标不改变平面碰撞或 AI 寻路拓扑，屋顶与远海区域没有新增可到达场所。
- 兼容模式使用独立的简化渲染器，不呈现全部 WebGL 美术细节。
