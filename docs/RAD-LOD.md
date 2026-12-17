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

## 接入门槛与未验证事项

1. **分页池显存预算**：`SparkRenderer` 桌面默认 `maxPagedSplats` 为 `16,777,216`（256 页），会预先分配超 1 GiB 的 `DataArrayTexture` 数组；本实验显式将其限制为 `1,048,576`（16 页，覆盖 38 万 / 29.5 万点仍有余量）。若将来接入，必须按场景上限控制该参数并实测进程/GPU 内存峰值。
2. **失败重试与取消边界**：`SplatPager` 在分块请求异常时会执行 `250–750 ms` 随机退避重试，且加载完成判据 `settle()` 须同时监测 `lodDirty`、`lodInitQueue`、`pager.isPending()` 与 `paged.numSplats > 0`。目前尚未覆盖 404/断网取消、损坏 `.radc` 拒绝及真实浏览器磁盘缓存下的切回验证，暂不替换默认 PLY 资产与查看器。
3. **跨后端与移动端**：未测 WebGPU、原生 Metal、CUDA、移动浏览器及大于 `lodSplatCount`（>250 万点）时的 LoD 抽稀画质。

## 复现步骤

1. 使用 `.qa/wasm-build` 固定 Spark `ffe210dc` 工具链编译 `build-lod --no-default-features --locked`，分别对 `public/scenes/{pipes,office}/gaussians.ply` 执行 `--gsplat --quality --rad-chunked`。
2. 从 `cf46c6f` 提取隔离站点至 `.qa/rad-lod/site`，在副本中为 `SparkRenderer` 开启 `enableLod: true, pagedExtSplats: true, maxPagedSplats: 1048576`，为 `SplatMesh` 传入 `{ url, paged: true, enableLod: true }` 并在 `settle()` 中等待分页器空闲。
3. 分别执行 `.qa/rad-lod/run.cjs`（画质、截图、单连接 8 MiB/s 流式、160 帧 ABBA 渲染性能）与 `.qa/rad-lod/shared_stream.cjs`（共享 8 MiB/s 链路及 `pipes → office → pipes` 切换校验）。
