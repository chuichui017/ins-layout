# Seedream 生图和创意编辑

用于用户要生成图片、编辑照片，或让头发、手臂、鞋尖等自然越过图框的场景。对照片本身的生成和编辑只调用 Seedream MCP。可编辑模板与图片分开交付。

1. 先明确本次照片、版式、张数和允许的改动。生成新照片无需原图。编辑时使用用户明确提供的原图，保持图号与要求一一对应。多图可用[自由指令](multi.md)，逐张写清用途，不预设主图。不要发送不相关的照片或任何未获授权的个人素材。
2. 以此命令准备排版参数。它只写请求草稿，未发送照片、未出图。也支持和 render 相同的 `--config` 和 `--only`。

```sh
node "$D/scripts/layout.cjs" prepare --out "$JOB" --id 22 --interaction --title Sunday --sub stroll "$MAIN"
```

人物互动图可给 prepare 加 --interaction 和 --touch 0.54,0.31，或用[逐页计划](interaction.md)填写 direction。用语言描述具体物件、手势和遮挡边界。成片只保留每句一次。

同一组穿搭先核对手机参考。只在手机入镜且需要生成或编辑的对应页，将已确认的手机原图以页字段 `phoneReference` 或单页参数 `--phone-reference` 加入。它会在 image_order 最后，绝不能作为待排原片。确认镜头数量、镜像排列、壳和相机底座形状。没有手机的照片不加手机。保留自然肤质、手背纹理和指节褶皱，不磨皮美颜。物品图要关联指定的那一套，可以保留袖口或鞋尖的第一视角。

3. 原尺寸符合服务限制时保持不变。超出限制时，草稿仅为生成素材选择相同比例的可用尺寸。最终版面仍采用原照片尺寸。原比例没有可用尺寸时向用户说明限制，不能静默换比例。读取 `page-001.seedream.json`。检查标题、比例和图序，在 `request.prompt` 内补充本次照片特有的构图、动作及需要露出的边界。例如 022 保持原照片满版，让帽子最上缘挡住大字的下沿，保留帽檐、脸、手、鞋和背景。没有明确要求时不加副图、侧栏和拼贴。图中文字简短、逐字核对。
4. 通过可用的 Seedream MCP `seedream_generate` 提交。按 image_order 顺序，把原图文件转换成完整 Data URI 数组（原始文件字节以 base64 编码，保留 JPEG、PNG 或 WebP 的 MIME 类型），或使用服务可访问的图片 URL。禁止将本机路径直接填入 image，不把 Base64 大串输出给用户。不需要上传到公共图床。文生图时省略 image。每一次请求的 request 都显式写入 `"watermark": false`。同一逻辑请求使用固定的 idempotency_key 以便查重。实际提交结构如下，替换占位值。

```json
{
  "idempotency_key":"本次任务与页码的唯一标识",
  "request":{
    "model":"seedream-5.5",
    "image":["本页原图的完整Data URI"],
    "prompt":"已核对的实际排版与保留要求",
    "size":"1728x2304",
    "output_format":"png",
    "response_format":"url",
    "watermark":false
  }
}
```

5. 从返回值读取真实 id 或 job_id，调用 `seedream_get_job({"job_id":"实际ID"})`。queued 或 running 时按 poll_after_seconds 等待再查询。succeeded 后从 result.data 取真实结果，用签名地址下载到本次输出目录。不要把短时链接当作长期交付物。输入本机路径、过期链接和失效的跨网络地址不能当作成功编辑。
6. 失败、中断、无服务、缺权限时，说明具体原因并保留已有结果。不要自动重发失败的生成任务或换其他图片工具。对未确认成功的请求先查 job，避免重复扣费。下载暂时失败时只重试下载。
7. 查看成图，检查画面完整性、标题、人物数量、五官、服装及原图对应关系。标明 AI 特效与 SVG 排版之间的差异。需要严格原照片时提前说明重绘有偏差风险。
