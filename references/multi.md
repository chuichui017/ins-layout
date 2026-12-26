# 多图任务

## 先确定实际要交付什么

把上传顺序保留为原始编号。读完整段要求和本轮补充，结合画面判断每张图参与哪些成品、提供什么内容、哪些区域不能用。无需用户填写表格或选择模式。不要按“图一”“主图”“四张”“贴纸”几个词决定结果。解释下列示例时只采用用户当次说过的条件。

| 用户可能会说 | 做法 |
| --- | --- |
| 第一张只参考配色，其余每张出一张 | 取色，不展示图一。其余各出一页，单独匹配构图 |
| 用第三张当底，把第二张的包和第一张的眼镜贴上去 | 仅一页。逐件描轮廓，主角只出现一次 |
| 上下两张各占一半，图四在上，图二只参考字 | 按指定顺序放图。没说下半张是哪张且有多个合理候选时只问这一点 |
| 这五张按时间排，两张做一组，最后一张单独出 | 三页。两页双图，最后一页单图 |
| 前两张分别做一版，后两张是参考，不用字 | 两张独立成品，不能把参考图或模板文字印进去 |
| 刚才那四张再给我拼个封面 | 保留已完成的四个文件，使用成图拼一张。用户说用原图时换用原片 |
| 都别拼，同一款，耳机换成蓝色 | 逐张同款，重测落点，跳过随机分配 |

有明确要求就执行。能合理推断时直接做。只有缺失信息会导致做错素材或交付数量时才追问。编号只借风格时，舍弃有冲突的模板限制。参考图只用于观察，不混入导出画面。可以只提取色值或字形描述，不必把参考原图传给外部服务。

## 看图后再分配

由能看图的 Agent 对每张照片判断主体、耳侧是否可见、视线、手势、留白、服饰和环境色、亮暗及遮挡。优先匹配适合的元素，再在可用方案中变化。耳侧空旷可用 headphones，手有落点可用 sticker，干净墙面可用 headline，动作有方向可用 doodle，生活细节可用 note、message、print 或 digital。复杂背景少字，强调色从本图选并检查文字对比。只有要求统一时才用同一配色体系。

```sh
node "$D/scripts/layout.cjs" mix --kind portrait,general,still,portrait --prefer headphones,doodle,note,auto "$A" "$B" "$C" "$D4" > "$P/plan.json"
```

偏好按顺序逐项填写，auto 用于不限定。脚本去重并保留输入顺序。用户点名的款式或禁用项直接写进逐页计划，不依赖随机结果。逐张核对款式与原片，修改 accent、文字、定位或前景后再 render。

## 四张拼封面

```sh
node "$D/scripts/layout.cjs" render --id grid --creative --ratio 3:4 --title "今日 Vlog" --out "$P/grid" "$A" "$B" "$C" "$D4"
node "$D/scripts/proof.cjs" "$P/grid"
```

从左上到右下等分，默认 3∶4，标题留空就不印字。使用已有成图时传四张实际导出的 PNG。网页中可直接点「拼成 Vlog 封面」。检查边缘裁切和标题可读性。要求留全图、特殊布局或单独调位置时使用 compose。

## 原片图层与单品贴纸

把计划保存为 JSON，路径相对计划文件。按照片实际边界描点，以下坐标仅演示格式，不可直接套用。每页的 source 从该页 photos 中的 1 开始。frame 只决定 original 的画幅比例与尺寸，图层从后往前画。reference 为 true 的文件不能放入画面。

```json
{"pages":[{"id":"compose","creative":true,"frame":3,
"photos":["bag.jpg",{"path":"palette.jpg","reference":true},"street.jpg"],
"layers":[
 {"kind":"photo","source":3,"box":[0,0,1,1]},
 {"kind":"cutout","source":1,"outline":[[0.25,0.35],[0.39,0.23],[0.6,0.26],[0.76,0.64],[0.28,0.67]],"box":[0.05,0.64,0.25,0.27],"stroke":"#FFFFFF","border":0.006,"angle":-8},
 {"kind":"text","text":"一日穿搭","x":0.33,"y":0.12,"size":0.09,"color":"#FFFFFF"}
]}]}
```

```sh
node "$D/scripts/layout.cjs" render --config "$P/plan.json" --out "$P/result"
node "$D/scripts/proof.cjs" "$P/result"
```

box 是画布上的左、上、宽、高，文字以中心定位。photo 默认铺满，fit 为 contain 时保留全图。outline 用正向来源照片的宽高比例，按真实轮廓顺序闭合。border 和字号按画布宽度计。可重复引用同一张的不同局部。放大检查鞋带、提手、衣边是否沾到手臂或背景。无需贴纸时不加。SVG 裁剪仍嵌入原图，公开分享推荐 PNG。局部被遮住时不要臆造缺失细节。需要补全、生成式融合或超出图层能力时使用允许的生图工具。

## 开放创意指令

不适合固定模板时，保留原话和限制，每张输出一个独立设计。以下为 Seedream 请求草稿示例，role 是自由描述，可省略。仅限获得授权的图片，用户的图号与实际传图顺序必须一致。无需指定主图，也无需选编号或预设动作。

```json
{"pages":[{"id":"free","creative":true,"frame":2,
"direction":"用图一的冷暖关系，图二、图三像两张底片错开，留出右上角，不加字。",
"photos":[{"path":"colors.jpg","reference":true,"role":"只参考配色"},"park.jpg","sea.jpg"]}]}
```

```sh
node "$D/scripts/layout.cjs" prepare --config "$P/plan.json" --out "$P/job"
```

prepare 只写请求，不执行生成。按[服务说明](seedream.md)核对原话、图序、尺寸和可用工具再提交。其他可用环境按其实际能力处理。检查返回成图，未完成时不要把请求文件当成成品。
