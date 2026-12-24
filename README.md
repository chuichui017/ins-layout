# ins-layout · 300 款照片排版

给穿搭照、生活随拍和静物加一点设计感。让帽沿挡住半个字，给两只手里的橘子各画一个表情，或者用两张照片演一次上下递包。

<p align="center">
  <a href="examples/red-1.png"><img src="examples/red-1.png" width="18%" alt="296 豹纹与红鞋"></a>
  <a href="examples/outfit-2.png"><img src="examples/outfit-2.png" width="24%" alt="022 周日出门，帽子遮字"></a>
  <a href="examples/outfit-3.png"><img src="examples/outfit-3.png" width="24%" alt="300 一人一个，两颗橘子"></a>
  <a href="examples/outfit-4.png"><img src="examples/outfit-4.png" width="24%" alt="001 听见花开，耳机线与花束"></a>
</p>

**[下载离线图册 · 12 MB](https://github.com/chuichui017/ins-layout/releases/download/v1.0.0/ins-layout-gallery.zip)　·　[下载 Codex Skill · 13.5 MB](https://github.com/chuichui017/ins-layout/releases/download/v1.0.0/ins-layout.zip)**

第一次使用，下载离线图册就够了。解压后用浏览器打开 `index.html`，照片只在本机处理。

[查 300 款编号](references/catalog.md)　·　[看 15 张成品](examples/)　·　[查看 Skill 用法](SKILL.md)

169 款单张满版，131 款创意版式。照片默认保留原比例和尺寸，文字、线条都在画面内。只在你选用对应款式时添加拼贴、相框或副图。

## 先用一张照片试试

下载项目并解压，用浏览器打开 `index.html`。试排和导出都在本地完成，无需安装 Codex 或配置生图服务。

1. 点「选择我的照片」，导入 1–4 张 JPG、PNG 或 WebP。先选一张戴帽子的照片，搜索 **022**。
2. 主标题填 `Sunday`，强调色试试 `#FFF4BF`。定位脸部，再把互动点放在帽顶。
3. 点「描前景」，沿帽子和脸的外沿圈一圈，点「完成」。帽沿会压住标题的一部分。挡得太多时，把互动点往上移。
4. 下载 PNG 用来发布，另存 SVG 留着改字。每次下载当前这一页，刷新或关页前先保存。

### 按手里的照片选款

| 有什么照片 | 搜索编号 | 可以怎么排 |
| --- | --- | --- |
| 两杯咖啡 | 042 | 横排大字，沿前杯杯沿描出遮挡 |
| 一只杯子或水瓶 | 048 | 让几何线贴着瓶身，变成一道几何题 |
| 手里各拿一颗橘子 | 300 | 分别点两颗橘子，调主体宽度匹配果实 |
| 宠物和鞋尖同框 | 297 | 定位宠物脸，再点鞋尖，让一根红线连起两端 |
| 两张递东西的动作照 | 144 | 上图递包，下图接包，手描包的外缘跨过接缝 |
| 自拍、配饰、包、全身各一张 | 111 | 按顺序拼成四格，播放器压在交点 |

拼贴请切到「创意版式」。素材不足时，按卡片上的张数补齐。042、144 等款式的精确遮挡需要手动描轮廓。

### 从作品反查版式

「作品案例」里有 15 张成品。点作品可试排相近版式，个别案例用到了手工遮挡、定制装饰或生成式效果，导入新照片后需要重新定位。

| 系列 | 成品与试排编号 |
| --- | --- |
| 红鞋日记 | 296 豹纹与红鞋、297 带我一起、298 单曲循环、299 爱心来信 |
| 毛毛外套 | 026 柔软时刻、022 周日出门 |
| 橘子与花店 | 300 一人一个、001 听见花开 |
| 人物互动 | 001 随身听、018 隔空来信、020 今日待办、022 慢悠悠、026 山茶花剪贴字、029 云朵放空 |
| 破框设计 | 017 专注模式 |

「灵感参考」收录 113 张去重后的构图参考，保留三个收藏组共 120 条归类记录。点图可查看相关版式。作品、第三方参考与 300 款可用版式分别计数。

## 在 Codex 里使用

把含 `SKILL.md` 的项目文件夹改名为 `ins-layout`，安装到自己的技能目录，例如 `~/.codex/skills/ins-layout/`。如有旧版请先备份。打开新会话，附上自己的原图，试试下面两句。

> 用 $ins-layout 给这组照片逐张排版。保留原比例，标题跟手、帽子或包带穿插，从成图里推荐一张当封面。

> 用 $ins-layout 的 144 把两张照片拼成一张。让第一张手里的包穿过分界线，落到第二张伸出的手上。

只想试排时直接打开图册即可。标明版号和页码可以单独改一张。

## 在命令行批量排版

使用 Node.js 18 或更高版本。在项目目录运行以下命令，无需安装其他依赖。

```sh
node scripts/layout.cjs list --id 22,42,144,300 --json
node scripts/layout.cjs render --demo --id 22 --interaction --title Sunday --sub stroll --out demo
node scripts/proof.cjs demo
```

`render` 输出 SVG 和逐页参数，`proof.cjs` 生成本地预览。打开命令返回的 HTML 即可逐页保存 PNG 或 SVG。换成自己的文件时，每次指定一个新的输出目录。

```sh
node scripts/layout.cjs render --id 22,42 --interaction --out single hat.jpg coffee.jpg
node scripts/layout.cjs render --id 300 --touch 0.40,0.52 --touch2 0.53,0.53 --out fruit oranges.jpg
node scripts/layout.cjs render --id 111 --creative --out grid selfie.jpg accessory.jpg bag.jpg look.jpg
```

坐标从图左上角开始，以宽、高的比例表示，范围 0–1。请按实际照片调整。需要分别指定遮挡轮廓、标题或强调色时，参见 [逐页计划](SKILL.md#制作与修改)。

## 素材和隐私

- 作品案例用于说明效果。第三方参考仅供构图学习，权利归相应权利人。请自行确认素材的发布和使用权限。
- 发布前请检查字体、图片裁切和遮挡。SVG、预览及参数文件可能包含原始照片或本地路径，建议只分享导出的成图。
