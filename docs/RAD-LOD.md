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

## 接入门槛与未验证事项

1. **已验证的前提（隔离原型）**：上述两项接入门槛均已完成实测对照——`maxPagedSplats` 限制为 `1,048,576` / `524,288` 可避免 1.5 GiB 过度预分配且保持切回像素一致；`GuardedPagedSplatsFetcher` + `fetchDecodeChunk` 包装与 `pager.removeSplats` 清理可将 404/503/损坏分块的 15 秒重试卡死缩短至 148–273 ms。因默认主干页当前处于单文件 PLY 基线且工作区另有未合入的本地重建页面修改，暂不在本次直接替换 `src/` 与默认资产。
2. **仍待验证事项**：真实浏览器磁盘缓存与跨进程重启下的多 `.radc` 分块命中表现、大于 `lodSplatCount`（>250 万点）时的 LoD 抽稀画质，以及 WebGPU、原生 Metal、CUDA 与移动浏览器环境。

## 复现步骤

1. 使用 `.qa/wasm-build` 固定 Spark `ffe210dc` 工具链编译 `build-lod --no-default-features --locked`，分别对 `public/scenes/{pipes,office}/gaussians.ply` 执行 `--gsplat --quality --rad-chunked`。
2. 从 `cf46c6f` 提取隔离站点至 `.qa/rad-lod/site`，在副本中为 `SparkRenderer` 开启 `enableLod: true, pagedExtSplats: true`，并按 URL 参数切换 `maxPagedSplats`（`default` / `1048576` / `524288`）与 `guarded`（基线 `SplatMesh({ url, paged: true })` vs `PagedSplatsFetcher` 错误/取消包装器）。
3. 分别执行 `.qa/rad-lod/run.cjs`（画质、截图、单连接 8 MiB/s 流式、160 帧 ABBA 渲染性能）、`.qa/rad-lod/shared_stream.cjs`（共享 8 MiB/s 链路及 `pipes → office → pipes` 切换校验）与 `.qa/rad-lod/p0_memory_check.cjs`（404/503/损坏/取消隔离与分页内存生命周期）。
