# 更新日志

## 2027-01-02 · 优化留出画质 SSIM 计算的缓存局部性与内存分配

- 定位并消除 [`quality()`](src/metrics.ts) 在浏览器画质评测时的整幅类型数组分配与 GC 停顿：将每通道分配 15 张整幅 `Float64Array`（3 通道 45 张，`768 / 1024 px` 单次约 `135.0 / 240.1 MiB`）改为按行流式扫描 + 11 行环形复用缓冲（`1024 px` 仅 `475.7 KiB`，≤2 MiB 模块级缓冲复用）并合并对称高斯权重，[优化对比报告](docs/QUALITY-METRICS.md) · [原始基准 JSON](docs/benchmarks/metrics-ssim-2027-01-02.json)。
- Chromium 156（Apple M5，`768 / 1024 px` 串行 ABBA，`pipes` 与 `office` 各 6 视角×双后端）实测验证：JS 堆峰值由 `323.74–513.10 MiB` 稳降至 **`121.33–135.92 MiB`**；`pipes` 与 `office` 评测冷/热总耗时分别缩短 **−27.8%~−72.9%**（`pipes 768` `753.3→395.7 ms`，`office 768` `1,954.4→529.4 ms`），并消除 `office 1024 px` 热跑 **13,372.4 → 1,473.5 ms（−89.0%）**的 V8 GC 卡顿；48 组视角输出 PSNR/MAE 零差、SSIM 最大误差 `≤ 5.77e-15`（本优化不改变 WebGL2 渲染帧率）。
- 同步补充 [`tests/metrics.test.ts`](tests/metrics.test.ts) 与朴素二维 11×11 SSIM 参考实现的跨奇偶尺寸及复用一致性回归测试，`npm test` 与 `npm run build` 全部通过。
- 核对跨年上游提交与论文：[Gaussian Splat Lite v2.0.1（`ab8d115`）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v2.0.1)（Apache-2.0，按需排序与混色修复）、[Brush PR #592（`edc7b67`）](https://github.com/ArthurBrussee/brush/commit/edc7b67)（修复 Mip-Splatting 3D 滤波下界重复烘焙）与 [LMnOP（`arXiv:2611.30102`）](https://arxiv.org/abs/2611.30102)（闭式 Leave-Many-Out 剪枝参考），均暂不改动历史默认场景资产。

## 2026-12-30 · 完成 Spark `v2.5.0`（`6af54f0`）隔离对照并保持 `2.4.0` 依赖

- 在隔离双构建环境对 `@sparkjsdev/spark@2.4.0`（当前 npm 最新）与 [Spark v2.5.0（`6af54f0`，MIT）](https://github.com/sparkjsdev/spark/releases/tag/v2.5.0) 执行同条件 ABBA 对照（Apple M5 Chromium 156 WebGL2，`768 px`，`three@0.180.0`）：[版本对照报告](docs/SPARK-2.5.md) · [原始基准 JSON](docs/benchmarks/spark-2.5.0-2026-12-30.json)。
- 验证 `2.5.0` 在非默认路径的真实收益：`zrip`（[PR #513](https://github.com/sparkjsdev/spark/pull/513)）与 SPZ v4 流式解码（[PR #524](https://github.com/sparkjsdev/spark/pull/524)）使 `pipes-v4.spz` / `office-v4.spz` 本地初始化分别缩短 **−33.9% / −30.8%**（`262.6→173.6 ms` / `192.9→133.4 ms`）、`8 MiB/s` 流式加载缩短 **−10.5% / −12.9%**（`1,746.1→1,563.0 ms` / `1,325.0→1,153.7 ms`），画布像素零差；切小场景调用 `spark.trimAccumulators()`（[PR #505](https://github.com/sparkjsdev/spark/pull/505)）将累加器容量由 `301,056` 缩至 **`233,472`（−22.45%，纹理 14→12）** 且留出 PSNR 无损（`18.9534 dB`）。
- 实测默认 `.ply.gz` 与 `RAD-Paged` 帧耗时持平且保持 `2.4.0`：静态 160 帧 GPU（`6.04 vs 6.18 ms`、`5.22 vs 5.03 ms`）、90 帧运动 GPU（`office 5.05 vs 4.76 ms`）与 RAD 8 MiB/s 就绪/运动（`2,522 ms`、`12.08 vs 12.72 ms`）均在波动内持平；核实 `three@0.180.0` 未提供 `renderer.state.pixelStorei` 使 [PR #528](https://github.com/sparkjsdev/spark/commit/ffb10ba) 回退 `gl`，主包增加 `+40.70 kB`，因此不作强行静态替代；未测 WebGPU、原生 Metal、CUDA、移动端及 SOG v3。
- 核对上游仓库与文献：[Gaussian Splat Lite（`6d5801d`）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/6d5801d) 更新 3D Tiles 示例插件至 `0.3.2`；[CRP-GS（`arXiv:2609.23005`）](https://arxiv.org/abs/2609.23005) 基于对应层次先验与共享哈希聚合压缩锚点 3DGS，暂仅作 P3 研究参考。

## 2026-12-29 · RAD 流式就绪后物化为连续 `ExtSplats`（兼得流式首帧与运动低耗时）

- 在 `619e5f6` 隔离原型定位 RAD 分页运动 GPU 偏高原因（[`SparkRenderer.updateInternal`](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/SparkRenderer.ts) 在每次相机移动时经 `dynoIndices` 与 6 张分页纹理重构 `SplatAccumulator`），并验证“RAD 流式加载 → 全块集齐后原地拷贝为连续 `ExtSplats` 并释放 `SplatPager`”方案。[物化对照报告](docs/RAD-LOD.md#rad-流式就绪后物化为连续-extsplats-对照2026-12-29)
- 8 MiB/s 共享限速流式与完整性验证：`pipes` 仍在 **658.8 ms** 呈现首批 54,735 个高斯，全块集齐后展开全部叶节点（300,000 / 231,428 点）并拷贝物化耗时 184.5–215.4 ms，两场景整体就绪 **2,613.3 / 1,948.5 ms**（JS 堆降至 `100.44 / 114.28 MiB`）；768/1024 px 留出画质保持 **16.3708 / 19.9962 dB**，相对 `PLY` 的正面与 **180° 背面**画布 PSNR 分别达 **50.43 / 51.73 dB**（`pipes`）与 **50.30 / 64.63 dB**（`office`，背面 `0.000% > 4/255`），往返 `pipes → office → pipes` 静止复测像素零误差（99.99 dB，`maxDiff = 0`）。
- 768 px 90 帧固定运动相机路径 ABBA 对照（120 Hz rAF，`mpr=4096`）：相对动态 `RAD-Paged`，`RAD→ExtSplats` 将运动 GPU 中位由 `10.71 / 9.61` 与 `8.87 / 8.95 ms` 降至 **5.675 / 5.599 ms（−44.5%）**与 **5.029 / 4.974 ms（−43.8%）**，GPU P95 由 `16.04 / 14.73` 与 `10.50 / 13.01 ms` 降至 **7.858 / 6.443 ms（−53.5%）**与 **5.666 / 5.634 ms（−51.9%）**，第 45 帧滞后归零；叠合 `maxStdDev = √6` 后进一步降至 **4.859 / 4.283 ms**。本方案限可全量驻留显存的场景，未测 WebGPU、原生 Metal、CUDA 与移动端。
- 核对近期 `cs.GR` 论文：[AMPS（`arXiv:2612.40857`）](https://arxiv.org/abs/2612.40857) 的自适应多图元单遍光栅与 [Painter's GS（`arXiv:2612.37777`）](https://arxiv.org/abs/2612.37777) 的多层图像空间残差合成均依赖定制训练与光栅路径，暂作研究参考。

## 2026-12-28 · RAD 分页 LoD 参数迁移、90 帧固定相机路径对照与 LoD 冻结负面结论

- 在 `ea448bd` 隔离原型验证 RAD 分页 LoD（`guarded=1, maxPagedSplats=524288, settleMode=dirty`）与静止 PLY 的一致性：放宽 `maxPixelRadius = 4096` 同样恢复 `office` 768 / 1024 px 留出 PSNR（**+1.043 / +1.588 dB**），叠加 `maxStdDev = √6` 后两场景 768 px 凉机 GPU 分别降至 **4.628 / 4.621 ms（−12.5%）**与 **4.307 / 4.320 ms（−12.8%）**；设 `lodSplatCount = 150,000` 可将活动高斯减半（28.9 万/22.6 万 → 15 万），768 / 1024 px 静态 PSNR 仅降 0.010–0.013 dB。[RAD 路径对照报告](docs/RAD-LOD.md#rad-分页-lod-参数边界与-90-帧固定相机路径2026-12-28)
- 首次运行 768 px **90 帧固定运动相机路径**（偏航/推拉/复合弧线，120 Hz rAF）：静态下与 PLY 相当的 RAD LoD（`√8`）在连续运动期因每次位移触发 `traverseLodTrees`（44.6–49.1 ms）与分页更新，GPU 中位耗反而高于 PLY **+58.8% / +72.3%**（`9.122 / 8.682 ms` vs `5.744 / 5.038 ms`），`office` 推拉第 45 帧实时滞后达 17.91%（39.90 dB，结算态仍 50.20 dB）。[原始基准 JSON](docs/benchmarks/rad-p2-path-2026-12-28.json)
- 验证两项 RAD 运动策略对照：首载就绪后关闭 `enableDriveLod = false`（负面结论）虽把第 45 帧滞后归零，却使分页纹理间接寻址逐帧 98.9% 触发排序与回读，运动 GPU 反升至 **14.87–15.06 / 12.39–12.44 ms（+46%~+59%，`pipes` 掉至 95.6 FPS）**；而 `lodSplatCount = 150,000 + √6` 将 RAD 运动 GPU 压至 **6.402 / 6.140 ms**（P95 **7.434 / 6.663 ms** 低于 PLY），代价是前景轻微粗化（结算 vs PLY 40.82 dB、5.01% > 4/255）。本次未测 WebGPU、原生 Metal、CUDA 与移动端。
- 核对上游与论文：[Gaussian Splat Lite（`ce015f0` / `4828feb`）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/4828feb) 优化 RAD/SOG 构建期树内存，[LODGE（`arXiv:2505.23158`）](https://arxiv.org/abs/2505.23158) 与 [WebSplatter（`arXiv:2602.03207`）](https://arxiv.org/abs/2602.03207) 分别面向分层平滑与 WebGPU 剔除，均暂作研究参考。

## 2026-12-26 · P2 缩放一致性（`maxPixelRadius`）与抗锯齿核对照、Spark `v2.5.0` 跟踪

- 复现并验证 Spark 2.4.0/2.5.0 默认 `maxPixelRadius = 512` 导致大高斯随分辨率升高被截断的缩放一致性缺陷（Apple M5 Chromium 156 WebGL2）：将 `maxPixelRadius` 放宽至 `4096` 后，`office` 在 768 / 1024 px 留出 PSNR/SSIM 分别由 `18.9534 / 0.8390` 与 `18.3459 / 0.8325` 恢复至 **19.9947 / 0.8522（+1.041 dB，71.01% 像素变化 > 4/255）** 与 **19.9307 / 0.8549（+1.585 dB，81.39% 像素变化 > 4/255）**，`pipes` 亦由 `16.2689 / 16.0441 dB` 升至 **16.3685 / 16.3008 dB**（+0.100 / +0.257 dB）。[缩放与抗锯齿报告](docs/SCALE-ANTIALIAS.md)
- 在 15 秒冷却间隔的凉机 768 px ABBA 对照下（119.9–120.2 FPS，Mesh 对照 0.37–0.77 ms），放宽 `maxPixelRadius = 4096` 的稳态 GPU 开销极小：`office` 由 `4.667 / 4.753 ms` 增至 `4.876 / 4.957 ms`（+4.4%），`pipes` 由 `5.431 / 5.359 ms` 增至 `5.450 / 5.462 ms`（+1.1%）；若叠加候选 `maxStdDev = √6`，`office` GPU 降至 **4.325 / 4.364 ms**（较 `4096, √8` 降 12.6%）并保持 **19.9767 dB / 0.8519 SSIM**。[原始基准 JSON](docs/benchmarks/p2-scale-antialias-2026-12-26.json)
- 在无裁剪（`mpr = 4096`）下对比抗锯齿核（匹配 [Brush `compensate_cov2d`](https://github.com/ArthurBrussee/brush/blob/main/crates/brush-render/src/kernels/helpers.rs#L169-L182)）：`blurAmount = 0.1`（Mip 核）使 256/512 px 相对 4× SSAA 一致性分别达到 **45.18 / 47.85 dB**（`pipes`）与 **44.78 / 45.75 dB**（`office`），偏差像素较默认 `blurAmount = 0.3` 减少约 5–11 倍；无衰减 `preBlurAmount = 0.3, blurAmount = 0` 虽提高 768/1024 px SSIM，但低分辨率膨胀严重（24.45–28.82 dB），不予采用。本次仅覆盖桌面 PLY 静态/降尺度视角，未测 RAD LoD、WebGPU 与移动端高 DPR。
- 核对上游发布与论文：[Spark v2.5.0（`f26e845`）](https://github.com/sparkjsdev/spark/releases/tag/v2.5.0)（npm 仍为 `2.4.0`）未修改着色器模糊与半径上限；跟踪 [AAA-Gaussians（`arXiv:2504.12811`）](https://arxiv.org/abs/2504.12811)（非商业许可 CUDA 实现）与 [AA-Splat（`arXiv:2603.29394`）](https://arxiv.org/abs/2603.29394)（源码页 404）均暂不直接合入主干。

## 2026-12-25 · P2 渲染过绘与剔除/SH 消融对照（`maxStdDev = √6` 降耗 13%–24%）

- 围绕 Spark 2.4.0 [`splatVertex.glsl`](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/shaders/splatVertex.glsl) 在隔离原型执行 P2 稳态绘制消融对照（Apple M5 Chromium 156 WebGL2，160 帧 AB/BA GPU 计时与 768 px 留出画质）：将 `maxStdDev` 由默认 `√8` 缩至 `√6`（减少 25% 四边形面积）在凉机阶段使管道房与办公室 GPU 绘制中位耗时分别由 5.387 / 4.701 ms 降至 **4.576 / 4.092 ms**（降低 15.1% / 13.0%），热降频 ABBA 区间在 Mesh 对照恒定下使办公室由 19.181 / 18.716 ms 降至 **14.408 / 14.313 ms**（降低 24.2%，帧率由 105.2–108.4 升至 118.3–119.3 FPS）。[详细消融与截图报告](docs/MAX-STDDEV.md)
- 画质与一致性边界：`pipes` 下 `√6` 相对 `√8` 标定/漫游画布 PSNR 达 50.07–50.25 dB（仅 0.23% 像素差 > 4/255，留出 PSNR/SSIM `16.2941 / 0.7310` vs `16.2689 / 0.7309`）；`office` 稀疏墙角低不透明度尾部收敛使 10.61%–13.14% 像素变化 > 4/255（留出 PSNR/SSIM 由 `18.9534 / 0.8390` 升至 `19.1718 / 0.8421`），暂作为已验证候选留档，不强行覆盖默认参数。[原始基准 JSON](docs/benchmarks/p2-render-stddev-2026-12-25.json)
- 同期排除多组无收益或掉质候选：`clipXY = 1.15` 与 `minAlpha = 2/255, 4/255` 导致留出 PSNR 下降 0.28–2.24 dB；`extSplats = 0`、`minPixelRadius = 0.75` 与 `maxSh = 1/0` 对 160 帧稳态 GPU 绘制无加速；连续压测下亦实测标注了热降频漂移区间，未测 WebGPU、原生 Metal、CUDA 与移动端。
- 核对上游仓库与论文：[Spark PR #538（`610ec48`）](https://github.com/sparkjsdev/spark/commit/610ec48) 修复 `SparkRenderer.ownsTimer` 取反问题；[Compact Neural Appearance Models（`arXiv:2609.05255`）](https://arxiv.org/abs/2609.05255) 提出用 8 维隐码与共享小 MLP 替代 SH3 并附 WebGL 原型参考，当前保留 SH3 默认训练产物。

## 2026-12-24 · 完成 Spark `float16` 排序精度 ABBA 对照（未采用）

- 在隔离原型中接入 Spark 提交 [`ddfa643`](https://github.com/sparkjsdev/spark/commit/ddfa6430da142f7c030c7e929fc0a21b251cc538)（MIT），对 12-23 合入的 [PR #510（`f65261f`）](https://github.com/sparkjsdev/spark/commit/f65261f) `sortPrecision: 16`（`float16` 单遍计数排序）与默认 `32`（`float32` 双遍基数排序）执行 `32 → 16 → 16 → 32` 串行 ABBA 对照。[详细实验报告](docs/SORT-PRECISION.md)
- 在 Apple M5 Chromium 156 WebGL2 24 步漫游测试中，`sortPrecision: 16` 仅将 WASM Worker 排序由 1.2–1.9 ms 缩至 0.3–0.6 ms，而 GPU PBO `readbackDepth` 仍占 4.9–5.5 ms（PLY）/ 9.4–10.1 ms（RAD），单步总排序仅缩短 ~1 ms（PLY 7.5–8.4 → 6.7–7.1 ms），160 帧稳态 GPU 绘制无变化（5.43 vs 5.40 ms、4.75 vs 4.77 ms）。[原始基准 JSON](docs/benchmarks/sort-precision-2026-12-24.json)
- 另一方面，`float16` 深度量化导致两个场景的留出画质退化（PLY 平均 PSNR/SSIM 由 `16.27 / 0.7309` 降至 `16.10 / 0.7178`、由 `18.95 / 0.8390` 降至 `18.70 / 0.8273`；RAD SSIM 亦降 0.0094 / 0.0097），且漫游视角下 14.8%–36.4% 像素与 `float32` 偏差超过 4/255（最大通道差 102–169），因此不采用半精度排序并保持默认 `float32`。
- 核对上游提交与论文：[Spark PR #529（`6dffe75`）](https://github.com/sparkjsdev/spark/commit/6dffe75) 修正了偏移数组视图在 `getSplatFileType` 中的魔数读取；[Visionary（`arXiv:2512.08478`）](https://arxiv.org/abs/2512.08478) 与 [arXiv:2505.18764](https://arxiv.org/abs/2505.18764) 分别涉及 WebGPU 计算排序与硬件光栅 16 位混合精度目标，均未在当前 WebGL2 路径验证。

## 2026-12-23 · 定位并消除 RAD 流式 `settle()` 与 `readbackDepth` GPU 队列争用

- 复现并隔离了 Spark RAD 流式就绪拖长的原因：原 `settle()` 在 `settleFrames` 每帧（60/120 Hz）无条件调用 `render("gaussian")`，与 `SparkRenderer.readbackDepth` 内的 `THREE.WebGLRenderer.readRenderTargetPixelsAsync`（`gl.fenceSync` + 4 ms 轮询）争用 Metal/ANGLE 队列；ABBA 串行对照下 `pipes`/`office` 单次回读峰值达 376–446 ms（累计 744–1,142 ms），在队列积压深时可达 1.35–1.73 秒。[争用分析与 ABBA 报告](docs/RAD-LOD.md#流式阶段-settle-渲染与-gpu-深度回读争用消除2026-12-23)
- 在隔离原型中将 `settle()` 改为仅首帧或 `spark.dirty === true` 时重绘、其余帧通过 `spark.updateInternal({ autoUpdate: true })` 驱动 LoD 与排序：8 MiB/s 下绘制次数由 244–305 次降至 23–26 次（−90% ~ −92%），单次最大回读缩至 28–39 ms（累计降至 140–184 ms，缩短 81%–86%），`pipes` / `office` 整体就绪分别由 2,651–2,657 / 2,229–2,239 ms 降至 **2,438 / 1,854–1,862 ms**（−8.1% / −16.8%），且缓存往返四步同样全部提速（`2,721→2,446 ms` / `2,450→1,719 ms` / `443→368 ms` / `422→394 ms`）。[原始基准 JSON](docs/benchmarks/rad-lod-settle-2026-12-23.json)
- 核对画质与局限：改动前后两侧最终画布 SHA-256 及 6 个留出视角 PSNR/SSIM 完全一致（`16.27 dB / 0.7310`、`18.95 dB / 0.8391`）；单文件 PLY 仅在解码后执行 1 次 5–10 ms 回读，无明显加速（`491 vs 494 ms`、`461 vs 470 ms`），且未测 WebGPU、原生 Metal、CUDA 与移动端，暂不修改主干页面与默认资产。
- 核对上游仓库与论文：[Gaussian Splat Lite v2.0.0](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v2.0.0)（Apache-2.0，Three.js r188、WebGL2 按需排序截图及 GPU 绘制计时）、[Spark PR #528（`ffb10ba`）](https://github.com/sparkjsdev/spark/commit/ffb10ba) 及 [Gaussian Stippling](https://arxiv.org/abs/2609.38488)（arXiv 非独占许可）。

## 2026-12-21 · 验证 Spark RAD 分块的 Chromium 缓存复用与跨进程重启

- 在隔离原型中使用 `Cache-Control: public, max-age=600`、`ETag` 与 `Accept-Ranges: bytes` 完成 Chromium 156 临时上下文 ABBA 对照：两场景 RAD 合计 31.27 MB（全部 13 个文件 `≤ 3.19 MB`）完整落入 50 MiB 内存缓存，往返 `pipes → office → pipes → office` 时包括 `206 Partial Content` 根 `.rad` 在内全部命中缓存（**0 B / 0 请求**，CDP 与 Resource Timing 均为 7/7 + 6/6 命中），而同条件 PLY 每次切回仍重传 64.84 / 49.05 MB。[详细缓存对照](docs/RAD-LOD.md#浏览器-http-缓存与跨进程重启复用2026-12-21)
- 在共享 8 MiB/s 链路下，临时上下文切回 `pipes` 与 `office` 的就绪时间由 PLY 的 8,001 / 6,117 ms 降至 RAD 的 **540 / 523 ms**（降低 93.3% / 91.5%）；持久化配置关闭浏览器并重启新进程后，两场景同样 0 字节重传（802 / 584 ms 就绪），切回与重启前后两侧画布 SHA-256 逐像素一致。[原始基准 JSON](docs/benchmarks/rad-lod-cache-2026-12-21.json)
- 记录局限与新观测：本机零网络时延下 RAD 切回总耗时（461–574 / 434–441 ms）不低于 PLY（455–472 / 427–431 ms），且 8 MiB/s 首次进入 `pipes` 时虽 ~2.38 秒下载完 6 块 `.radc`，但 `settle()` 持续逐帧渲染期间 `SparkRenderer.sorting` 延续至 3.96–4.53 秒，列为下一步排查项；公网 CDN、缓存过期 `304`、WebGPU、原生 Metal、CUDA 与移动端均未测，暂不改动默认站点或资产。
- 核对上游实现：[Spark PR #517（`99c8cfa`）](https://github.com/sparkjsdev/spark/commit/99c8cfa) 说明 `sortRadial` 变更在下一次排序生效并在编辑器切换时显式调用 `spark.update`；[Chromium 156 `http_cache_transaction.cc`](https://github.com/chromium/chromium/blob/156.0.8078.4/net/http/http_cache_transaction.cc#L371-L386) 的部分响应缓存路径与本次 `206` 根索引命中表现一致。

## 2026-12-18 · 验证 Spark RAD 分页错误隔离与分页池内存边界

- 在隔离原型中复现并修复 Spark 2.4.0 `SplatPager` 的分块故障/取消卡死：基线面对 `pipes-lod.rad` 404、分块 503 与损坏 `.radc` 均需 15.15–15.16 秒等待 `settleFrames` 超时（期间反复重试 29–30 次，且 404 失败后 3 秒仍继续退避告警）；接入外部 `AbortSignal` 联动的 `PagedSplatsFetcher`、`fetchDecodeChunk` 报错传播与 `pager.removeSplats()` 后，三类故障分别在 148 / 273 / 253 ms 内报错停止，重新加载恢复由 8.24–8.25 秒缩短至 0.48–0.51 秒。[错误与内存对照报告](docs/RAD-LOD.md#分块错误隔离加载中止与分页内存验证2026-12-18)
- 验证限速 1 MiB/s 下点击取消及途中切至 `office`：两种路径均立即中止管道房未完成 HTTP 分块流；清理 `SplatPager` 队列后取消 2.5 秒状态完全归零（基线仍滞留 `isFetching = true`），切换后正常结算 231,428 个高斯且无报错。[原始基准 JSON](docs/benchmarks/rad-lod-p0-memory-2026-12-18.json)
- 实测开启 `pagedExtSplats: true` 与 SH3 时，6 张 `DataArrayTexture` 按 96 字节/点预先分配 CPU 后备缓冲：Spark 默认 `maxPagedSplats`（`16,777,216` / 256 页）占用 `1,536 MiB`（`pipes` 初载 JS 堆达 `1,590.55 MiB`），限制为 `1,048,576` / `524,288` 后后备缓冲分别降至 `96 / 48 MiB`（降低 93.75% / 96.88%），在 8 页紧边界往返 `pipes → office → pipes` 仍保持画布 SHA-256 完全一致，`viewer.dispose()` 均触发全部分页纹理与索引纹理 `dispose`（物理 VRAM 回收及真实磁盘缓存仍待后续验证）。
- 核对上游仓库与论文：[Spark PR #524（`fb6c0bc`）](https://github.com/sparkjsdev/spark/commit/fb6c0bc) 将 SPZ v4 解码改为最多 1 MiB 切片的 `zrip` 流式解码，以及虚页换入论文 [arXiv:2506.19415](https://arxiv.org/abs/2506.19415)（CC BY-NC-ND 4.0）与外存 LoD 论文 [arXiv:2507.01110](https://arxiv.org/abs/2507.01110)（CC BY-NC-ND 4.0）；上述仅作技术参考，暂未修改默认站点代码或资产。

## 2026-12-17 · 验证 Spark RAD 分页 LoD 的体积、首帧与画质

- 使用固定版 Spark 2.4.0 `build-lod --gsplat --quality --rad-chunked` 生成 pipes 与 office 的单流分块 LoD（`F16` 不透明度 + `F32` 坐标 + 8 位 SH）：总传输字节分别从 64.84 / 49.05 MB 降至 18.03 / 13.25 MB（减少 72.2% / 73.0%），全部分块控制在 1.46–3.19 MB。[详细实验报告](docs/RAD-LOD.md)
- 在共享 8 MiB/s 总带宽、Chromium 156 WebGL2 隔离构建下，RAD 分页在 0.61–0.63 秒渲染首批约 5.4 万点，并在 2.68 / 2.24 秒稳定全部分块（对比 PLY 为 8.13 / 6.25 秒），无双文件重复传输开销；默认 `maxPagedSplats` 需显式下调以防 256 页纹理数组过度预分配。[原始样本](docs/benchmarks/rad-lod-2026-12-17.json)
- 6 个留出视角平均 PSNR（16.2704 / 18.9533 dB）与 PLY（16.2689 / 18.9534 dB）几乎一致，标定与漫游画布差值约 50 dB；160 帧 ABBA 稳态 GPU 中位耗时为 5.18–5.19 / 4.60–4.61 ms（PLY 为 5.27–5.28 / 4.63–4.64 ms）。因尚待补齐分块 404/断连取消与峰值内存验证，暂不替换默认资产。
- 核对 12-16 上游提交：[Spark SPZ v4 换用 zrip 解码](https://github.com/sparkjsdev/spark/commit/de2bebb66c6c294a051b49d6d598594ef37d26d4)、[`trimAccumulators` 显存回收](https://github.com/sparkjsdev/spark/commit/8bfd00dfe1ab0d8137cdab3fe86d3904f026825c)、[二阶 SH 步长与 LoD 缩放修复](https://github.com/sparkjsdev/spark/commit/d727a9dd677667885b492c54a737a2e46c5c9c80)及 [SplatTransform SOG 位置舍入](https://github.com/playcanvas/splat-transform/commit/f880c5c18bb10cc8dadbf2947d62ba9c40a3a6d9)。

## 2026-12-16 · 验证后台接替完整模型与持续浏览预览

- 在 8 MiB/s 受控传输与隔离构建下验证局部合并预览的后台原地接替：管道房与办公室分别在 0.746–0.764 秒和 0.772–0.789 秒进入可自由查看的 18,000 高斯预览，且 Mesh 仅请求和解析一次（之前整页重载为两次）。[对比报告与截图](docs/PLY-PREVIEW.md#后台完整模型接替与持续浏览对照2026-12-16)
- 后台下载完整版期间执行拖动漫游，每 50 ms 采样均录得 0 次画布隐藏（`blankSamples = 0`），完整版在原地保持同一观察机位接替；接替途中切换场景也在传输 3.67 MB 后提前关闭旧下载。[原始样本](docs/benchmarks/ply-preview-handoff-2026-12-16.json)
- 接替后的 6 个留出视角 PSNR/SSIM/MAE 及标定/漫游画布摘要均与直接加载完全一致；但因预览与完整 PLY 不共享字节，完整模型就绪仍比直接加载（8.11–8.14 / 6.25 秒）晚 0.55–0.59 秒（8.68–8.71 / 6.80–6.81 秒），暂不改动默认页面与资产。
- 核对 [GSStream](https://arxiv.org/abs/2603.09718)、[SplatStream](https://arxiv.org/abs/2607.25971)、[StreamSplat](https://arxiv.org/abs/2608.01659) 与 [Spark 分页源码](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/PagedSplats.ts#L149-L235)：消除双文件额外传输需依赖单流或前缀共享编码；当日各上游参考仓库均无新提交。

## 2026-12-15 · 4 MiB 局部高斯合并优于全局选点

- 在相同 18,000 个高斯与 ≤ 4 MiB gzip PLY 预算下，用 SplatTransform v3.13.1 均匀矩匹配合并替代全局选点，两处室内场景的平均 PSNR 由 13.49 / 15.57 dB 升至 15.63 / 19.11 dB（分别提升 2.14 / 3.54 dB），平均 SSIM 升至 0.7087 / 0.8349。[逐视角画质与漫游对照](docs/PLY-PREVIEW.md#局部高斯合并对照2026-12-15)
- 均匀合并保留了管线、阀门、显示器与桌椅轮廓，且在两场景中均优于误差自适应合并（15.58 / 18.65 dB）；但管道房较完整 30 万高斯仍低 0.64 dB（SSIM 低 0.0222），近景文字与颗粒略柔，且受 Spark 2.4.0 限制需将超过 1 的线性不透明度截断为 logit，暂不替换默认模型。
- 在 Apple M5 WebGL2 固定机位 160 帧 AB/BA 串行评测中，18,000 高斯均匀合并将稳态 GPU 绘制中位耗时由 5.59–5.60 ms 降至 3.51–3.64 ms（管道房）、由 4.71–4.74 ms 降至 2.47–2.49 ms（办公室），初始化由 136–142 ms / 111–114 ms 降至 23 ms / 32–34 ms。[原始样本](docs/benchmarks/ply-preview-merge-2026-12-15.json)
- 核对 [SplatTransform v3.13.1](https://github.com/playcanvas/splat-transform/releases/tag/v3.13.1)、[Spark SOG v3 支持](https://github.com/sparkjsdev/spark/commit/7703c46720ba51a17463419c727dc955c404b160)、[Brush 瓦片求交优化](https://github.com/ArthurBrussee/brush/commit/94ee1d8fdf540fcb2eae984ac993d9699cf6594b)与 [Speedy-Splat](https://arxiv.org/abs/2412.00578)、[Coreset 剪枝](https://arxiv.org/abs/2607.02721)及[无相机剪枝论文](https://arxiv.org/abs/2603.21933)；下一步验证不隐藏预览、不重解析 Mesh 的后台完整模型接替流程。

## 2026-12-09 · 实测 4 MiB 高斯预览的等待时间与画质

- 在本机 8 MiB/s 高斯传输限速下，两处场景的首张预览在 0.745–0.801 秒可见。随后载入完整模型，两组对照中最终就绪均比直接加载晚 0.54–0.70 秒。[逐次计时](docs/benchmarks/ply-preview-4m-2026-12-09.json)
- 仅保留面积与不透明度权重最高的 18,000 个高斯，管道房和办公室的平均 PSNR 分别下降 2.78、3.38 dB，管线和桌椅轮廓变糊。保留现有默认模型。[同视角与漫游对照](docs/PLY-PREVIEW.md#画质代价)
- 切回完整版后，六个留出视角的评分及两处场景的画布摘要均匹配直接加载。后续可在相同字节预算下测试局部合并。[SplatTransform 源码](https://github.com/playcanvas/splat-transform/blob/v3.13.1/src/lib/decimate/moment-match.ts) · [SafeguardGS 论文](https://arxiv.org/abs/2405.17793)

## 2026-12-08 · 4 MiB 分块未减少场景切回流量

- 在本机 Chromium 临时会话中，两组场景往返共发出 56 个切回请求，高斯分块全部重传。立即重读办公室末块则两次都命中缓存。[逐次记录](docs/benchmarks/ply-chunk-cache-2026-12-08.json)
- 管道房切回的双模型就绪时间从整文件的 402–420 ms 变为串行分块的 469–479 ms，办公室从 364–366 ms 变为 431–433 ms。每个条件各两次，公网未测。保留整文件。[实验方法](docs/LOAD-TIMING.md#4-mib-分块与临时缓存)
- 六个留出视角的 PSNR、SSIM 及两场景拖动后的双栏画面均匹配。下一项候选是能独立显示的首批数据。[Spark 分页解码](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/PagedSplats.ts#L190-L235) · [LapisGS 论文](https://arxiv.org/html/2408.14823v2)

## 2026-12-07 · 线上场景切换与浏览器缓存

- 在 GitHub Pages 实测，临时 Chromium 上下文切回管道房和办公室时分别重传 64.84 MB 和 49.05 MB 高斯文件。两次切回的清单与 Mesh 均命中缓存。[缓存实现](https://github.com/chromium/chromium/blob/156.0.8078.4/net/disk_cache/memory/mem_backend_impl.cc#L117-L119)
- 持久化配置切回两场景均复用磁盘缓存，双视图分别在 0.454 秒和 0.388 秒可见。重启同一配置后也命中缓存。[分段计时与复现](docs/LOAD-TIMING.md#github-pages-实际传输与切回场景)
- 10 次加载的标定视角截图共核对 20 处模型区域，均匹配本地基线。每个条件各一次，带宽与 CDN 未控制。[原始样本](docs/benchmarks/pages-cache-2026-12-07.json) · [渐进显示时间研究](https://arxiv.org/html/2611.32628v1)

## 2026-12-07 · 原始 PLY 的 gzip 编码器对照

- 用 libdeflate 1.27 级别 12 重新压缩相同 PLY，管道房减少 149,073 字节（0.23%），办公室减少 126,726 字节（0.26%）。两份发布文件继续使用现有编码。[编码实现](https://github.com/ebiggers/libdeflate/blob/v1.27/lib/deflate_compress.c#L4290-L4322)
- 在 Chromium 中从内存读取到完整 PLY，管道房中位数由 170.25 变为 165.95 ms，办公室由 144.85 变为 134.20 ms。线上下载和双模型首帧仍待测量。[原始样本](docs/benchmarks/ply-gzip-encoder-2026-12-07.json)
- 28 次浏览器展开的 PLY 摘要均与原文件一致，6 个留出视角的双模型评分、4 张同视角截图和 4 份漫游画面摘要全部匹配。[复现方法](docs/PLY-SHUFFLE.md#只替换-gzip-编码器) · [渐进接收评测论文](https://arxiv.org/html/2611.32628v1)

## 2026-12-04 · 加载前核对场景清单

- 修复选中管道房却能显示办公室模型、并导出标记为 `pipes` 的办公室报告的问题。现在清单中的场景 ID 缺失或不符时会提示重试。
- 在桌面评测页和窄屏首页模拟三种异常，每次的 PLY 与 GLB 请求从 2 个降为 0。恢复正确清单后，两场景分别载入 14 和 26 个视角。[验证记录](docs/LOAD-CANCEL.md#清单与所选场景错配2026-12-04)
- 164 项单元测试、5 项浏览器加载回归和生产构建通过。两场景同视角截图、6 个留出视角的双模型评分及漫游像素摘要均匹配基线。[NerfBaselines 论文](https://arxiv.org/abs/2406.17345) · [gsplat 场景选择实现](https://github.com/nerfstudio-project/gsplat/blob/622fbfbbe9516f0645f2b991c11f237e7b1bcd35/examples/download_3dgs_paper_scenes.py#L174-L224)

## 2026-12-03 · WebGL2 启动失败后清理双视图

- 修复启动失败后仍显示“加载模型”、页面没有重试入口的问题。现在两栏显示“未加载”，可点击“刷新页面”重新打开对照。
- 3 个故障用例中，修复前分别残留 0、1、2 个有效上下文，修复后均为 0。解除故障后都能重新载入管道房 14 个视角。自然驱动故障和显存回收量未测。[验证记录](docs/CONTEXT-LOSS.md#webgl2-启动失败2026-12-03)
- 164 项单元测试、6 项运行中上下文丢失回归和生产构建通过。两场景同视角截图、6 个留出视角的双模型评分及漫游像素摘要均与基线一致。[WebSplatter 论文](https://arxiv.org/abs/2602.03207) · [SuperSplat 设备创建实现](https://github.com/playcanvas/supersplat-viewer/blob/v1.44.0/src/index.ts#L153-L172)

## 2026-12-02 · 加载中可直接切换场景

- 首页和评测页都可以在模型下载途中点选另一个场景，省去先点「取消加载」的步骤。
- 管道房与办公室连续往返时，本地服务确认桌面和窄屏共 4 个旧下载在发送 1,024 字节后关闭。未测公网流量或首帧提速。[复现方法](docs/LOAD-CANCEL.md#下载途中直接切换场景2026-12-02)
- 12 项浏览器加载回归、164 项单元测试及生产构建通过。两个方向迟到的旧 Mesh 均已释放，6 个留出视角的双模型评分和 4 份漫游画面像素摘要与基线一致。[SGSS 论文](https://yaoliu-yl.github.io/publications/mmsys25-sgss.pdf) · [作者实现](https://github.com/symmru/SGSS/blob/6c9e5ee421c08f79aec21d4b2703d711851c7295/web_viewer/http2_priority.js#L1099-L1129)

## 2026-12-01 · 验证 PLY 无损字节重排的体积与还原成本

- 比较两种顶点分块。每块 4,096 个顶点时，管道房 gzip 缩小 2.22%，办公室仅缩小 0.11%；每块 256 个时办公室反而增大 0.39%。[实验与原始样本](docs/PLY-SHUFFLE.md)
- 4,096 顶点方案从内存中的 gzip 到完整 PLY，中位耗时分别增加 38.6 / 31.8 ms。保留现有发布格式，线上首帧收益未验证。
- 42 次展开均恢复原始 PLY 摘要。六个留出视角的评分、四张同视角画布和四份拖动后的像素摘要均与原格式一致。方法参考 [TDT 论文](https://arxiv.org/abs/2506.18062)与 [Apache Arrow 字节拆分实现](https://github.com/apache/arrow/blob/apache-arrow-26.0.1/cpp/src/arrow/util/byte_stream_split_internal.cc)。

## 2026-11-30 · 上下文丢失后撤下两侧画面

- 修复单侧 WebGL 上下文丢失后另一侧仍显示旧画面、数量和照片条的问题。加载中遇到故障也会退出“正在加载”，可点击“刷新页面”恢复。[故障前后对照](docs/CONTEXT-LOSS.md#故障后残留的场景内容)
- 桌面评测页与窄屏首页共验证 3 种故障，刷新后均可加载模型。6 项上下文丢失回归和 164 项单元测试通过，类型检查与生产构建通过。
- 6 个留出视角、两种模型的 12 份像素摘要与已有基线一致。浏览器通过扩展触发故障，自然设备重置仍待验证。[WebGL 扩展规范](https://registry.khronos.org/webgl/extensions/WEBGL_lose_context/) · [PlayCanvas 的 SOG 恢复实现](https://github.com/playcanvas/engine/commit/2ffa84bf1e6a096cb7dd0519926aa6bacde0f63f) · [WebSplatter 论文](https://arxiv.org/abs/2602.03207)

## 2026-11-27 · 拒绝与场景不符的 Mesh 响应

- 修复管道房和办公室互换 GLB 后仍显示“加载完成”的问题。解析前核对 GLB 2 文件头、实际字节数和所选场景的清单长度。
- 桌面评测页和窄屏首页各通过 5 个 HTTP 200 故障检查。恢复正确文件后，可重试并取回两个场景的全部视角。[复现与截图](docs/LOAD-CANCEL.md#mesh-响应错配与重试2026-11-27)
- 164 项回归、类型检查和生产构建通过。六个留出视角的评分、四幅拖动画面的像素摘要与基线一致。等长且文件头合法的内容替换仍可能通过。
- 核对 [Khronos GLB 规范](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#binary-gltf-layout)、[Validator 读取器](https://github.com/KhronosGroup/glTF-Validator/blob/40a561dad1bfaee4f1adbcb3d0fb0718fdf6b200/lib/src/glb_reader.dart)及 [WebSplatter 论文](https://arxiv.org/html/2602.03207v1)与[作者实现](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/workers/gltf-worker.ts#L275-L307)。

## 2026-11-26 · 原照片对照等两侧解码完成后显示

- 修复原照片下载失败时将两侧重建画面标为“原照片”的问题。等待期间继续显示模型，失败后可直接重试；切换视角或取消会撤下旧照片。[故障截图与复现](docs/PHOTO-THUMBNAILS.md#原照片对照的加载与失败)
- 在桌面评测页和窄屏首页验证延迟、HTTP 503、损坏 JPEG、重试与迟到响应。两场景成功重试后的照片截图与基线一致，六个留出视角评分、四幅固定拖动后的画面摘要一致。
- 补充单侧解码延迟的[浏览器回归](tests/browser/reference-overlay.ts)，160 项单元回归、类型检查与生产构建通过。显示条件参考 [HTML 图像解码标准](https://html.spec.whatwg.org/multipage/embedded-content.html#dom-img-decode)、[Photo Tourism](https://phototour.cs.washington.edu/Photo_Tourism.pdf) 和 [SuperSplat 解码完成与失败处理](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/src/gsaf/gsaf-player.ts#L132-L186)。

## 2026-11-25 · 照片条按显示尺寸加载

- 全部浏览管道房 14 张、办公室 26 张照片时，导航 JPEG 分别从 2,219,935 B 降到 107,095 B、从 3,296,464 B 降到 165,329 B。首次对照原照片时两侧共用一次下载。[测量方法与截图](docs/PHOTO-THUMBNAILS.md)
- 60 × 42 尺寸下两场景缩略图的平均 SSIM 为 0.9952、0.9956；三倍尺寸下降至 0.9688、0.9755。六个留出视角的模型评分和固定拖动后的画面均与基线一致。[逐图数据](docs/benchmarks/photo-thumbnails-2026-11-25.json)
- 旧清单继续使用原照片作导航图。导航预览与原图分开取材参考了 [Photo Tourism 论文](https://phototour.cs.washington.edu/Photo_Tourism.pdf)与 [SuperSplat Viewer 独立海报实现](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/src/index.html#L85-L96)。

## 2026-11-24 · 切换场景时撤下旧画面

- 修复办公室加载期间仍显示管道房照片、模型数量和评测数据的问题。两侧模型就绪后再显示对应画面。
- 桌面评测页与窄屏首页均通过延迟、HTTP 503、取消和重试检查。办公室恢复 26 张照片，两场景首个留出视角的四份画面摘要与基线一致。[截图与原始记录](docs/LOAD-CANCEL.md)
- 10 个加载取消场景、6 个留出画面和 158 项单元回归通过，严格类型检查与生产构建通过。此次未测加载提速。
- 核对首帧事件与渐进基础层的就绪条件，保留完整双模型的比较口径。[SuperSplat 首帧实现](https://github.com/playcanvas/supersplat-viewer/blob/d8c74450e3d4a1be7d669cc5ac0578114a4d8bc4/src/viewer.ts#L422) · [MoQSplat 论文](https://arxiv.org/html/2609.18624v1#S2)

## 2026-11-09 · 断开 Mesh 纹理的 CPU 源引用

- 修复 Mesh 独占纹理在 `Texture.dispose()` 后仍保留 `texture.source.data` 的问题；显式置空源引用并关闭 ImageBitmap，避免旧场景继续持有已关闭图像或解码数据。
- Chrome 156 / Apple M5 WebGL2 按 `pipes → office → pipes → dispose` 验证：3 组旧模型的 Mesh 源引用均为 0，46 个 ImageBitmap 全部关闭，46 个纹理各释放一次，pipes 回载摘要一致。
- 在既有回归中补充纹理源断开检查；158 项回归、严格类型检查与生产构建通过。该项只证明项目对象边界，不代表浏览器 GC、GPU 回收或性能提升。
- 依据 [Three.js r180 Source](https://github.com/mrdoob/three.js/blob/r180/src/textures/Source.js) 与 [Spark ExtSplats.dispose](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/ExtSplats.ts)核对源数据所有权；继续记录 GSL 1.7.0 共享码本的缓存/纹理分离，未移植其格式。

## 2026-11-08 · 修正资源探针的误通过

- 修复清理后只读取活动模型指针的误通过；保留旧模型、属性与纹理对象，逐项检查数据源、dispose 事件和图像关闭，新增五项边界回归。
- Chrome 156 / Apple M5 WebGL2 实测三组旧属性字段清空、18 个高斯纹理各释放一次、46 个旧 ImageBitmap 关闭；pipes 首个留出视角回载画面一致，158 项回归、严格类型检查与生产构建通过，见[完整原始记录、截图与诊断耗时](docs/LIFECYCLE-MEMORY.md)。
- 更正历史 JS 堆 MiB 单位及 Worker/剩余计数的证据范围；不将对象清理当作显存、进程峰值或性能收益。默认页面、训练划分和模型资产不变。
- 新读 [GSL 1.7.0 共享 SH 码本](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/7774bdd759cff1f77a1ccdf9cbdaaa7782c831a1/src/data/shPalette.js)并复核 [WebSplatter 内存评价原文](https://arxiv.org/html/2602.03207v1#S4.SS5)；记录共享所有权与后端限制，保留独立候选。

## 2026-11-07 · 核对场景切换后的资源边界

- 增加双场景生命周期探针，按 `pipes → office → pipes` 串行加载；旧版仅记录活动指针清零和 pipes 回载摘要，旧对象清理证据已于 11-08 补齐。
- Chrome 156 / Apple M5 WebGL2 中，Three.js `renderer.info.memory` 在 dispose 后仍显示 1 个几何 / 3 个纹理；源码包含 Worker 释放调用，但此探针未观测终止，剩余计数未归因，未添加强制销毁共享状态。
- `performance.memory` 未触发垃圾回收，WASM 解析池和 GPU 驱动分配不可见；原始计数、截图与复现步骤见[生命周期报告](docs/LIFECYCLE-MEMORY.md)，不作显存峰值或整体内存收益结论。
- 复核 [SparkRenderer.dispose](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts#L693)、[Three.js renderer.dispose](https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js#L980)及 Spark 2.0 的 [RAD/共享页表说明](https://github.com/sparkjsdev/spark/blob/main/docs/docs/new-features-2.0.md#additional-features)；新增 [WebSplatter WebGPU 实现](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)研究，分页 LoD 与 WebGPU 仍保持独立候选。

## 2026-11-06 · 验证静态发布包与首次加载

- 增加独立静态压缩构建和逐响应字节核验；专用入口运行时 gzip 增加 5,191B，修复构建脚本的严格类型声明遗漏。
- pipes / office 首次初始化减少 28.45 / 27.10ms，缓存复用总等待减少 32.95 / 32.50ms；首次总等待没有一致改善，继续保留独立候选，见[耗时、截图与全部样本](docs/RELEASE-STARTUP.md)。进程冷启动、真实 CDN 和峰值内存仍未验证。
- 16 文档、32 次加载中，96 次画面与 32 组完整属性一致，32 个模型各释放一次；153 项回归、严格类型检查和生产构建通过，类型声明修正前后静态产物逐字节一致。
- 核对 [Spark 初始化](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/wasm.ts)、[MoQSplat 原文](https://arxiv.org/abs/2609.18624)与[作者缓存实现](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/render/cache.py)；新增 [GSL 旋转编码候选](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/4615af69f7e46fd0f5f713101053645008f04efb)，并纠正帧栅栏修复晚于 v1.6.2 发布的时间线，未移植其布局。

## 2026-11-04 · 记录径向排序精度候选

- 核对 Gaussian Splat Lite 1.6.2：WebGL/WebGPU 径向排序键由距离平方改为距离本身，快速排序的量化键碰撞边界随之变化。
- 确认当前查看器固定 `sortRadial: false` 并关闭 LoD；未升级 Spark、依赖或默认资源，避免把第三方排序改动误称为当前收益。
- 明确后续验证口径：若启用径向排序，需在 WebGL2/WebGPU 分开记录排序等待、P95 帧时间、同视角 PSNR/SSIM 和像素摘要；实现与许可链接已记入[研究索引](docs/RESEARCH.md)。

## 2026-11-03 · 记录 LCC2 流式 LoD 候选

- 核对 Gaussian Splat Lite 1.6.1 的 LCC2 调度器：相机驱动 LoD、共享 splat 预算、首个可显示覆盖和网络失败退避重试均有公开实现说明。
- 明确后续测量口径：首个覆盖、完整 SH3、CPU/GPU 常驻字节和重试墙钟分别记录；预算不等于严格内存上限。
- 当前 pipes / office 没有 LCC2 分块资产，未复制代码、升级依赖或替换默认 SPZ/PLY；候选实现与 Apache-2.0、WebGL2/WebGPU 适用范围记入[研究索引](docs/RESEARCH.md)。

## 2026-11-02 · 验证首次运行时与 HTTP 加载收益

- 增加匹配主线程与 Worker 的独立运行时对照，避免额外编译 npm 模块；固定依赖预构建，修复首次实验因开发服务重载而中断的问题。
- pipes / office 首次初始化减少 38.90 / 34.20ms；受控网络总等待减少 77.00 / 37.00ms，缓存复用减少 41.15 / 20.55ms，见[分段耗时、截图与样本](docs/SCOPED-STARTUP.md)。含开发转换，未重置进程缓存，不作为线上冷启动结论。
- 16 文档、32 次加载中，96 次画面和 32 组完整属性一致，32 个模型各释放一次；153 项测试、类型检查与构建通过。默认页面和资源保持原版本。
- 补充 [Spark WASM 初始化](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/wasm.ts)、[MoQSplat 论文](https://arxiv.org/abs/2609.18624)与[作者缓存实现](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/render/cache.py)，区分基础层可见、完整质量完成与缓存复用，记录版本、许可及后端限制。

## 2026-11-01 · 验证初始化排队的容量与等待取舍

- 为独立候选增加可选的初始化排队；等待可取消，取消的旧解码实际结束后才归还槽位，避免提前创建重试模型。
- 两场景解析 WASM 保留容量由 51.125 限制到 25.5625 MiB，但自然重试总等待增加 100.05 / 75.35ms，暂不默认启用，见[耗时、截图与原始样本](docs/SCOPED-QUEUE.md)。容量不是进程或显存峰值。
- 88 次画面、56 组完整属性一致，104 个模型各释放一次；153 项测试、类型检查和构建通过。默认页面和资产保持原版本。
- 补充 [Spark 分页入口控制](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatPager.ts)、[BoundedGS 论文](https://arxiv.org/abs/2610.34233)与[作者预取实现](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/utils/image_prefetch.py)，记录训练与浏览器后端、许可和测量边界。

## 2026-11-01 · 定位取消重试后的解析池容量

- 补充候选加载的独立内存探针，分别记录模型缓冲、纹理清理与解析 Worker 的 WASM 容量，按底层缓冲去重。
- 两场景串行控制保留 25.5625 MiB，受控重叠重试保留 51.125 MiB；12 个模型均已清理，容量差来自仍存活的解析池，详见[原始记录与截图](docs/SCOPED-MEMORY.md)。此值不是进程或显存峰值。
- 28 次画面、12 组属性对照及 145 项测试通过，类型检查和构建通过。下一步对照初始化排队的容量与等待代价，默认网页不变，不记作性能提升。
- 核对 [Spark 池实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)与 [GSL 释放补丁](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/808dbfb3fc2bd8faa9df1ad9208df2933cd9c564)；补充 [NVGS 论文](https://arxiv.org/abs/2511.19202v2)及[作者代码](https://github.com/UHasselt-DigitalFutureLab/NVGSViewer/tree/0038a9ec8fc1b2ac4c16f90f4123c073336ff274)，区分加载池容量与渲染显存。

## 2026-11-01 · 候选初始化取消及时返回

- 修复 SPZ/PLY 候选初始化取消仍等待解码结束的问题；调用方先返回，迟到成功或失败后安全释放，不发布旧模型、不因取消回退。
- 两场景八种旧版等待均复现，修复后八种均在结果交付前返回；真实 HTTP 缓存、双正文取消及 PLY 回退通过，详见[验证与截图](docs/SCOPED-CANCEL.md)。
- 60 次画面与 28 组属性一致，48 个模型各释放一次；新增四项回归，143 项测试及构建通过。未测内存峰值，不将取消响应记作解码提速，默认网页不变。
- 补充 [Spark Worker 故障恢复](https://github.com/sparkjsdev/spark/pull/480)、[Gaussian Splat Lite 最新释放补丁](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/808dbfb3fc2bd8faa9df1ad9208df2933cd9c564)和 [PRoGS 论文](https://arxiv.org/abs/2409.01761)，分别记录取消、内存释放与渐进首帧的边界。

## 2026-10-31 · 隔离 SPZ 快路径并修复 PLY 回归

- 通用网格判断使默认 PLY 初始化增加 5.55% / 9.66%；改为 SPZ 专用入口，保留原通用编码，PLY 恢复基线范围。
- 独立 SPZ 候选初始化仍减少 30.35 / 23.20ms（20.28% / 20.24%），总等待减少 25.90 / 17.60ms，详见[三组耗时与截图](docs/SH-SCOPED.md)。
- 96 个正式样本、120 组属性和 216 次画面校验通过；139 项测试与构建通过。WASM 增加 4,237B，冷加载、取消回退与峰值内存仍待验证，尚未接入生产。
- 核对 [Spark 格式分流接口](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/decoder.rs)；新增[紧凑神经外观论文](https://arxiv.org/abs/2609.05255)与[作者实现](https://github.com/nerficg-project/efficient-gaussian-appearance/tree/5235b9b96ccd36f1b87c5b9be84faff45b233fe1)的布局、许可和后端边界，不套用其跑分。

## 2026-10-31 · 缩短 SH 编码初始化

- 为离散 SH 最大值增加整数指数路径，保留向上取整、符号和原舍入；不在网格内的值继续使用原编码计算。
- 相同工具链的 32 个正式样本中，pipes / office 初始化减少 31.85 / 23.75ms（21.40% / 21.02%），总等待减少 40.40 / 24.35ms，见[耗时与复现](docs/SH-GRID.md)。
- 16,777,216 个离散组合、额外浮点边界控制、40 组属性和 72 次画面校验一致；139 项测试与构建通过。改动仅进入独立候选，通用 PLY 性能、冷加载与内存峰值仍待验证。
- 依据 [Spark 指数修复](https://github.com/sparkjsdev/spark/pull/465)保留编码语义，结合 [Visionary 论文](https://arxiv.org/abs/2512.08478)区分加载和每帧成本；新增 [Gaussian Point Splatting 作者实现](https://github.com/JorisAR/gaussian-point-splatting)的后端边界记录，未套用其渲染跑分。

## 2026-10-31 · 定位 SH 属性处理成本

- 建立固定 Rust/WASM 工具链与独立源码构建，完整属性和画面先与 npm 发布版核对，再加入内部分段计时。
- SH 阶段为 73.75 / 57.10ms，约占属性处理 79%；高于 gzip 消费的 53.85 / 39.90ms，下一步优先验证共享指数编码，见[完整耗时与复现](docs/WASM-INTERNAL.md)。
- 两组对照合计 80 组属性、144 次画面校验一致，139 项测试、类型检查及构建通过；保留慢样本、预检问题与计时扰动，未改变默认模型或宣称提速。
- 新核对 [Spark 指数取整修复](https://github.com/sparkjsdev/spark/pull/465)，优化须保留向上取整与位级一致；结合 [Visionary 论文](https://arxiv.org/abs/2512.08478)及[作者加载器](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)区分一次属性打包和每帧渲染。

## 2026-10-31 · WASM 数组复制边界

- 增加固定二进制的数组接口计数，核验输入复制、结果分配与属性回读/写回；累计复制为 137,345,116 / 105,201,327B，不能当作峰值内存。
- 32 个正式样本中，所计量接口函数体累计仅 4.40 / 3.50ms，push 为 146.10 / 112.30ms；暂不优先改批量复制，继续定位内部解压与属性运算，见[完整记录](docs/WASM-IMPORTS.md)。
- 40 组属性和 72 次画面摘要一致，139 项测试、类型检查和构建通过；保留预检断言修正与插桩扰动，不将测量工具计为提速方案。
- 复核 [Niantic SPZ 批量传递补丁](https://github.com/nianticlabs/spz/pull/74)及 [Spark 属性缓冲](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/ext_splats.rs)，新增 [GPU 纹理编码论文](https://arxiv.org/abs/2607.14513)；论文实现与浏览器适配仍待核验。

## 2026-10-31 · Worker / WASM 输入消费定位

- 新增固定 Spark 版本的独立分段夹具，区分主线程往返、WASM 输入消费、结果整理与线性内存容量，保留未插桩 ABBA 对照。
- 32 个正式样本中，push 中位耗时为 146.50 / 111.20ms，占 handler 的 99.3% / 99.8%；优先继续拆分输入复制、解压和属性写入，详见[耗时与截图](docs/WORKER-PROFILE.md)。
- 40 组属性、72 次画面摘要一致，139 项回归、类型检查与构建通过。插桩总等待增加 3.90 / 8.40ms，不作为提速方案；25.5625MiB 仅为 WASM 容量，非峰值内存。
- 核对 [Spark WASM 输入边界](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/decoder.rs)和[属性缓冲实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/ext_splats.rs)，补充 [SpeedyGS 论文](https://arxiv.org/abs/2607.12656)；其公开代码与后端适配仍待核实，未套用论文跑分。

## 2026-10-31 · 原生解压的完整成本对照

- 新增浏览器原生展开与临时 stored gzip 对照，将解压、校验和容器构造全部计入总等待；原始压缩文件和属性保持一致。
- 32 个正式样本中，Spark 初始化少 46.75 / 34.20ms，但预处理耗费 43.90 / 32.15ms，总等待仅少 0.10 / 0.30ms；收益不足，暂不接入，见[完整耗时与截图](docs/SPZ-NATIVE.md)。
- 36 组属性与 52 次画面摘要一致；新增 3 项边界回归，139 项测试、类型检查和构建通过。保留慢样本，冷加载、取消回退和内存峰值仍未验证。
- 复核 [Spark 旧原生解压改动](https://github.com/sparkjsdev/spark/pull/181)与[当前 Rust gzip 实现](https://github.com/sparkjsdev/spark/pull/485)，结合 [Visionary 论文](https://arxiv.org/abs/2512.08478)及[作者加载器](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)明确版本和后端差异；下一步先直接测量 Worker/WASM 分段。

## 2026-10-30 · 上下文丢失后的刷新与释放

- 修复显卡上下文丢失后仍可切换场景、迟到回调覆盖故障提示的问题；统一释放查看器、清空失效结果，并提供可点击的“刷新页面”。
- 六项真实 WebGL 丢失基线均复现问题，修复后全部通过；排序 Worker 终止、模型移除，12 份留出画面摘要不变，见[验证与截图](docs/CONTEXT-LOSS.md)。
- 窄屏检查和两次刷新恢复通过，刷新后完成各 160 帧性能采样及留出画质导出；136 项测试、类型检查与构建通过。自然 GPU 故障和原地恢复尚未验证。
- 参考 [Spark 释放后异步错误处理](https://github.com/sparkjsdev/spark/pull/476)、[WebGL 规范](https://registry.khronos.org/webgl/extensions/WEBGL_lose_context/)及 [WebSplatter 论文](https://arxiv.org/abs/2602.03207)，将资源释放、页面可恢复性与速度指标分开验证。

## 2026-10-30 · SPZ v4 同属性对照

- 新增独立 v4 ZSTD 候选，保持六段属性字节和 AP16 值不变，校验目录边界与文件绑定，详见[耗时、体积与截图](docs/SPZ-V4.md)。
- 32 个正式样本中，文件减少 8.8% / 10.2%，但初始化中位数增加 16.95 / 10.80ms；暂不作为初始化优化采用，未替换默认模型，弱网络收益未验证。
- 36 组解码属性和 52 次画面摘要一致；4 项新回归及全部 136 项测试、类型检查、生产构建通过，保留全部慢样本。
- 核对 [Niantic SPZ 4 说明](https://www.nianticspatial.com/blog/spz4)、[参考实现](https://github.com/nianticlabs/spz/blob/affd0ecea7fbb4c265ee119475af7ee5b2997482/src/cc/load-spz.cc)与 [Spark 实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)的原生并行及浏览器串行差异；参考 [KISS-GS](https://arxiv.org/abs/2608.26948)分开验证容器、量化与转换成本，不套用上游跑分。

## 2026-10-30 · SPZ 压缩容器成本

- 新增相同属性字节的 gzip 容器对照，重新校验 SPZ 摘要及 AP16 绑定，保持点数、SH3、相机和模型数值一致。
- 32 个正式样本中，初始化中位数减少 47.45 / 37.85ms，但文件增大 55.5% / 68.5%；仅作为解码瓶颈证据，未替换线上资源，详见[耗时与截图](docs/SPZ-CONTAINER.md)。
- 52 次画面摘要一致，36 个模型各释放一次；新增 3 项来源与绑定回归，132 项测试、类型检查和构建通过。未测网络、纯解压 CPU 时间或内存峰值。
- 复核 [Spark SPZ 实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)，补充 [KISS-GS 论文](https://arxiv.org/abs/2608.26948)与[作者解码脚本](https://fraunhoferhhi.github.io/KISS-GS/decode_sogxt.py)；图像编码路径继续作为独立候选，先验证实现版本和转换成本。

## 2026-10-30 · GPU 计时异常恢复

- 修复绘制抛错后活动计时查询未释放的问题；失败保留原始异常，下次评测可正常开始。查询分配失败时只留空该帧 GPU 时间。
- 真实 WebGL2 四项基线均复现后续查询报错；修复后四项清理、四次完整重试通过，12 份留出画面摘要与基线一致，见[验证与截图](docs/BENCHMARK-QUERY.md)。
- 新增 3 项回归，全部 129 项测试、类型检查和生产构建通过。未修改模型或评分协议，未将查询恢复记作帧率或显存收益。
- 补充 [WebSplatter 论文](https://arxiv.org/abs/2602.03207)与[分阶段计时实现](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/gaussian-renderer.ts)：先检查计时能力和有效样本，WebGPU 时间戳与 WebGL2 / CPU 指标分开验证。

## 2026-10-30 · 共享带宽与并发收益边界

- 增加所有模型请求共享正文预算的限速夹具，记录逐次写入并核对合计上限，避免将每请求独享带宽用于共享链路结论。
- 16 个同条件样本中，并行总等待中位数减少约 71 / 58ms（2.1% / 2.4%）；实际供给速率 4.127–4.286MiB/s，低于设定的 5MiB/s 上限，详见[耗时与截图](docs/SHARED-PAIR.md)。
- 36 次候选画面、六张留出评分和两次回退画面一致；两份正文开始后取消均关闭请求，22 个模型各释放一次。126 项测试、类型检查与构建通过，默认加载器和资源不变。
- 核对 [Spark 分页并发配置](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)，补充 [LapisGS 论文](https://arxiv.org/abs/2408.14823)与[分层实现](https://github.com/nus-vv-streams/lapis-gs/blob/d302c3508593423c69b5debd617a8646a43f77de/train_full_pipeline_topdown.py)；更早显示需验证可用前缀及不透明度更新，不把增加并发当作渐进渲染。

## 2026-10-30 · 候选配对文件并行读取

- SPZ 与 AP16 改为并行读取，保留双文件完整校验；任一失败取消同组请求，用户取消不触发 PLY 回退，迟到响应不改写已完成报告。
- 在每请求独立 5MiB/s、40ms 等待条件下，32 个样本中未命中缓存的总等待中位数减少 158 / 126ms（5.5% / 6.0%）；热缓存无明显收益，非共享链路或 GPU 提速，见[完整记录与截图](docs/PARALLEL-PAIR.md)。
- 52 次候选画面、六张留出评分和两次 PLY 回退画面保持一致；38 个模型各释放一次，122 项回归、类型检查与构建通过。默认 PLY 与生产页面不变。
- 复核 [Spark 读取接口](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/PagedSplatsFetcher.ts)，补充 [ProGS 论文](https://arxiv.org/abs/2603.09703)及[作者实现](https://github.com/ZhiyeTang/ProGS-Official/tree/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9)：渐进解码存在父级依赖，CUDA 与非商业研究许可另列，未移植或引用论文速度倍数。

## 2026-10-29 · 首次初始化与 Worker 复用

- 增加新文档首次/同页重复初始化对照：12 个文档、36 个串行样本、52 次画面摘要全部匹配，见[耗时记录](docs/RUNTIME-INIT.md)。
- 复用 Worker 后，SH8 + AP16 初始化仍比 PLY 慢 22.50 / 20.15ms；首次启动不是差距的唯一来源，下一步分解 SPZ 解压与属性转换，不引入常驻预热。
- 36 个模型各释放一次，解析 Worker 仍由文档内池持有；未测内存峰值、整页冷启动或 GPU 时间。116 项测试、类型检查与构建通过，默认资源不变。
- 核对 [Spark SPZ 解压更新](https://github.com/sparkjsdev/spark/pull/485)及 [Visionary 原文](https://arxiv.org/abs/2512.08478)与[实现](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)；后者的原生解压思路待单独适配验证，不沿用论文速度倍数。

## 2026-10-29 · 独立解码与参考图控制

- 增加独立 RGB 解码及 PNG 对照工具；六张照片与既有频繁读取画布逐字节一致，72 组浏览器检查中 36 次 PNG 原尺寸读回全部匹配，见[验证记录](docs/REFERENCE-DECODE.md)。
- 独立 RGB 路径复现办公室取消恢复后的参考图；固定 RGB 后，两种画布设置的缩放结果仍不同，已将原尺寸来源与重采样分开验证，浏览器内部具体原因仍待确认。
- 暂不替换 JPEG：PNG 总体积为原来的 4.02 倍，固定模型像素下仅换参考图就有最大 0.00437383dB / 0.00110235 SSIM 分差，未记作画质提升。
- 116 项测试、严格类型检查与构建通过；生产页面与默认资源不变。补充[原始 3DGS 评价实现](https://github.com/graphdeco-inria/gaussian-splatting/blob/54c035f7834b564019656c3e3fcc3646292f727d/metrics.py)及 [3DGSI-Assessor 论文](https://arxiv.org/abs/2608.03279)，后者公开仓库尚无可核验实现，暂不接入。

## 2026-10-29 · 参考图像素与评分口径

- 新增原尺寸、缩放参考图及真实评分输入的诊断与 RGBA 导出，见[实验记录](docs/REFERENCE-PIXELS.md)。72 组读回、12 次视角评分和 4 项恢复检查完成，116 项测试、类型检查与构建通过。
- 再次复现办公室首张参考图的两种状态；原尺寸已有 323,356 个 RGB 通道相差 1，缩放后最大差值为 8，八份模型画面摘要不变。具体解码、颜色转换或缓存原因仍待确认。
- 暂不采用 `willReadFrequently`：只换参考图读回设置，PSNR / SSIM 最大绝对变化就达到 0.072443dB / 0.00134224，不能当作画质提升；保留原评分管线与全部默认资源。
- 补充 [Brush 图片加载实现](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/crates/brush-dataset/src/load_image.rs)、[相关提交](https://github.com/ArthurBrussee/brush/commit/8b7f5c6c0638892204b540d9aced219f62fc2192)与[质量评价综述](https://arxiv.org/abs/2609.23027)，明确参考取样、稳态缓存和评价协议的边界。

## 2026-10-29 · 参考照片等待取消

- 修复参考照片解码等待期间取消评测仍锁住控件的问题；取消时解除图片源和监听，迟到完成不再读取无用像素，见[验证记录](docs/IMAGE-DECODE.md)。
- 8 项浏览器取消检查及两次原生 JPEG 停流检查通过；正常流程的 12 份重建画面摘要不变，取消后可恢复原视角与重新评测。
- 办公室首张参考图波动在旧版复测中也出现，已定位到参考输入而非重建画面；保留首次最大 0.00076960dB / 0.00100159 SSIM 差异，具体解码或缩放原因待查。
- 新增 9 项回归，共 116 项测试、类型检查与生产构建通过。原生解码 Promise 在短时观察内仍可能挂起，未宣称底层解码终止或性能提升。
- 补充 [gsplat 图片缓存实现](https://github.com/nerfstudio-project/gsplat/commit/512d366b67073d77ca099ede742683c165dfc23b)与[论文](https://arxiv.org/html/2409.06765v1#S4)，区分预解码成本、常驻内存、训练步耗时与总耗时；暂不引入参考图缓存。

## 2026-10-29 · 场景加载取消与重试

- 首页和评测页增加「取消加载」，下载等待时可退出并重试或切换场景；取消后清除旧画面，迟到解析结果不覆盖新场景，见[对照记录](docs/LOAD-CANCEL.md)。
- 两场景共 10 项取消、重试与迟到结果检查通过，6 个留出画面摘要与原始 PLY 一致；真实 HTTP 停流后两次请求均在正文完成前关闭并成功重试。
- 107 项测试、类型检查与生产构建通过；底层已提交解析可能继续结束，未宣称下载或 GPU 提速，线上 CDN 慢加载原因仍待查。
- 补充 [Spark 读取取消接口](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/PagedSplatsFetcher.ts)、[MoQSplat 论文](https://arxiv.org/abs/2609.18624v1)及[公开实现](https://github.com/emanuele-artioli/MoQSplat/tree/15e02a669456d767abf5d68f9fb1f909f260dde0)，区分界面恢复、传输终止与解析结束。

## 2026-10-29 · 画质评测取消与恢复

- 补齐画质评分间隔和相机恢复的取消信号，修复停帧后控件锁定，以及恢复阶段取消仍保留报告的问题；见[验证与截图](docs/QUALITY-FRAMES.md)。
- 10 项浏览器取消检查通过，恢复原照片视角且无残留报告；复测 18 份评分输入摘要及全部 PSNR/SSIM/MAE 一致，默认模型不变。
- 107 项测试、类型检查与构建通过；初测最大 0.00091731dB 波动保留待查，未宣称画质或 GPU 提升，参考照片解码仍不可中断。
- 补充 [Brush 帧资源实现](https://github.com/ArthurBrussee/brush/commit/1388f74c6fe0236f68ee4915564bf00e9d2e3747)与 [WebSplatter 论文](https://arxiv.org/html/2602.03207v1#S4)，区分等待结束、资源生命周期和后端性能。
- 线上取消与重新评分复验通过；单次未受控 CDN 加载约 332 秒，主要等待资源读取，已保存分段作为后续排查依据，不作版本提速或退化结论。

## 2026-10-28 · 性能评测取消

- 修复性能评测取消仍等待下一帧的问题，信号覆盖排序准备、帧采样与查询收尾；暂停帧时也能清理查询和恢复操作，见[对照记录](docs/BENCHMARK-CANCEL.md)。
- 7 项浏览器取消检查通过，原来滞留的 3 个查询均删除，18 次画面校验与原始 PLY 一致；没有发布残缺性能成绩，不宣称 GPU 提速。
- 新增 10 项回归，共 107 项测试、类型检查与生产构建通过；保持原有 AB/BA 顺序、每组 160 帧及默认模型。
- 复核 [Spark 销毁修复](https://github.com/sparkjsdev/spark/pull/476)，补充 [TIGAS 论文](https://arxiv.org/abs/2605.08699)与[作者取消实现](https://github.com/Rekenar/GaussianAdaptiveStreamer/blob/8143b03687577e91b106ea5fe1be44678dd66cf2/templates/player.html)，区分取消请求、任务结束和 GPU 执行；原生后台限流与系统睡眠待验。

## 2026-10-28 · 分块输入与失败边界

- 完成 PLY 完整输入与 1MiB 分块对照：单次 Worker 输入由 67.52 / 52.09MiB 限为 1MiB，总复制量不变；16 个热运行时样本未证明初始化提速，未测峰值内存，见[数据与截图](docs/STREAM-INPUT.md)。
- 36 次画面校验及解码属性摘要一致，20 个实验模型均释放；新增 3 项回归，共 97 项测试、类型检查和生产构建通过。
- 复现流读取失败后初始化在一秒观察窗口内仍未结束、reader 未解锁的问题。暂缓采用分块接口，默认加载和线上模型不变；后续先验证错误传递、取消与恢复。
- 补充 [Spark 状态回调实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)、[RLSplat v2](https://arxiv.org/html/2610.27712v2)及[作者预算生成代码](https://github.com/mlvlab/RLSplat/tree/0eee023e1892996a35dd2af58a32738d331a57a3)，区分单次传递、实际生成和峰值分配，不套用 CUDA 跑分。

## 2026-10-28 · 后台排序恢复

- 修复排序等待把后台停留计入超时的问题：隐藏时暂停检查，恢复后等待稳定帧，前台累计 15 秒超时保护仍保留；见[验证与截图](docs/SETTLE-VISIBILITY.md)。
- 取消、场景清理和销毁无需再等下一帧；两场景各模拟隐藏 16 秒后恢复，期间绘制 0 次，7 项生命周期检查通过。
- 10 个留出与偏转画面逐像素不变；新增 9 项回归，类型检查和构建通过。加载报告仍包含后台等待，未宣称 GPU 加速；原生后台限流与系统睡眠待验。
- 核对 [Spark 排序实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)，补充 [WebSplatter 论文](https://arxiv.org/abs/2602.03207v1)与[公开 WebGPU 代码](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)，区分 GPU 同步与页面调度，不混用论文版本跑分。

## 2026-10-28 · PLY 加载长度检查

- 默认高斯加载按场景清单检查解压后长度，超长块在结果收集前拒绝并取消源流，短包与缺失长度也不进入模型初始化；见[边界验证与截图](docs/PLY-SIZE.md)。
- 模拟超长输入从完整读取约 1MiB 变为供给 1KiB 后拒绝；这是流计数，不是网络或内存峰值。4 组真实文件字节、3 种失败后恢复和 10 个原始画面对照通过。
- 新增 7 项回归，共 85 项测试、类型检查及构建通过；默认照片、模型、SH3 与画质不变，正常加载耗时未重新测量。
- 补充 [BoundedGS v1](https://arxiv.org/abs/2610.34233v1)、[作者有界预取](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/utils/image_prefetch.py)及 [Spark 输入复制](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)；区分临时工作集与总内存，未套用 CUDA 训练跑分。

## 2026-10-28 · 受控加载耗时

- 补齐候选模型的限速加载对照：5MiB/s、每请求服务器等待 40ms，热运行时下缓存未命中等待由管道 12.686s 降至 2.870s、办公室 9.640s 降至 2.090s；见[分段耗时与截图](docs/PACED-MODEL.md)。
- 缓存命中后仍需 223.75 / 173.75ms，候选初始化本身较慢，收益主要来自读取减少。计至排序稳定后的绘制提交，未测屏幕首帧、峰值内存或 CDN。
- 32 个耗时样本、52 个像素控制通过，36 个模型各释放一次；新增 3 项回归，共 78 项测试、类型检查与构建通过。保留候选量化代价，默认模型不变。
- 补充 [KoalaGS v1](https://arxiv.org/abs/2610.28615v1)、[作者演示](https://rdbch.github.io/koalags/)与 [Spark Worker](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/worker.ts)；记录论文/演示字节口径差异，作者训练代码及许可尚未发布，不套用论文跑分。

## 2026-10-28

- 完成候选模型的真实 HTTP 缓存验证，复现固定 URL 的旧 AP16 连续触发 PLY 回退；含内容摘要的新 URL 恢复候选加载，并可正常命中缓存。见[结果、截图与复现](docs/HTTP-MODEL.md)。
- 两场景 20 项加载检查通过，覆盖缓存命中、304、连接中断及主动取消；36 个画面对照一致，18 个模型各释放一次。正文 0B 不等于免除解码，不新增首帧或内存提升结论。
- 新增 3 项 HTTP 回归，75 项测试、类型检查及构建通过；默认页面与资源未变，下一步使用版本化资源测受控网络首帧。
- 复核 [Spark Worker 读取](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/worker.ts)与 [Fetch 缓存规则](https://developer.mozilla.org/en-US/docs/Web/API/Request/cache)，补充 [SplatStream v2](https://arxiv.org/abs/2607.25971v2)；区分论文带宽估算与真实 HTTP 测量，未移植未核实许可的作者实现。

## 2026-10-27

- 接通独立 SH8 + AP16 候选加载，校验配对及各文件摘要；取消后释放迟到模型，失败时回退原始 PLY，回退也失败则保留原画面。见[验证、截图与原始记录](docs/PAIRED-MODEL.md)。
- 两场景 30 个画面对照逐像素一致，10 项浏览器加载结果通过，12 个实验模型各释放一次；候选和回退漫游正常。未测真实缓存、首帧或内存，不新增性能提升结论。
- 新增 10 项回归，72 项测试、类型检查和构建通过；默认网页、资源及生产包未变，后续优先验证受控 HTTP 缓存与端到端加载。
- 参考 [ProGS 论文](https://arxiv.org/abs/2603.09703)、[作者清单校验](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/progs/artifact.py)与 [Spark 分页取消修复](https://github.com/sparkjsdev/spark/pull/392)；区分下载取消和不可中断初始化，未移植研究许可的编码器。

- 新增 AP16 候选数据的可取消流式读取器，修复旧实验读取在取消后仍写入属性的问题；错误模型、异常头部、超长数据和 CRC 失败均在写回前拒绝。见[对照与原始数据](docs/ALPHA16-STREAM.md)。
- 浏览器模拟源中，错误头供给量从 262,242B 降至 1,024B，取消后目标数组保持原样；结果缓冲按点数限定并设 8MiB 上限。计数不代表真实网络节省或峰值内存。
- 两场景 AP16 的 gzip/HTTP 展开输入共 4 组检查逐字节一致；新增 11 项回归，62 项测试、类型检查与构建通过。只验证 CPU 读取组件，尚未接入正式模型加载，未重复 GPU 实验或更换默认资源。
- 核对 [Spark 加载实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)，补充 [MoQSplat 论文](https://arxiv.org/abs/2609.18624)及[作者接收代码](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/transport/client.py)；后续验证模型初始化迟到结果、回退和缓存配对，不将流取消等同 Worker 取消。

- 完成 SH8 + 高精度不透明度附加文件验证，pipes / office 合计 12.47 / 8.90MiB，比 gzip PLY 小 79.84% / 80.97%；20 个画面逐像素复现此前恢复效果，见[文件、画质、耗时与截图](docs/SPZ-ALPHA16.md)。
- 16 次串行内存输入加载中，总等待中位数为 366.65→233.25ms、296.55→188.05ms；附加解压/校验/恢复分别为 7.40 / 4.80ms。尚未验证网络冷/热加载、显存或 FPS，默认模型不替换。
- 新增模型摘要绑定和完整数据验证，异常输入在写回前拒绝；两场景漫游及复位正常，51 项测试、类型检查与构建通过。候选仍有少数视角低于原始画质，后续先验证取消、回退和缓存。
- 参考 [MesonGS++ v2](https://arxiv.org/abs/2604.26799v2)、[作者总文件核算](https://github.com/mmlab-sigs/mesongs_plus/blob/0004153458b73387e0044b6f553f62116117388d/splatwizard/model_zoo/mesongs_plus/qbit_search_tool.py)与 [Spark 属性实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/ExtSplats.ts)，保留附加数据和解码开销，不套用论文跑分。

- 定位 SH8 压缩后的主要剩余误差：单独恢复不透明度，pipes / office 留出平均 PSNR 回升 0.171 / 0.306dB，接近原始 PLY；新增[属性对照、截图与原始数据](docs/SPZ-NONSH.md)。
- 完成 80 个画面、20 项逐像素复制控制，并复现全部 531,428 个不透明度字节；没有高斯因量化变为完全透明。下一步优先验证高精度不透明度的真实文件与解码成本，默认模型不替换。
- 实验页支持逐项查看与漫游，修正手动切换时复制模型的清理，避免跨场景叠加；新增 3 项属性掩码检查，47 项测试、类型检查与构建通过。内存诊断不沿用既有压缩率或耗时收益。
- 参考 [PLEDGE 论文](https://arxiv.org/abs/2610.17605)、[Spark 属性布局](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/utils.ts)与[SPZ 编码器](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)，区分参数误差与最终合成画质；新论文的作者实现和许可仍待核实。

- 完成独立 SPZ3 高精度 SH 文件实验，非 SH 属性逐字节不变；pipes / office 留出平均 PSNR 比原 SPZ 回升 0.520 / 0.461dB，实际文件为 11.96 / 8.51MiB。见[数据、耗时、截图与复现](docs/SPZ-SH8.md)。
- 候选比 gzip PLY 小 80.65% / 81.80%，但六个留出视角仍低于原始模型；暂不替换默认资源，不沿用原 SPZ 的加载速度。后续优先拆分颜色、尺度、旋转和不透明度误差。
- 30 次画面对照完成，20 个控制画面与此前像素哈希一致，自由查看与复位正常；3 项 Python 检查、44 项 Node 测试、类型检查和构建通过。
- 核对 [Spark SH 编码实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)，新增 [CCT-GS 论文](https://arxiv.org/abs/2610.26920)及[作者仓库](https://github.com/yfffffy/CCT-GS/tree/73c4f3e917a7ea0938180935bd7b62cdcbebb0fe)研究；代码、预训练模型和代码许可尚未发布，保留为候选。

- 分离 SPZ3 的 SH 与其他属性误差：恢复原始 SH 后，pipes / office 留出平均 PSNR 回升 0.522 / 0.462dB，但仍低于原始模型 0.170 / 0.296dB；优先验证更高精度 SH，默认模型不替换。
- 完成 40 次画面对照，20 组复制控制逐像素一致，点序符合定点量化误差范围；新增[原始数据、截图与复现页](docs/SPZ-ATTRIBUTES.md)。混合属性尚无对应压缩文件，不沿用完整 SPZ 的体积或耗时收益。
- 更正 SPZ 抗锯齿标志说明：flags=1 来自编码器固定值，不代表原始元数据已保留；区分半精度中间表示和 SPZ 位宽的误差来源。44 项测试、类型检查及构建通过。
- 参考 [SH 颜色压缩论文](https://arxiv.org/abs/2609.15735)、[Spark 属性实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/gsplat.rs)和[共享指数修复](https://github.com/sparkjsdev/spark/pull/465)；后者已包含于当前版本，不重复修改。

## 2026-10-26

- 完成独立 SPZ3 格式对照，保留高斯数量与 SH3：两场景文件比 gzip PLY 减少 88.86% / 89.55%；16 次串行加载、全部留出视角和偏转画面记录见[报告与截图](docs/SPZ-FORMAT.md)。
- 内存输入下加载中位数由 417.65→244.55ms、392.30→232.70ms；这不包含网络，不作为冷加载、FPS 或显存提升结论，且 SPZ 解压计入初始化阶段。
- 暂不更新默认模型：六个留出视角 PSNR/SSIM 均下降，场景平均 PSNR 损失 0.692 / 0.758dB。候选单独归档，后续先检查量化误差；漫游、截图复核及 44 项测试、类型检查和构建通过。
- 核对 [Spark SPZ 编码实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/spz.ts)、[SPZ4 发行](https://github.com/nianticlabs/spz/releases/tag/v3.0.0)和 [GPU 纹理压缩论文](https://arxiv.org/abs/2607.14513)，区分格式读写支持、传输体积与渲染驻留成本。

- 完成预分配解码缓冲的 32 次串行对照：两场景、原始 PLY/gzip 两条内存输入路径，完整输出哈希全部一致。保留[原始耗时与复现脚本](docs/READ-BUFFER.md)。
- 暂不接入默认加载器：已解压 PLY 收集快约 2ms，但 gzip 路径仅差约 1–2ms且样本范围重叠；未验证端到端首帧、峰值内存或取消路径收益。
- 默认模型与线上渲染保持原样。后续优先研究格式与解压成本，不把局部内存流结果解释为网络加载提速。
- 参考 [SpeedyGS 论文](https://arxiv.org/abs/2607.12656)的编码复杂度取舍与 [Spark 读取实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)，记录代码可用性和后端适配的待验证项。

- 评测页新增本次场景加载耗时，可在加载完成后直接导出 JSON；分别记录读取/解压、模型解析初始化、首帧准备与总等待，保留原始阶段偏移。
- 计时区分并行阶段、加载时画幅及后台经历，失败/取消不发布部分记录，旧请求不覆盖新场景。缓存未受控时不标注冷/热加载，首帧准备也不混作独立 GPU 或排序线程耗时。
- 本地两场景四次加载已形成[分段样本](docs/LOAD-TIMING.md)：高斯读取/解压与首帧准备是下一步关注环节。全部留出像素与画质指标不变，四项生命周期及桌面/窄屏检查通过；44 项测试与构建通过，不新增提速比例。
- 参考 [Spark 初始化实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatMesh.ts)、[加载依赖链讨论](https://github.com/sparkjsdev/spark/issues/321)及 [LMG 论文与作者实现](https://aiins-nthu.github.io/LMG/)，记录分层预览与完整模型就绪的不同边界。

- 照片切换时只在画布像素尺寸真正变化后调用 setSize，每侧重复设置由 2 次降为 0 次；相机和按需重绘仍正常更新。
- 两场景全部留出视角的 12 对像素哈希及画质指标完全一致；512/1024/768 尺寸切换的另 12 对图像也与各自基线一致，漫游与复位检查通过。见[对照与截图](docs/VIEW-RESIZE.md)。
- 42 项测试、类型检查和构建通过。此次记录调用数下降，未测量 FPS、GPU 时间或显存重分配，不宣称修复了当前浏览器未复现的闪烁。
- 参考 [Three.js r180](https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js) 与 [Spark 按需渲染](https://sparkjs.dev/docs/on-demand-rendering/)；新增[随机高斯时序降噪论文](https://arxiv.org/abs/2609.25604)评估，保留为需要独立验证后端与收敛代价的候选。

## 2026-10-25

- 将 PLY 文件头校验前移到解码流，错误响应无需等到末尾才失败，同时停止剩余读取并保留准确的格式错误提示。
- 浏览器异步分块夹具中，原始/gzip 错误响应的源供给量从约 1 MiB 降至 1 KiB；这是模拟源计数，预读和缓存可能改变结果，不作为实际网络或内存节省承诺。见[验证记录](docs/PLY-HEADER.md)。
- 新增 3 项回归测试，42 项测试、类型检查和构建通过；pipes/office 完整模型输出逐字节不变。本次仅验证 CPU 加载路径，未运行 GPU 性能对照。
- 参考 [Spark 文件类型识别](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)；补充 [KISS-GS 论文](https://arxiv.org/abs/2608.26948)及[作者解码器](https://fraunhoferhhi.github.io/KISS-GS/decode_sogxt.py)研究，记录格式与许可待核实条件，尚未替换默认模型。

- 修复参考照片解码期间取消评测后仍执行 3DGS 绘制、读回和画质计算的问题；排序等待同步接入取消信号，已释放的查看器不再恢复相机或重新开启预览。
- 延迟返回检查中，取消后的像素读取由 1 次降至 0 次；离页销毁后的绘制、相机修改均由 1 次降至 0 次。见[回归说明](docs/QUALITY-CANCELLATION.md)与[原始记录](docs/benchmarks/quality-cancel-2026-10-25.json)。参考照片解码本身仍不可中断。
- 两场景全部 6 个留出视角正常评测与 JSON 导出通过，逐视角 PSNR/SSIM/MAE 与原记录差异小于 1e-12；39 项测试、类型检查与构建通过，不新增 FPS 提升结论。
- 参考 [Spark 异步销毁修复](https://github.com/sparkjsdev/spark/pull/476)与[重建系统综述](https://arxiv.org/abs/2610.17513)；核实 Spark 几何释放修复已包含在当前版本，避免重复清理。

- 完成绘图缓冲保留的串行 ABBA 对照，新增可复现检查页、2,560 个原始帧样本与[耗时报告](docs/DRAWING-BUFFER.md)。
- 不采用两侧同时关闭保留的方案：office 3DGS 的 GPU 时间没有稳定收益，Mesh 中位数由 0.645ms 增至 0.765ms；pipes 3DGS 的下降只记录为当前设备观察，不推广为 FPS 提升。
- 全部 6 个留出视角、两个后端的像素哈希和画质指标完全一致；候选空闲显示、拖动和复位正常。39 项测试、类型检查与构建通过，默认模型和渲染设置保持原样。
- 新增 [WebSplatter 论文](https://arxiv.org/abs/2602.03207)与[作者实现](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)研究：核对 WebGPU 排序和不透明度边界，记录 Spark 的阈值差异；后续先验证等阈值片元裁剪。截图读取参考 [Three.js 说明](https://threejs.org/manual/pages/tips.html)。

- 区分页面缓存与真正离页：缓存事件保留已就绪的查看器，返回时恢复按需绘制；未就绪或上下文失效时重载。清理监听提前到首次模型加载之前。
- 两次合成缓存往返中，旧版会销毁模型，新版复用原模型且额外加载次数为 0；合成早期离页也能在元数据返回前清理查看器。见[原始记录](docs/benchmarks/page-lifecycle-2026-10-25.json)。
- 新增 6 项页面生命周期测试，39 项测试和构建通过。当前浏览器的真实后退未命中 bfcache，不报告原生缓存命中率或导航加速。
- 参考：[浏览器前进/后退缓存](https://web.dev/articles/bfcache)、[pagehide 事件](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event)、[Spark 按需渲染](https://sparkjs.dev/docs/on-demand-rendering/)。


- Gaussian gzip PLY 改为响应流直接解压，省去完整压缩包的中间 ArrayBuffer/Blob；仍在解压完成后初始化 Spark。
- 读取和解压接入加载取消信号，中断时停止数据源并释放读取锁，统一浏览器的取消错误。
- 管道房与办公室在 HTTP 自动解压、原始 gzip 两条路径下，输出哈希均与旧版一致；33 项测试通过，包含完整模型逐字节对照。见[浏览器记录](docs/benchmarks/model-stream-2026-10-25.json)和[复现说明](docs/MODEL-STREAM.md)。未测量内存峰值、首帧耗时或 FPS 增益。
- 参考：[Compression Streams](https://developer.mozilla.org/en-US/docs/Web/API/DecompressionStream)、[Spark FetchSource](https://github.com/sparkjsdev/spark/pull/463)；新增 [SPZ](https://github.com/nianticlabs/spz) 与 [SplatStream](https://arxiv.org/abs/2607.25971) 研究候选，尚未转换默认模型或引入分页渲染。


- 修复旧加载晚完成时覆盖相机或清空新场景的问题；每次加载独立持有资源，失败、取消和销毁只回收对应对象。
- 一个模型失败时立即中止同次下载并回收另一个已成功解析的模型；取消后才返回的解析结果也会释放。故障注入中未关闭位图从 12 张降为 0，随后重试成功。
- 新增 5 项单元测试和 4 项确定性浏览器检查，旧版本四项均复现问题，修复后全部通过；24 项测试与构建通过。见[对照记录](docs/benchmarks/load-lifecycle-2026-10-25.json)及[复现方法](docs/LOAD-LIFECYCLE.md)。
- 修正历史记录范围：原按钮切换记录只覆盖顺序操作；位图对照的两个版本均使用 Spark 2.3.1。
- 参考：[Spark #476](https://github.com/sparkjsdev/spark/pull/476)、[GLTFLoader 解析接口](https://threejs.org/docs/pages/GLTFLoader.html)。模型、相机与渲染参数未改动，不新增 FPS 或画质提升结论。

## 2026-10-24

- 修复快速切换场景时旧的 scene.json、PLY 和 GLB 下载继续占用网络的问题：新请求会中止旧请求，旧进度不会覆盖当前场景，只有最新请求可以解锁界面。
- 浏览器回归按 pipes → office → pipes 连续切换，最终状态正确回到管道房，控制台无错误，记录见[快速切换检查](docs/benchmarks/load-race-2026-10-24.json)。本轮没有测量实际节省的网络字节。
- 19 项测试、类型检查和生产构建通过；新增逻辑不改变模型、相机或画质路径。
- 参考 [Spark #476](https://github.com/sparkjsdev/spark/pull/476) 的异步销毁问题，以及 [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) 的 ArrayBuffer 解析接口。

- Spark 依赖从 2.3.1 升级到 2.4.0，保留当前按需渲染和位图回收逻辑。
- 升级后 `npm test` 19 项、TypeScript 检查和生产构建通过；浏览器完成管道房加载、自由查看、重置和 Mesh 线框回归，控制台无错误。
- 本轮只验证兼容性，没有宣称新的 FPS 或画质收益；2.4.0 的分页 LoD、新格式和压缩能力保留为后续独立实验。
- 参考 [Spark 2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) 与 [Spark #476](https://github.com/sparkjsdev/spark/pull/476)。

- 修复场景切换与销毁时纹理位图未关闭的问题，统一回收材质贴图，并对共享几何、材质、纹理和位图去重。
- 浏览器对照：旧版退出管道房、办公室后分别仍有 12、22 张位图未关闭；修复后均为 0，当前场景纹理正常，往返切换的 3DGS 与 Mesh 像素哈希与基线一致。见[原始记录](docs/benchmarks/mesh-resources-2026-10-24.json)。
- 新增 5 项资源回收测试与可重复运行的浏览器检查页；19 项测试和生产构建通过。
- 参考：[Three.js 资源释放](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)、[GLTFLoader 位图说明](https://threejs.org/docs/pages/GLTFLoader.html)。

## 2026-10-23

- 预览渲染改为按需触发：静态页面不再持续提交双画布帧，Spark 排序完成、相机变化、窗口尺寸变化和 Mesh 线框变化会合并为下一帧。
- 管道房同条件浏览器回归：空闲 2 秒的渲染提交由每侧 240 次降为 0 次；照片切换、缩放、线框和相机变化与停帧后的像素结果一致，留出视角 PSNR/SSIM 与基线完全一致。
- 新增 5 项渲染调度测试，覆盖失效合并、暂停恢复、异步回调和释放；`npm test` 14 项通过，`npm run build` 通过。候选改动只影响空闲预览，性能实验仍由 benchmark 手动提交帧。
- 参考 [Spark 按需渲染说明](https://sparkjs.dev/docs/on-demand-rendering/)、[Spark 2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)；其 `onDirty` 机制用于合并异步排序和 LoD 完成后的重绘请求。

## 2026-10-23（计划）

- 建立 [3DGS 优化计划](docs/ROADMAP.md)，优先检查加载与资源生命周期、空闲绘制、排序和画质稳定性。
- 整理 [研究索引](docs/RESEARCH.md)，加入近期压缩研究；后续以相同场景、相机和评分尺寸验证收益。
- 参考：[Spark](https://github.com/sparkjsdev/spark)、[COSA-GS 论文](https://arxiv.org/abs/2609.30245)与[实现](https://github.com/pengpeng-yu/COSA-GS)、[RDCompGS](https://arxiv.org/abs/2610.19538)。
