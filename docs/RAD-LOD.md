# Spark RAD 分页 LoD 对照

在 `cf46c6f` 隔离构建中验证 Spark 2.4.0 原生 `.rad` 分块 LoD 管线（`build-lod --gsplat --quality --rad-chunked` + `SplatMesh({ paged: true })`）。与 2026-12-15/16 的双文件预览接替不同，RAD 将粗粒度树节点与精细叶节点统一打包在单个分块索引中，首次可见后由 `SplatPager` 按需继续拉取剩余 `.radc` 分块，不产生重复高斯传输。[完整基准 JSON](benchmarks/rad-lod-2026-12-17.json)

## 资产体积与离线构建

使用固定版本 Spark `ffe210dc`（v2.4.0，MIT）的 `build-lod --no-default-features` 在本机 Apple Silicon CPU 上从原始 `gaussians.ply` 构建 Bhatt-LoD（`lod_base = 1.75`）与 `F16 alpha` / `F32LeBytes center` / `S8 SH` 分块产物：

| 场景 | 原始 gzip PLY | RAD 分块总字节 | 体积变化 | 根索引与分块组成 | 离线构建耗时 |
| --- | ---: | ---: | ---: | --- | ---: |
| 管道房（300,000 → 380,155 LoD 点） | 64,843,796 B | **18,026,832 B** | **−72.20%** | 1,928 B 根 `.rad` + 6 块（2.49–3.19 MB） | 3.50 s |
| 办公室（231,428 → 295,170 LoD 点） | 49,050,760 B | **13,246,128 B** | **−73.00%** | 1,840 B 根 `.rad` + 5 块（1.46–3.08 MB） | 2.35 s |

全部 `.radc` 分块均在 1.46–3.19 MB 之间，低于此前观测到的 Chromium 156 内存缓存单文件上限（6.25 MiB）。

## 8 MiB/s 流式首帧与完全就绪（ABBA 串行对照）

在 Chromium 156.0.8078.4（Apple M5 WebGL2，视口 1440 × 1000，DPR 1，`Cache-Control: no-store`）下分别测量**共享总带宽 8 MiB/s**（所有并发高斯响应共用 8,388,608 B/s 令牌，64 KiB 轮转）与**每连接独立 8 MiB/s**（`ply-1 → rad-1 → rad-2 → ply-2`）：

| 场景与链路口径 | PLY 完整就绪（#1 / #2） | RAD 首次可见（点数，#1 / #2） | RAD 全部 LoD 稳定（#1 / #2） |
| --- | ---: | ---: | ---: |
| 管道房 · 共享 8 MiB/s 总带宽 | 8,130 / 8,126 ms | **624 / 613 ms**（54,735 点） | **2,675 / 2,684 ms** |
| 办公室 · 共享 8 MiB/s 总带宽 | 6,247 / 6,265 ms | **625 / 630 ms**（54,230 点） | **2,255 / 2,237 ms** |
| 管道房 · 单连接 8 MiB/s | 8,132 / 8,139 ms | 664 / 671 ms（54,735 点） | 1,714 / 1,772 ms |
| 办公室 · 单连接 8 MiB/s | 6,235 / 6,252 ms | 677 / 680 ms（54,230 点） | 1,624 / 1,601 ms |

在共享 8 MiB/s 链路下，RAD 分页方案在 **0.61–0.63 秒**即呈现首批 5.4 万高斯，且全部 LoD 分块在 **2.24–2.68 秒**稳定（较 PLY 缩短约 64%–67%），没有 4 MiB 独立预览的重复传输延迟。单连接 8 MiB/s 较共享链路更短是因为 `SplatPager` 默认开启 `numFetchers = 3` 并发拉取多个分块，不代表单条网络链路更快。

## 留出画质、漫游外观与稳态绘制性能

| 场景与方式 | 平均 PSNR | 平均 SSIM | 平均 MAE | 相对 PLY 画布 PSNR（静态 / 漫游） | 稳态 GPU 中位（#1 / #2） | 稳态 CPU 中位 / P95 |
| --- | ---: | ---: | ---: | --- | ---: | ---: |
| 管道房 · PLY（关闭 LoD） | 16.2689 dB | 0.7309 | 33.46 | — | 5.278 / 5.268 ms | 0.100 / 0.200–0.300 ms |
| 管道房 · RAD（`lodScale=1.0`） | **16.2704 dB** | **0.7310** | 33.46 | 50.44 / 49.98 dB（MAE 0.48 / 0.51） | **5.175 / 5.187 ms** | 0.100–0.200 / 0.300–0.400 ms |
| 办公室 · PLY（关闭 LoD） | 18.9534 dB | 0.8390 | 23.84 | — | 4.633 / 4.639 ms | 0.200 / 0.300 ms |
| 办公室 · RAD（`lodScale=1.0`） | **18.9533 dB** | **0.8391** | 23.85 | 50.45 / 50.64 dB（MAE 0.49 / 0.47） | **4.597 / 4.613 ms** | 0.200 / 0.300–0.400 ms |

- **画质与视觉**：与此前 SPZ3 丢失低不透明度细节不同，`--gsplat` RAD 启用 `F16` 不透明度与 `F32LeBytes` 中心坐标；在默认 `lodSplatScale = 1.0`（与 `2.0` 完全一致）下，两场景 6 个留出视角的平均 PSNR 与 PLY 相差仅 +0.0015 / −0.0002 dB，标定及拖动 `+32, +10` CSS px 漫游截图与 PLY 视觉上几乎不可区分。
- **场景切换**：按 `pipes → office → pipes` 连续切换并复评管道房留出画质，PSNR 仍为 `16.2704 dB`，未出现页面报错或残留模型。

![每列从左至右依次为静态视角 PLY、静态视角 RAD 分页 LoD、拖动漫游 PLY、拖动漫游 RAD 分页 LoD。上行为管道房，下行为办公室。](images/rad-lod-2026-12-17.jpg)

## 分块错误隔离、加载中止与分页内存验证（2026-12-18）

在 `0981023` 对应的隔离站点中，对照验证了原生 `UrlPagedSplatsFetcher` 基线与受控 `PagedSplatsFetcher` + `fetchDecodeChunk` 包装器在异常分块、途中取消/切换及不同 `maxPagedSplats` 配额下的行为。[故障隔离与内存基准 JSON](benchmarks/rad-lod-p0-memory-2026-12-18.json)

### 分块 404 / 503 / 损坏与取消切换（管道房 RAD）

Spark 2.4.0 的 `SplatPager.driveFetchers` 在分块加载 reject 后仅记录警告并做 `250–750 ms` 随机退避，随后立即重试同一分块；`SplatMesh({ url, paged: true })` 的 `initialized` 也不等待 `.rad` 头请求完成。在受控包装器中加入外部 `AbortSignal` 联动、HTTP 非 2xx 即刻 `abort`、`fetchDecodeChunk` 解码报错转发及资源释放前调用 `spark.pager.removeSplats(paged)` 后，结果如下（Chromium 156，视口 1440 × 1000）：

| 故障或操作场景 | 基线等待 / 表现 | 受控包装器等待 / 表现 | 基线重试 Recovery | 受控包装器重试 Recovery |
| --- | --- | --- | --- | --- |
| `pipes-lod.rad` HTTP `404` | **15,157 ms** 超时（38 次警告；失败后 3 秒静默窗仍发出 **7** 条警告且 `isFetching = true`） | **148 ms** 立即报错 404（总警告 0、静默窗 0、`isFetching = false`） | 491 ms | 520 ms |
| `pipes-lod-1.radc` HTTP `503`（块 0 正常） | **15,150 ms** 超时（期间重试 **29** 次，遗留 `fetchPriorityLen = 6`） | **273 ms** 即刻失败（仅 **1** 次请求，`fetchPriorityLen = 0`） | 8,248 ms | **510 ms** |
| `pipes-lod-1.radc` 损坏（200 返回 `0xff × 64`） | **15,161 ms** 超时（期间重试 **30** 次、60 条警告） | **253 ms** 报 `Invalid RAD magic: 0xffffffff`（仅 **1** 次请求） | 8,242 ms | **481 ms** |
| 限速 1 MiB/s 下点击取消 | 立即关闭管道房 HTTP 流，但 2.5 s 后仍滞留 `isFetching = true, fetchPriorityLen = 1` | 立即关闭 HTTP 流，`isFetching = false, fetchPriorityLen = 0, fetchersLen = 0` | — | — |
| 限速 1 MiB/s 下途中切至 `office` | 关闭旧流并完成 `office`（8,512 ms，231,428 点） | 关闭旧流并完成 `office`（8,487 ms，231,428 点，0 页面错误） | — | — |

### `maxPagedSplats` 内存边界与 `SplatPager` 释放（`pipes → office → pipes → dispose`）

实测启用 `pagedExtSplats: true` 与 SH3 时，Spark 2.4.0 `SplatPager` 会按 `maxPages = maxPagedSplats / 65,536` 为 `packed`、`ext` 与 `sh0`–`sh3` 共 **6 张** `RGBA32UI` `DataArrayTexture` 各分配 `maxPages × 65,536 × 16 B` CPU 后备缓冲（合计 **96 字节/点**）：

| `maxPagedSplats` 配置 | 页数 | 6 张纹理总后备缓冲 | `pipes` / `office` / `pipes` `usedJSHeapSize` | `pipes` 切回像素一致 | `dispose` 后 `renderer.info.memory`（Gaussian / Mesh） |
| --- | ---: | ---: | --- | --- | --- |
| `default`（`16,777,216`） | 256 页 | **1,610,612,736 B**（1,536.00 MiB） | **1,590.55 / 1,665.94 / 1,592.53 MiB** | `true` | `1 geo, 2 tex` / `0 geo, 0 tex` |
| `1,048,576` | 16 页 | **100,663,296 B**（96.00 MiB，**−93.75%**） | **119.77 / 190.20 / 186.13 MiB** | `true` | `1 geo, 2 tex` / `0 geo, 0 tex` |
| `524,288` | 8 页 | **50,331,648 B**（48.00 MiB，**−96.88%**） | **84.67 / 140.60 / 140.56 MiB** | `true` | `1 geo, 2 tex` / `0 geo, 0 tex` |

- 在 **8 页（`524,288` 点）** 紧边界下连续切换 `pipes`（6 块）与 `office`（5 块）并切回 `pipes`，`pipes` 左右画布 SHA-256 与初载完全一致（`pixelEqual: true`），表明单场景接入 RAD 时将 `maxPagedSplats` 设为 `1,048,576` 或 `524,288` 即可节省 1.4 GiB 以上桌面 JS 堆/后备缓冲，无需默认 256 页预分配。
- 三组配置在执行 `viewer.dispose()` 后，`packed`/`ext`/`sh0`–`sh3` 全部 6 张 `DataArrayTexture` 及 `PagedSplats.dynoIndices` 均触发 1 次 `dispose` 事件且 `source.data === null`，`spark.pager` 置空；`Gaussian` 的 `renderer.info.memory` 从 `2 geometries / 14 textures` 降至 `1 / 2`（不低于 [PLY 生命周期基线](benchmarks/lifecycle-memory-2026-11-09.json) 结束时的 `1 / 3`），但该计数与 JS 堆读数同样不直接证明浏览器图像或 GPU 驱动已回收物理显存。

## 浏览器 HTTP 缓存与跨进程重启复用（2026-12-21）

在 `68e0c28` 对应的隔离站点中，使用与 2026-12-08 [4 MiB 分块缓存实验](LOAD-TIMING.md#4-mib-分块与临时缓存)一致的本地 HTTP/1.1 缓存头（`Cache-Control: public, max-age=600`、`ETag`、`Accept-Ranges: bytes`），对照验证了 Chromium 156（Apple M5 WebGL2，视口 1440 × 1000，DPR 1）下完整 PLY 与 RAD 分块（`guarded=1, maxPagedSplats=524288`）在临时上下文内存缓存、8 MiB/s 共享链路切回，以及持久化磁盘缓存跨进程重启时的表现。[完整缓存基准 JSON](benchmarks/rad-lod-cache-2026-12-21.json)

### 临时上下文 ABBA 对照（无带宽限速，`ply-1 → rad-1 → rad-2 → ply-2`）

此前测试中，两场景完整 PLY（64.84 + 49.05 = 113.89 MB）及 4 MiB 串行分块 PLY（同为 113.89 MB，超出 Chromium 50 MiB 内存缓存容量）在临时上下文 `pipes → office → pipes → office` 切回时均 **100% 重传**。RAD 两场景合计仅 **31.27 MB（29.82 MiB）** 且 13 个文件均 `≤ 3.19 MB`（低于 6.25 MiB 单文件上限），实测结果如下：

| 访问步骤（每组串行 4 步） | PLY 服务器发送（#1 / #2） | RAD 服务器发送（#1 / #2） | RAD 缓存命中（CDP / RT `cache`） | PLY 就绪 `totalMs` | RAD 就绪 `totalMs` |
| --- | ---: | ---: | --- | ---: | ---: |
| `pipes` 首次进入 | 64,843,796 B（1 req） | 18,026,832 B（7 req） | 0/7（`206` 根 + 6 块 `200`） | 616 / 545 ms | 618 / 666 ms |
| `office` 首次切入 | 49,050,760 B（1 req） | 13,246,128 B（6 req） | 0/6（`206` 根 + 5 块 `200`） | 415 / 412 ms | 477 / 501 ms |
| `pipes` 切回 | **64,843,796 B**（1 req） | **0 B（0 req）** | **7/7**（含 `206` 根与 6 块） | 472 / 455 ms | 461 / 574 ms |
| `office` 切回 | **49,050,760 B**（1 req） | **0 B（0 req）** | **6/6**（含 `206` 根与 5 块） | 427 / 431 ms | 441 / 434 ms |

- 在零网络时延的本机不限速环境下，RAD 虽把切回传输降至 0 字节，但因分块 WASM 解码与分页上传开销，纯本机 `loadingTotalMs` 与 PLY 接近（甚至略慢 10–110 ms），不能将零网络耗时等同于整体加速。

### 共享 8 MiB/s 链路切回与持久化磁盘缓存进程重启

| 配置与访问步骤 | 场景 | 服务器发送高斯字节 / 请求 | CDP / RT 缓存命中 | `loadingTotalMs`（可见墙钟） | 首次可见（点数） | 画面 SHA-256 一致 |
| --- | --- | ---: | --- | ---: | ---: | --- |
| 临时 · 8 MiB/s · PLY 首次 | `pipes` / `office` | 64.84 / 49.05 MB（1 / 1） | 0/1 · 0/1 | 8,089 / 6,111 ms | — | — |
| 临时 · 8 MiB/s · PLY 切回 | `pipes` / `office` | **64.84 / 49.05 MB**（1 / 1） | 0/1 · 0/1 | **8,001 / 6,117 ms** | — | `true` / `true` |
| 临时 · 8 MiB/s · RAD 首次 | `pipes` / `office` | 18.03 / 13.25 MB（7 / 6） | 0/7 · 0/6 | 4,528 / 2,633 ms | 674 ms（54,735） | — |
| 临时 · 8 MiB/s · RAD 切回 | `pipes` / `office` | **0 B / 0 B**（0 / 0） | **7/7 · 6/6** | **540 / 523 ms**（−93.3% / −91.5%） | — | `true` / `true` |
| 持久化进程 1 · 8 MiB/s · RAD 首次 | `pipes` / `office` | 18.03 / 13.25 MB（7 / 6） | 0/7 · 0/6 | 4,207 / 2,758 ms | 639 ms（54,735） | — |
| 持久化进程 1 · 8 MiB/s · RAD 切回 | `pipes` / `office` | **0 B / 0 B**（0 / 0） | **7/7 · 6/6** | **553 / 575 ms** | — | — |
| 持久化进程 2（重启新进程）· RAD | `pipes` / `office` | **0 B / 0 B**（0 / 0） | **7/7 · 6/6** | **802 / 584 ms**（932 / 647 ms） | 381 ms（54,735） | **`true` / `true`** |

- **206 Range 根索引缓存核实**：`pipes-lod.rad`（1,928 B）与 `office-lod.rad`（1,840 B）在首次请求中均带 `Range: bytes=0-65535` 并收到 `206 Partial Content`；在临时上下文切回与持久化跨进程重启中均由 Chromium HTTP 缓存直接命中（服务器 0 请求、`transferSize = 0`、`deliveryType = cache`）。
- **流式阶段排序争用观测**：在 8 MiB/s 首次进入 `pipes` 时，全部 6 个 `.radc` 分块实际在 **~2.38 秒** 即下载完毕，但 `settle()` 持续逐帧提交 WebGL2 渲染期间 `SparkRenderer.sorting`（异步深度回读与排序）保持 `true` 至 **3.96–4.53 秒**（较 12-17 无缓存实验的 2.68 秒长约 1.5–1.8 秒）。流式传输期间连续 `requestAnimationFrame` 与 `readbackDepth` 围栏等待的争用值得后续单独排查。

## 流式阶段 `settle()` 渲染与 GPU 深度回读争用消除（2026-12-23）

定位了 2026-12-21 与后续诊断中流式首载 `SparkRenderer.sorting` 拖长的原因：`settle()` 在 `settleFrames` 每个 `requestAnimationFrame` 回调都无条件调用 `viewer.render("gaussian")`（60/120 Hz）。RAD 首批 54,735 个高斯到达后，主线程即使在 `spark.dirty === false`、机位未动且排序线程尚未产出新 `orderingTexture` 时，仍连续提交完整 3DGS WebGL2 绘制指令，导致 `SparkRenderer.readbackDepth()` 内部的 `THREE.WebGLRenderer.readRenderTargetPixelsAsync`（`gl.fenceSync(GL_SYNC_GPU_COMMANDS_COMPLETE)` + 4 ms 轮询）在 Apple M5 Metal 队列中等待已排队的冗余绘制（本轮 ABBA 基线单次回读 376–446 ms，在队列积压深时诊断录得 1,351–1,731 ms）。[争用消除 ABBA 基准 JSON](benchmarks/rad-lod-settle-2026-12-23.json)

### 隔离改造：`dirty` 门控绘制 + `updateInternal({ autoUpdate: true })`

在 `settle()` 内改为仅首帧或 `spark.dirty === true` 时提交 `render("gaussian")`，其余动画帧仅调用 `spark.updateInternal({ scene, camera, autoUpdate: true })` 驱动 LoD 分页器与排序而不重绘重复画布，退出 `settleFrames` 前若仍有待绘制 `dirty` 再补绘一帧。在 Chromium 156（Apple M5 WebGL2，视口 1440 × 1000，DPR 1，`guarded=1, maxPagedSplats=524288`）执行 ABBA 串行对照（`baseline-1 → dirty-1 → dirty-2 → baseline-2`）：

| 场景与模式（8 MiB/s `no-store`） | `settle` 绘制次数（#1 / #2） | `readbackDepth` 累计耗时（#1 / #2） | 单次最大回读 | 全部分块下载完（`resEndMax`） | 整体就绪 `totalMs`（#1 / #2） | 首次可见（点数） | 留出 PSNR / SSIM（画布一致） |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 管道房 · 基线 | 300 / 305 | 1,125 / 1,142 ms（9 / 8 次） | 441 / 446 ms | 2,450 / 2,296 ms | 2,651 / 2,657 ms | 792 / 648 ms（54,735） | 16.27 dB / 0.7310 |
| 管道房 · `dirty` 门控 | **26 / 23**（−91% ~ −92%） | **184 / 166 ms**（−84% ~ −86%） | **37 / 39 ms** | 2,385 / 2,300 ms | **2,438 / 2,438 ms**（−8.1%） | 718 / 652 ms（54,735） | **16.27 dB / 0.7310（`true`）** |
| 办公室 · 基线 | 246 / 244 | 748 / 744 ms（6 / 6 次） | 400 / 376 ms | 1,726 / 1,729 ms | 2,239 / 2,229 ms | 634 / 644 ms（54,230） | 18.95 dB / 0.8391 |
| 办公室 · `dirty` 门控 | **24 / 23**（−90% ~ −91%） | **141 / 140 ms**（−81%） | **28 / 28 ms** | 1,725 / 1,728 ms | **1,862 / 1,854 ms**（−16.8%） | 640 / 638 ms（54,230） | **18.95 dB / 0.8391（`true`）** |

- **缓存切换与无延迟/PLY 对照**：
  - 在 8 MiB/s + `Cache-Control: public, max-age=600` 下执行 `pipes → office → pipes → office`，`dirty` 门控将四步就绪从基线的 `2,721 → 2,450 → 443 → 422 ms` 降至 **`2,446 → 1,719 → 368 → 394 ms`**。
  - 在本机无带宽限制（`bw=0`）下，RAD 的 `totalMs` 由 `495 / 482 ms` 降至 `452 / 465 ms`；整文件 PLY 仅在全部解码后执行 1 次 5–10 ms 深度回读，`dirty` 门控与基线同在误差范围内（`pipes` `491 vs 494 ms`，`office` `461 vs 470 ms`），因此未向当前主干 PLY 查看器强行移植该改动。
  - 全部分组均验证退出 `settle()` 时刻已写入最终画布（`settledMatchesFreshRender = true`），且 `baseline` 与 `dirty` 两侧渲染画布 SHA-256 及 6 个留出视角 PSNR/SSIM 完全一致。

## 接入门槛与未验证事项

1. **已验证的前提（隔离原型）**：`maxPagedSplats` 限制（1,536 → 96 / 48 MiB）、404/503/损坏/取消的快速失败隔离（15.2 s → 148–273 ms）、Chromium 156 临时内存缓存与持久化磁盘缓存跨进程重启（0 B 重传、像素逐字节一致），以及流式阶段 `dirty` 门控消除 `readbackDepth` 争用（单次最大回读降至 28–39 ms、8 MiB/s 就绪缩至 2.44 / 1.85–1.86 s）均已在隔离原型完成验证。因工作区另有未合入的本地重建页面修改且默认查看器仍采用单文件 PLY，暂不在本次替换 `src/` 与默认资产。
2. **仍待验证事项**：公网 CDN 延迟与缓存过期（`304` 再验证）场景、大于 `lodSplatCount`（>250 万点）时的 LoD 抽稀画质，以及 WebGPU、原生 Metal、CUDA 与移动浏览器环境。

## 复现步骤

1. 使用 `.qa/wasm-build` 固定 Spark `ffe210dc` 工具链编译 `build-lod --no-default-features --locked`，分别对 `public/scenes/{pipes,office}/gaussians.ply` 执行 `--gsplat --quality --rad-chunked`。
2. 从 `cf46c6f` 提取隔离站点至 `.qa/rad-lod/site`，在副本中为 `SparkRenderer` 开启 `enableLod: true, pagedExtSplats: true`，并按 URL 参数切换 `maxPagedSplats`、`guarded`（`PagedSplatsFetcher` 错误/取消包装器）与 `settleMode=dirty`（`spark.dirty` 门控绘制）。
3. 分别执行 `.qa/rad-lod/run.cjs`、`.qa/rad-lod/shared_stream.cjs`、`.qa/rad-lod/p0_memory_check.cjs`、`.qa/rad-lod/cache_check.cjs` 与 `.qa/rad-lod/settle_contention_check.cjs`。
