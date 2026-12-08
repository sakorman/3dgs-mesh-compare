# 场景加载分段计时

评测页增加“本次场景加载”，记录当前场景成功加载的六个阶段、总时间和原始起止偏移。加载完成后即可导出 JSON 的 `loading`，无需先跑渲染性能或画质测试。首页继续只展示模型对照。

## 时间边界

计时使用 `performance.now()`，单位 ms。总时间从 `CompareViewer.load()` 进入、清理旧模型之前开始，到 `settle()` 等待高斯排序稳定并提交两侧绘制之后结束。阶段保存 `startMs`、`endMs`、`durationMs`，起止均相对于本次加载开始。

| 字段 | 边界 |
| --- | --- |
| `metadata` | 发起 scene.json 请求 → JSON 解析完成且仍为有效请求 |
| `gaussianReadDecode` | 发起高斯请求 → 响应读完、gzip 解压及签名校验完成 |
| `gaussianInitialize` | 创建 SplatMesh → initialized 完成、SH3 配置与生成器更新 |
| `meshRead` | 发起 GLB 请求 → 完整 ArrayBuffer |
| `meshParse` | GLTFLoader.parseAsync → 几何、材质及纹理解码完成 |
| `settle` | 模型挂入场景后开始准备首帧 → 排序稳定并完成两侧绘制提交 |

两模型保持原来的并行加载，CPU 工作也会相互竞争；阶段是墙钟等待，**不是两后端的隔离性能对照，不能相加得到总时间**。下载与流式解压重叠，现阶段不拆成纯网络或纯解压时间；`initialized` 也不表示所有首次 GPU 上传已完成，首次提交成本可能进入 `settle`。

`settle` 含渲染调度、资源准备、排序及连续静止帧确认，不等于独立排序线程耗时或 GPU 查询。总时间不含网页脚本下载、查看器构造、照片条加载、历史训练，亦不证明画面已在屏幕呈现。本次没有修改渲染性能评测的 CPU/GPU 口径。

`camera` 和 `resolution` 固定为加载时状态，后续修改视角或画幅不会改写加载记录。新场景开始即清空旧记录，失败、取消或销毁不发布部分记录；旧请求迟到不能覆盖新场景。曾在加载期间进入后台会记录 `visibility: "backgrounded"`。文档可见不等同于窗口具有键盘焦点。

`cache: "uncontrolled"` 表示未控制 HTTP 缓存、操作系统缓存、Worker 初始化或着色器缓存，不能把第一次/第二次加载自动叫作冷/热加载。

## 本地观测

基线 `1b30626`；Spark 2.4.0、Three.js 0.180.0，Chromium 153 / Apple M5。开发服务位于本机。先运行旧查看器外部总时间记录，再运行带分段记录的查看器；各自依次加载 pipes、pipes、office、office。第二次加载复用查看器，但重新构造模型；HTTP 缓存没有清空或强制命中。

| 场景 / 顺序 | 总时间 | 高斯读取/解压 | 高斯初始化 | Mesh 读取 | Mesh 解析 | 首帧准备 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| pipes / 1 | 519.1 | 244.4 | 131.3 | 15.7 | 13.2 | 132.2 |
| pipes / 2 | 497.5 | 224.3 | 127.3 | 12.7 | 10.2 | 142.7 |
| office / 3 | 440.1 | 173.7 | 93.7 | 21.1 | 15.5 | 163.6 |
| office / 4 | 435.7 | 172.3 | 94.2 | 22.9 | 17.0 | 166.5 |

单位 ms，场景信息阶段及全部原始偏移见[记录](benchmarks/load-timing-2026-10-26.json)。本地管道房的主要等待在高斯读取/解压；办公室首帧准备已接近读取/解压时间，后续应分别研究这两个环节。该观察不能推断公网加载的瓶颈。

旧版四次外部总时间为 580.6 / 492.6 / 447.8 / 418.0ms。记录只用于保留当前测量边界和验证流程，不构成 ABBA 性能实验，缓存及运行顺序未受控，**不据此声称提速或量化计时开销**。

## 验证与复现

- 两个定时器单元测试覆盖重叠阶段、未计入分段的间隙，以及导出快照独立性；44 项测试、类型检查与构建通过。
- 四次成功加载各包含六个合法阶段，总时间与外部墙钟记录相差小于 5ms；两场景全部留出视角、两个后端的像素哈希及 PSNR/SSIM/MAE 与基线完全一致。
- 四项加载生命周期检查通过：旧元数据、旧首帧晚完成不覆盖当前计时，单模型失败不发布计时，销毁后无计时；清空场景也清空记录。
- 桌面与 390px 窄屏显示正常；加载后独立导出、变更分辨率保留加载画幅、切换场景替换计时均通过。取消画质评测后只保留可导出的加载记录，无部分画质成绩。

![评测页加载分段](benchmarks/load-timing-desktop-2026-10-26.jpg)

基线复现，在仓库根目录执行：

```sh
python3 - <<'PY'
from pathlib import Path
import subprocess
source = subprocess.check_output(['git', 'show', '1b30626:src/viewer.ts'], text=True)
Path('.qa').mkdir(exist_ok=True)
Path('.qa/timing-baseline.ts').write_text(source.replace('from "./', 'from "../src/'))
PY
npm run dev
```

分别打开 `/tests/browser/load-timing.html?variant=baseline` 和去掉参数的页面，串行点击 **Run sequential loads**，完成一组后关闭页面再运行下一组。生命周期检查使用 `/tests/browser/load-lifecycle.html`，正常界面在 `/benchmark.html`。

参考：[Spark SplatMesh 初始化边界](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatMesh.ts)、[Spark 加载依赖链讨论](https://github.com/sparkjsdev/spark/issues/321)、[LMG 分层场景传输](https://aiins-nthu.github.io/LMG/)。分层预览的“可交互”与完整精度“就绪”应分别计时；当前完整 PLY 仍只有后者。

## GitHub Pages 实际传输与切回场景

在持久化 Chromium 配置中，磁盘缓存复用了两个高斯文件。切回管道房和办公室后，双视图分别在 0.454 秒和 0.388 秒可见。临时上下文切回时重新下载了完整 PLY，分别等待 64.12 秒和 92.42 秒。四次切回的清单与 Mesh 均命中浏览器缓存。

测量于 2026-12-07，使用线上 `main-CoWJMXcx.js`（Pages 提交 `f19b1e6`）、Apple M5、Chromium 156.0.8078.4 和 WebGL2。分别创建一次临时上下文和一个空目录下的持久化配置。每组在同一前台标签页串行完成四次加载。随后完全关闭持久化浏览器，用同一配置目录启动新进程，重新访问管道房和办公室。每个进程第一次从导航开始，后三次从点击场景按钮开始。办公室首次打开时，渲染器和页面脚本已随管道房初始化。网络使用当时的真实连接，浏览器保留默认缓存策略。CDN 缓存、链路带宽与系统缓存未控制，每个条件各一个样本。

- **高斯请求**从浏览器发起请求计至正文接收结束，含首字节等待。另存的 `gaussianReadDecode` 包含与下载重叠的解压、长度检查和最终字节收集。
- **双视图可见**记录加载完成状态出现、两张画布的 CSS 可见时的时间。随后截取双栏，在两侧图像中央各取 550 × 310 像素，核对所选场景。截图完成时间是获取已渲染图像的上界。显示器实际呈现时刻、GPU 绘制时间和独立排序时间均未测量。
- **缓存**由同源 Resource Timing 的 `deliveryType`、`transferSize`、正文大小和 Chromium 的网络事件交叉检查。`X-Cache` 记录 CDN 的响应头，不能单独判断浏览器是否重新下载。压缩 PLY 文件以自身 gzip 格式传输，GLB 使用 HTTP gzip。

| 配置与访问方式 | 场景 | PLY 正文经网络传输 | 高斯请求（秒） | 双模型就绪（秒） | 双视图可见（秒） |
| --- | --- | ---: | ---: | ---: | ---: |
| 临时 · 首次进入 | 管道房 | 64,843,796 B | 45.950 | 46.668 | 49.297 |
| 临时 · 首次切入 | 办公室 | 49,050,760 B | 36.593 | 37.271 | 37.272 |
| 临时 · 切回 | 管道房 | 64,843,796 B | 63.873 | 64.119 | 64.120 |
| 临时 · 切回 | 办公室 | 49,050,760 B | 92.148 | 92.420 | 92.421 |
| 持久化 · 首次进入 | 管道房 | 64,843,796 B | 36.744 | 37.356 | 38.644 |
| 持久化 · 首次切入 | 办公室 | 49,050,760 B | 33.419 | 34.014 | 34.015 |
| 持久化 · 切回 | 管道房 | 0 B | 0.181 | 0.453 | 0.454 |
| 持久化 · 切回 | 办公室 | 0 B | 0.130 | 0.387 | 0.388 |
| 持久化重启 · 首次进入 | 管道房 | 0 B | 0.192 | 0.512 | 0.552 |
| 持久化重启 · 首次切入 | 办公室 | 0 B | 0.142 | 0.406 | 0.407 |

高斯请求的正文和解压可以重叠。表中的双模型就绪时间取自页面的 `loading.totalMs`，包括清单、模型解析和排序稳定后的绘制提交。双视图可见时间以用户动作或导航为起点。临时上下文第二次访问管道房时 CDN 返回 `X-Cache: HIT`，浏览器仍接收了 64,843,796 字节正文。持久化配置复用 PLY 时，CDP 标记 `fromDiskCache: true`，Resource Timing 同时给出 `deliveryType: cache` 和零传输。缓存有效期为 600 秒，实验在有效期内完成。

这组结果支持先在临时上下文中验证独立小文件能否避免整份 PLY 重传。常规配置已复用磁盘缓存，分块对首次访问的价值仍需通过接收部分数据时的画面与请求数来衡量。10 次加载的两侧截图共 20 处采样区域均与对应标定视角的本地基线逐像素一致。只测了这台桌面设备，未覆盖缓存过期、容量压力、移动端或各地区 CDN。

### 复现

使用支持 WebGL2 的 Chromium，在全新的普通配置和临时上下文中各打开一次[线上评测页](https://sakorman.github.io/3dgs-mesh-compare/benchmark.html)。设置 1440 × 1000 视口、DPR 1，保持页面可见并启用浏览器缓存。每次等双模型就绪，导出 JSON 的 `loading`，再依次切到办公室、管道房、办公室。关闭持久化浏览器，保留其配置目录，再启动新进程重开评测页，并切换一次办公室。保留每次资源记录的起止时间，分别核对第一次请求和再次请求。

```js
performance.getEntriesByType("resource")
  .filter(r => /\/(scene\.json|mesh\.glb|gaussians\.ply\.gz)$/.test(r.name))
  .map(r => [r.name.split("/").slice(-2).join("/"), r.startTime, r.responseEnd,
    r.transferSize, r.encodedBodySize, r.decodedBodySize, r.deliveryType])
```

精确记录可见时间时，在文档脚本运行前安装 MutationObserver，等待 `#status` 出现“加载完成”、`#viewports` 移除 `awaiting-scene` 且两张画布均可见。首次取导航起点，切换时取捕获阶段的场景按钮点击时间。逐次记录、加载各阶段与画面摘要见[原始数据](benchmarks/pages-cache-2026-12-07.json)。

## 4 MiB 分块与临时缓存

把原始 gzip 切成能分别缓存的小文件，临时 Chromium 仍在切回两场景时下载全部高斯数据。两组分块实验各产生 28 个切回请求，服务器收到了全部 56 个请求。每组第四次加载结束后，立即重读办公室末块（2,913,416 B）均命中缓存，服务器收到 0 个请求。单块可以复用，但两个完整场景轮流读取时没有节省流量。[逐次计时、字节与画面摘要](benchmarks/ply-chunk-cache-2026-12-08.json)

每格给出同条件两次观测的范围。正文只计服务器实际发送的高斯文件或分块，不含响应头、GLB 和参考照片。就绪时间取评测页的 `loading.totalMs`，截止两侧首帧排序稳定并提交绘制。

| 访问 | 高斯正文（两种方式每次） | 请求数（整文件 / 分块） | 整文件就绪（ms） | 分块就绪（ms） |
| --- | ---: | ---: | ---: | ---: |
| 管道房首次进入 | 64,843,796 B | 1 / 16 | 467–507 | 512–522 |
| 办公室首次切入 | 49,050,760 B | 1 / 12 | 365–407 | 431–433 |
| 管道房切回 | 64,843,796 B | 1 / 16 | 402–420 | 469–479 |
| 办公室切回 | 49,050,760 B | 1 / 12 | 364–366 | 431–433 |

**复现条件。** 以 `69f462e` 的生产构建运行 `benchmark.html`。使用本地 HTTP/1.1，所有响应设为 `Cache-Control: public,max-age=600`。GLB、页面脚本及清单使用 HTTP gzip。高斯文件保留自身的 gzip 容器。按整文件、分块、分块、整文件的次序串行启动四个全新 Chromium 156.0.8078.4 进程，各建一个临时上下文，视口 1440 × 1000、DPR 1，保持前台和默认 HTTP 缓存。每次依次加载管道房、办公室、管道房、办公室，每步等双栏就绪后再切换。办公室首次切入时页面脚本和渲染器已经初始化。

分块服务按场景使用固定 URL `piece-0.bin`、`piece-1.bin` 等。第 *i* 个响应取原 gzip 字节区间 `[i × 4194304, min((i + 1) × 4194304, 文件大小))`。页面在现有 PLY 读取入口用以下响应替代整文件。`fileURL` 是原 gzip 的绝对 URL，`count` 在管道房和办公室分别取 16 和 12。分块均走浏览器原生 HTTP 缓存，按序获取。

```js
function chunkedResponse(fileURL, count, signal) {
  let index = 0;
  return new Response(new ReadableStream({
    async pull(controller) {
      const url = new URL(`piece-${index}.bin`, fileURL);
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(String(response.status));
      controller.enqueue(new Uint8Array(await response.arrayBuffer()));
      if (++index === count) controller.close();
    }
  }));
}
```

服务器请求计数与 Resource Timing 的非零 `transferSize` 请求数逐次相符。切回时，包含逐块接收、展开与收集的 `gaussianReadDecode` 在管道房从 193–198 ms 变为 252–253 ms，在办公室从 145–146 ms 变为 214–217 ms。该实现等待每块的 `arrayBuffer()` 完成后再交给解码器。差值包含额外请求、缓冲和解码等待。公网时延、并行取块、浏览器内部淘汰顺序及显示器实际呈现时刻均未测量。

**完整性与画质。** 两份 gzip 的分块按序拼回后均匹配发布清单的 SHA-256，展开后分别为 70,801,551 和 54,618,559 字节。16 次加载的两侧标定视角画布 PNG 摘要均与同场景整文件匹配。首组整文件和分块还分别核对了管道房的 2 个留出视角（768 × 505）、办公室的 4 个留出视角（768 × 500），3DGS 和 Mesh 逐视角的 PSNR、SSIM 与 MAE 全部相同。进入漫游后从高斯画布中心拖动 32 × 10 CSS 像素，两场景的双栏画面摘要也匹配。
