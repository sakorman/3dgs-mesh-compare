# 3DGS 研究索引

查阅日期：2027-01-02。以下区分已验证的应用改进与尚未验证收益的研究候选。

## 2027-01-02 · 画质评测滚动环形缓冲优化（`src/metrics.ts`）与上游跨年更新核对

实证消除了 `benchmark.html`「评测留出画质」中 `quality()` 的整幅 `Float64Array` 分配与 GC 停顿：[质量评测优化报告](QUALITY-METRICS.md) · [原始基准 JSON](benchmarks/metrics-ssim-2027-01-02.json)
- **已合入实测收益**：原实现单次 `quality()` 按 3 通道分配 45 张整幅 `Float64Array`（`768 px` `135.0 MiB`、`1024 px` `240.1 MiB`），12 次评测产生 `1.58–2.81 GiB` 瞬时分配；改为单通道 11 行环形缓冲与模块级 ≤2 MiB 复用缓冲（`1024 px` 仅 `475.7 KiB`）后，Chromium 156 ABBA 对照下 JS 堆峰值由 `323.7–513.1 MiB` 稳在 `121.3–135.9 MiB`，`pipes` / `office` 全流程冷热耗时分别缩短 **−43.5%~−72.9%**，并消除 `office 1024 px` 热跑 **13.37 s → 1.47 s（−89.0%）**的 V8 GC 停顿；所有视角 PSNR/MAE 零差、SSIM 偏差 `≤ 5.77e-15`。

核对 2027-01-02 上游项目与文献（以下均暂未改写主干训练/渲染管线）：
- [Gaussian Splat Lite v2.0.1（`ab8d115`，2027-01-01，Apache-2.0）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v2.0.1)：移除 `minSortIntervalMs`/`lastSortTime` 改为按需排序、新增 `SplatMesh.additiveBlending`、压低 RAD/SOG 构建内存并修复透明捕获混合状态；对应 WebGL2 按需排序取向与本项目一致。
- [Brush PR #592（`edc7b67`，2026-12-30，Apache-2.0）](https://github.com/ArthurBrussee/brush/commit/edc7b67) 与 [PR #605（`532458c`，2026-12-31）](https://github.com/ArthurBrussee/brush/commit/532458c)：`#592` 修复 Mip-Splatting 训练期每次 `refine()` 重复将 3D 滤波下界 `bake_min_scale` 叠写入原始尺度/不透明度导致高斯持续膨胀褪色的问题；`#605` 改为 unchecked kernel launch。历史 `pipes`/`office` 继续保留 Brush `0.3.0` 基线不重训，后续新增场景重建升级训练器时可直接受益。
- [gsplat PR #1116（`399be6e`，2026-12-31，Apache-2.0）](https://github.com/nerfstudio-project/gsplat/commit/399be6e)：修复反向算子中非连续 `grad_output` 视图连续化问题。
- [LMnOP（`arXiv:2611.30102`）](https://arxiv.org/abs/2611.30102)（`2026-11` cs.CV，Sunjae Jeong 等，arXiv 非独占许可）：推导同时移除多数高斯时的闭式 Leave-Many-Out 重要性评分以支持 90%–99% 高压缩剪枝；依赖渲染梯度/误差统计与剪枝流水线，暂作 P3 压缩候选参考。

## 2026-12-30 · Spark `v2.5.0`（`6af54f0`）隔离对照与近期仓库/论文核对

在 Chromium 156（Apple M5 WebGL2，`768 px`，`three@0.180.0`）对主干锁定的 `@sparkjsdev/spark@2.4.0` 与未上 npm 的 [Spark v2.5.0（`6af54f0`，2026-12-25，MIT）](https://github.com/sparkjsdev/spark/releases/tag/v2.5.0) 执行隔离 ABBA 对照：[版本对照报告](SPARK-2.5.md) · [原始基准 JSON](benchmarks/spark-2.5.0-2026-12-30.json)
- **已核实收益局限在 SPZ v4 与 `trimAccumulators()`**：在已有 SPZ v4 资产上，`zrip`（PR #513）与增量流解码（PR #524）将本地缓冲 `gaussianInitialize` 中位由 `262.6 / 192.9 ms` 缩至 **`173.6 / 133.4 ms`（−33.9% / −30.8%）**、`8 MiB/s` 流式总耗时由 `1,746.1 / 1,325.0 ms` 降至 **`1,563.0 / 1,153.7 ms`（−10.5% / −12.9%）**，画布零差（`maxDiff = 0`）；从 `pipes`（300k）切至 `office`（231,428）后调用 `spark.trimAccumulators()`（PR #505）将累加器槽位由 `301,056` 缩至 **`233,472`（−22.45%，`info.memory.textures` 14→12）** 且留出画质不变（`18.9534 dB`）。
- **默认 PLY / RAD 帧耗时持平，暂不手动引入**：默认 `.ply.gz` 160 帧静态 ABBA（`6.043 vs 6.183 ms`、`5.223 vs 5.028 ms`）、90 帧运动 ABBA（`office 5.046 vs 4.755 ms`）、`RAD-Paged`（`8 MiB/s` 就绪 `2,522.7 vs 2,522.2 ms`，运动 `12.08 vs 12.72 / 8.79 vs 9.27 ms`）均在噪声内持平；核对 `three@0.180.0` `WebGLState` 不含 `pixelStorei`，故 PR #528 在当前依赖下仍回退原 `gl` 调用，且构建主包增加 `+40.70 kB`（`+29.43 kB` gzip），`@sparkjsdev/spark` 在 npm 最新仍为 `2.4.0`，主干继续锁定 `2.4.0`。

核对 2026-12-30 上游提交与文献（均未修改主干默认实现）：
- [Gaussian Splat Lite（`6d5801d`，2026-12-29，Apache-2.0）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/6d5801d)：示例项目将 3D Tiles splat 插件更新至 `0.3.2` 以适配 GSL 2.0；`Spark`、`Brush`、`gsplat` 与 `SplatTransform` 无新提交。
- [CRP-GS（`arXiv:2609.23005`）](https://arxiv.org/abs/2609.23005)（2026-09 提交并录用于 IEEE TIP，arXiv 非独占许可）：提出对应层次结构（COHS）与共享哈希特征聚合（SFA）以降低锚点 3DGS 锚间条件熵（称平均降码率约 30%）；针对基于锚点的神经压缩表征，不直接适用于当前连续 `ExtSplats` 资产，仅作 P3 压缩参考。

## 2026-12-29 · RAD 流式就绪后物化为连续 `ExtSplats` 验证与近期 cs.GR 跟踪

在 Chromium 156（Apple M5 WebGL2，`mpr=4096`）验证了 RAD 流式加载全块集齐后物化为连续 `ExtSplats` 并释放 `SplatPager` 的混合方案：[物化对照报告](RAD-LOD.md#rad-流式就绪后物化为连续-extsplats-对照2026-12-29) · [原始基准 JSON](benchmarks/rad-materialize-2026-12-29.json)
- **机理定位与实测消除**：检查 Spark 2.4.0（MIT）`SparkRenderer.updateInternal` 与 `PagedSplats` 确认，运动期每帧 `viewChanged` 会触发 `SplatAccumulator.generate()` 经 `dynoIndices` 与 6 张分页 `DataArrayTexture` 非连续重打包；全块到达后通过 `lodRenderScale = 0, behindFoveate = 1.0` 展开全部叶节点（300,000 / 231,428 点）并直接拷贝为连续 `ExtSplats`（140.5–149.6 ms 拷贝、184.5–215.4 ms 总切换，堆降至 `100.4 / 114.3 MiB`）后，8 MiB/s 下 `pipes` 仍保持 `658.8 ms` 首帧、整体就绪 `2,613.3 / 1,948.5 ms`，90 帧固定运动路径 GPU 中位由 `10.16 / 8.91 ms` 降至 **`5.637 / 5.002 ms`（−44.5% / −43.8%）**、P95 由 `15.38 / 11.76 ms` 降至 **`7.151 / 5.650 ms`（−53.5% / −51.9%）**，叠加 `maxStdDev = √6` 进一步降至 `4.859 / 4.283 ms`，且 768/1024 px 留出画质与 180° 背面视角（51.73 / 64.63 dB）与 PLY 完全对齐。该方案要求全场景叶节点可驻留显存，超分页池大场景仍需保持动态 `PagedSplats`。

核对 2026-12-29 上游仓库与 arXiv `cs.GR` 近期论文（Spark/Brush/gsplat/SplatTransform/Gaussian-Splat-Lite 自 12-26 起无新提交，以下均未并入主干）：
- [Adaptive Multi-Primitive Splatting / AMPS（`arXiv:2612.40857`）](https://arxiv.org/abs/2612.40857)（v1 `2026-12-24`、v2 `2026-12-26`，arXiv 非独占许可）：在统一单遍光栅化器中按局部高光、深度与边缘特征自适应分配 Gaussian、Beta 与 Triangle 图元并配合异构增密控制总图元容量；依赖自定义训练与多图元渲染核，暂仅作后续压缩/表征参考。
- [Painter's GS（`arXiv:2612.37777`）](https://arxiv.org/abs/2612.37777)（`2026-12-22` 提交，arXiv 非独占许可）：按分层残差方式训练多组高斯并在图像空间按层合成以降低视角相关外观与细小残差误差，需多遍合成渲染且暂无开源 WebGL2 实现，暂不接入。

## 2026-12-28 · RAD 分页 LoD 固定相机路径（PLY vs RAD）及近作核对

在 Chromium 156（Apple M5 WebGL2，`guarded=1, maxPagedSplats=524288, settleMode=dirty`）完成 RAD 分页 LoD 下的 `maxPixelRadius` / `maxStdDev` / `lodSplatCount` 静态验证与 90 帧确定性运动相机路径（`±10°` 偏航、`±0.25 m` 推拉、`±7°/±3.5°` 弧线，120 Hz rAF）实测：[RAD 路径对照报告](RAD-LOD.md#rad-分页-lod-参数边界与-90-帧固定相机路径2026-12-28) · [原始基准 JSON](benchmarks/rad-p2-path-2026-12-28.json)
- **静态迁移动力成立，但运动路径暴露分页树遍历开销**：RAD 下放宽 `maxPixelRadius = 4096` 同样恢复 `office` 768 / 1024 px 留出 PSNR（+1.043 / +1.588 dB），叠加 `maxStdDev = √6` 使 RAD 静态 GPU 降至 `4.621–4.628 / 4.307–4.320 ms`（−12.5% / −12.8%）。但在 90 帧连续运动中，每次相机步进均触发 `traverseLodTrees`（最大 44.6–49.1 ms）与分页更新，使 RAD 运动 GPU 中位高于连续 `ExtSplats` PLY **+58.8% / +72.3%**（`9.122 / 8.682 ms` vs `5.744 / 5.038 ms`），且 `office` 第 45 帧存在 17.91% 运动滞后。
- **冻结 `enableDriveLod = false` 负面结论与 `150k` 抽稀权衡**：首载全部分块就绪后直接关闭 `enableDriveLod` 虽消除运动滞后（0.00%），却使分页间接纹理逐帧 98.9% 触发排序与深度回读，运动 GPU 反涨至 `14.87–15.06 ms`（95.6 FPS）与 `12.39–12.44 ms`（+46%~+59%）。相反，设 `lodSplatCount = 150,000 + √6` 将 RAD 运动 GPU 降至 `6.402 / 6.140 ms`（P95 `7.434 / 6.663 ms` 低于 PLY），静态留出 PSNR 仅降 0.01 dB，代价是推拉时前景轻度粗化（结算 vs PLY 40.82 dB、5.01% > 4/255）。

核对 2026-12-26–12-28 上游项目与论文（均未合入默认运行代码）：
- [Gaussian Splat Lite（`ce015f0` / `4828feb`，2026-12-26，Apache-2.0）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/4828feb)：在 RAD LoD 与 SOG 量化路径改用 `Uint16Array` 存储子节点计数与直方图索引并提前释放 `sizes` 数组以压低构建阶段内存峰值（面向离线/浏览器打包转换器，Spark/Brush/gsplat/SplatTransform 自 12-26 起无新提交）。
- [LODGE（`arXiv:2505.23158`）](https://arxiv.org/abs/2505.23158)（NeurIPS 2025，v1 `2025-05-29`、v2 `2025-10-29`，arXiv 非独占许可；项目页 [`lodge-gs.github.io`](https://lodge-gs.github.io/) 未附公开仓库）：面向大尺度场景提出深度感知 3D 平滑 LoD、分块缓存与跨层不透明度混合以消除边界跳变（与本测 `150k` LoD 粗化边缘可见偏差的方向一致）。
- [WebSplatter（`arXiv:2602.03207`）](https://arxiv.org/abs/2602.03207)（`2026-02-03` 提交，arXiv 非独占许可，未检索到公开源码仓库）：通过 WebGPU 无锁层次基数排序与基于不透明度的几何剔除减少过绘与浏览器内存（目标为 WebGPU 计算管线，尚未在当前 WebGL2 查看器验证）。

## 2026-12-26 · P2 缩放一致性（`maxPixelRadius`）与抗锯齿核对照、Spark `v2.5.0` 及近作核对

针对 P2 缩放一致性与抗锯齿方向，结合 Spark [`splatVertex.glsl`](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/shaders/splatVertex.glsl)（与 `v2.5.0` 在此路径无代码差异）及 Brush [`compensate_cov2d`](https://github.com/ArthurBrussee/brush/blob/main/crates/brush-render/src/kernels/helpers.rs#L169-L182)（Apache-2.0），在 Chromium 156（Apple M5 WebGL2）对 `pipes`（30 万点）与 `office`（23.1 万点）完成 `512–4096` `maxPixelRadius` 扫描、`512/768/1024 px` 留出画质、`256/512 px` 对比 4× SSAA 降尺度以及凉机 ABBA GPU 对照：[P2 缩放与抗锯齿报告](SCALE-ANTIALIAS.md) · [原始基准 JSON](benchmarks/p2-scale-antialias-2026-12-26.json)
- **`maxPixelRadius = 512` 裁剪缺陷（已复现）**：Spark 默认 `maxPixelRadius = 512` 在 `768 / 1024 px` 对 `office` 墙/窗大高斯产生严重矩形边界截断（71.01% / 81.39% 像素变化 > 4/255），导致留出 PSNR 随分辨率升高从 `19.52` 跌至 `18.95 / 18.35 dB`；放宽至 `4096`（或 `2048`）后 `office` 恢复至 **19.9947 / 19.9307 dB（+1.041 / +1.585 dB，SSIM +0.0132 / +0.0224）**、`pipes` 提升至 **16.3685 / 16.3008 dB（+0.100 / +0.257 dB）**，且凉机 768 px GPU 仅增 **+0.207 ms / +0.061 ms**（+4.4% / +1.1%）；叠加 `maxStdDev = √6` 后 `office` GPU 降至 **4.325 / 4.364 ms**（同时保持 `19.9767 dB / 0.8519 SSIM`）。
- **抗锯齿滤波核对照**：无裁剪（`mpr=4096`）下，`blurAmount = 0.1`（Brush Mip 核）使 256/512 px 相对 4× SSAA 一致性达 **45.18 / 47.85 dB**（`pipes`）与 **44.78 / 45.75 dB**（`office`），显著优于默认 `blurAmount = 0.3`（43.23 / 42.28 dB）与无滤波 `0.0`（41.47 / 41.65 dB）；仅匹配 Brush `mip_splatting = false` 的 `preBlurAmount = 0.3, blurAmount = 0` 虽提升 768/1024 px SSIM，但低分辨率无能量补偿会严重跌至 24.45–28.82 dB，不宜作为默认设置。

核对 2026-12-26 上游版本与抗锯齿论文（尚未改动主干默认依赖）：
- [Spark v2.5.0（`f26e845` / [`6af54f0`](https://github.com/sparkjsdev/spark/commit/6af54f0)，2026-12-25 发布，MIT）](https://github.com/sparkjsdev/spark/releases/tag/v2.5.0)：汇总 SOG v3、SPZ v4 `zrip` 流式解码、共享 `SplatEditsSdfTexture`、`sortPrecision`、`trimAccumulators` 与 `ownsTimer` 修复；核对 npm `@sparkjsdev/spark` 当前最新仍为 `2.4.0`，且 `v2.5.0` 未改动 `splatVertex.glsl` 的 `maxPixelRadius = 512` 与 `blurAmount = 0.3`。
- [AAA-Gaussians（`arXiv:2504.12811`）](https://arxiv.org/abs/2504.12811)（ICCV 2025 Highlight，2025-04-17 提交，CC BY 4.0；公开代码 [`DerThomy/AAA-Gaussians`](https://github.com/DerThomy/AAA-Gaussians) 使用 Inria/MPII 非商业 Gaussian-Splatting License）通过 3D 自适应平滑滤波、稳定视空间包围与 3D 瓦片平面剔除消除锯齿与视锥弹出伪影（面向 CUDA/SIBR 瓦片光栅，许可及管线均不适用直接并入 Spark WebGL2）。
- [AA-Splat（`arXiv:2603.29394`）](https://arxiv.org/abs/2603.29394)（2026-03-31 提交，CC BY 4.0；项目页 [`kaist-viclab.github.io/aasplat-site`](https://kaist-viclab.github.io/aasplat-site/)，其链接仓库 `github.com/KAIST-VICLab/AA-Splat` 在本次核对时返回 404）分析前馈 3DGS 中固定屏幕膨胀滤波在低采样率下的失真，提出 3D 频带限制与不透明度平衡以覆盖 1/4×–4× 分辨率；与本仓库实测 `preBlurAmount = 0.3` 降尺度失真及 `blurAmount = 0.1` 改善一致性的物理方向吻合，但前馈训练模型不可直接替换现有场景。

## 2026-12-25 · P2 渲染消融与 `maxStdDev` 过绘对照、Spark `#538`

针对 P2 渲染效率方向，分析 Spark 2.4.0（MIT）[`splatVertex.glsl`](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/shaders/splatVertex.glsl) 绘制路径并在 Chromium 156（Apple M5 WebGL2）执行两阶段消融对照（`pipes` 30 万点、`office` 23.1 万点，160 帧 GPU 计时 + 768 px 留出画质）：[P2 渲染消融报告](MAX-STDDEV.md) · [原始基准 JSON](benchmarks/p2-render-stddev-2026-12-25.json)
- **可行动候选（`maxStdDev = √6`，暂不直接合入默认）**：将外扩上界由 `√8` 缩至 `√6`（减少 25% 四边形面积）在凉机区间使 GPU 绘制中位耗时由 `5.387 / 4.701 ms` 降至 `4.576 / 4.092 ms`（−15.1% / −13.0%），热降频 ABBA 区间使 `office` 由 `19.18 / 18.72 ms` 降至 `14.41 / 14.31 ms`（−24.2%，105.2–108.4 → 118.3–119.3 FPS）；`pipes` 画布与 `√8` 相差仅 50.07–50.25 dB（0.23%–0.26% 像素 > 4/255），但 `office` 稀疏墙角尾部裁剪使 10.61%–13.14% 像素变化 > 4/255（留出 PSNR/SSIM 反而升至 19.1718 / 0.8421），暂留作可选画质-性能调节参数而非硬编码覆盖。
- **其余消融验证为负面/无收益**：`clipXY = 1.15` 与 `minAlpha = 2/255, 4/255` 导致留出 PSNR 掉 0.28–2.24 dB；`extSplats = 0`（`packedSplats`）、`minPixelRadius = 0.75` 与 `maxSh = 1/0` 对 160 帧稳态 GPU 无加速。

核对 2026-12-24 上游仓库与论文（未修改依赖，仅作线索留档）：
- [Spark PR #538（`610ec48`，2026-12-24，MIT）](https://github.com/sparkjsdev/spark/commit/610ec48)（dist 于 [`dc0e12a`](https://github.com/sparkjsdev/spark/commit/dc0e12a) 更新）修复 `SparkRenderer.ownsTimer` 取反错误（`!options.timer` 误写为 `!!options.timer`），之前未传入外部 `timer` 时 `this.timer.update()` 实际从未执行；`Brush`、`gsplat`、`SplatTransform`、`Gaussian Splat Lite` 自 12-23 起无新提交。
- [Compact Neural Appearance Models for Efficient Gaussian Splatting（`arXiv:2609.05255`）](https://arxiv.org/abs/2609.05255)（2026-09-04 提交，arXiv 非独占许可，项目页见 [fhahlbohm.github.io/efficient-gaussian-appearance](https://fhahlbohm.github.io/efficient-gaussian-appearance/)，未列出开源仓库或 MIT 许可）：用 8 维隐码与共享小 MLP 替代 192 B/点的 SH3（28 B/点）并提供 WebGL 查看器；当前模型复用 ETH3D 已有 Brush SH3 训练产物，暂不重训替换，仅保留为后续压缩与外观研究参考。

## 2026-12-24 · Spark `float16` 排序精度实验（负面结论）及上游跟踪

针对 P2 排序效率方向，在隔离构建中引入固定版 [Spark `ddfa643`（MIT）](https://github.com/sparkjsdev/spark/commit/ddfa6430da142f7c030c7e929fc0a21b251cc538)，验证 2026-12-23 合入的 [Spark PR #510（`f65261f`）](https://github.com/sparkjsdev/spark/commit/f65261f) `sortPrecision: 16`（`packHalf2x16` 深度打包 + `sort.rs` 单遍 `0x7c00` 桶计数排序）相对默认 `32`（`sort32_internal` 双遍 16 位基数排序）的实际收益与画质代价：[详细实验报告](SORT-PRECISION.md) · [原始基准 JSON](benchmarks/sort-precision-2026-12-24.json)
- **实测结论（未采用）**：在 Chromium 156（Apple M5 WebGL2）`pipes`（300k 点）与 `office`（231k 点）ABBA 串行对照下，`sortPrecision: 16` 仅把 WASM Worker 排序从 1.2–1.9 ms 缩至 0.3–0.6 ms，而 GPU PBO `readbackDepth` 仍传输 4 字节/点并受 4 ms 轮询支配（PLY 4.9–5.5 ms、RAD 9.4–10.1 ms），漫游单步排序仅快约 1 ms、160 帧稳态绘制耗时不变（5.40 vs 5.43 ms、4.77 vs 4.75 ms）。但 10 位尾数深度量化导致 PLY 留出画质下降 0.17 / 0.25 dB、SSIM 下降 0.0131 / 0.0117（RAD SSIM 亦降 0.0094 / 0.0097），漫游视角 14.8%–36.4% 像素与 `float32` 偏差超过 4/255，不予采用。

核对 2026-12-23 上游提交与排序论文：
- [Spark PR #529（`6dffe75`，2026-12-23，MIT）](https://github.com/sparkjsdev/spark/commit/6dffe75) 修复 `getSplatFileType` 未按 `byteOffset` 读取视图导致偏移视图魔数误判，以及不足 4 字节抛出 `RangeError` 的边界缺陷；本项目现有 `src/model-bytes.ts` 与 `viewer.ts` 直接创建独立缓冲，暂无偏移视图调用，后续若接入可复用该模式。
- [Visionary（`arXiv:2512.08478`）](https://arxiv.org/abs/2512.08478)（2025-12-09 提交，arXiv 非独占许可）将预处理与基数排序迁至 WebGPU 计算管线（称 600 万点单次排序约 0.58 ms），[Efficient Differentiable Hardware Rasterization（`arXiv:2505.18764`）](https://arxiv.org/abs/2505.18764)（2025-05-24 v1、2025-08-13 v2，arXiv 非独占许可）比较硬件光栅中 `float16`/`unorm16` 与 `float32` 渲染目标开销。两者均指向 WebGPU/可编程混合目标，与当前 WebGL2 CPU-PBO 排序路径不同，不作直接收益迁移。

## 2026-12-23 · 消除流式 `settle()` 与 `readbackDepth` 队列争用及上游新进展

排查并验证了 Chromium 156（Apple M5 WebGL2）下 Spark RAD 流式阶段 `SparkRenderer.sorting` 被拖长的机制与修复：[争用分析与 ABBA 对照](RAD-LOD.md#流式阶段-settle-渲染与-gpu-深度回读争用消除2026-12-23) · [原始基准 JSON](benchmarks/rad-lod-settle-2026-12-23.json)
- **机理与修复**：Three.js `readRenderTargetPixelsAsync` 使用 `gl.fenceSync(GL_SYNC_GPU_COMMANDS_COMPLETE)` + 4 ms 轮询等待 GPU 队列排空；原 `settle()` 每帧（60/120 Hz）无条件重绘 3DGS 画布（8 MiB/s 首载共提交 244–305 次绘制），与异步回读竞争 Metal GPU 队列，导致单次回读峰值 376–446 ms（深积压时达 1.35–1.73 s）。改为仅首帧或 `spark.dirty === true` 时重绘、其余帧仅调用 `spark.updateInternal({ scene, camera, autoUpdate: true })` 后，绘制次数降至 23–26 次（−90%~−92%），单次最大回读降至 28–39 ms，8 MiB/s `pipes`/`office` 整体就绪分别缩短至 2,438 / 1,854–1,862 ms（−8.1% / −16.8%）且画布与 PSNR 完全一致；单次加载的 PLY 仅回读 1 次（5–10 ms），无该瓶颈。

核对 2026-12-21–12-23 上游项目与论文（均未直接并入当前运行代码）：
- [Gaussian Splat Lite v2.0.0（2026-12-21，Apache-2.0）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v2.0.0) 与 [`204a30e`](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/204a30e)：升级至 Three.js r188，在 WebGL2 2D 截图中默认复用上次排序避免阻塞（按需 `waitForSort: true`），将移动端 RAD 默认缓存定为 512 MiB CPU / 256 MiB GPU，并在性能面板暴露每次绘制的 GPU 时间。其不阻塞帧提交的取向与本次在 `settle()` 隔离冗余重绘的实测方向一致。
- [Spark PR #528（`ffb10ba`，2026-12-22，MIT）](https://github.com/sparkjsdev/spark/commit/ffb10ba) 在 `src/utils.ts` 优先通过 `renderer.state.pixelStorei/getParameter` 同步 Three.js GL 状态缓存；[Brush PR #586（`f0c682c`，2026-12-22，Apache-2.0）](https://github.com/ArthurBrussee/brush/commit/f0c682c) 修复无头训练结束时的退出清理。
- [Gaussian Stippling](https://arxiv.org/abs/2609.38488)（2026-09-29 提交，arXiv 非独占许可，页面未附公开代码仓库）通过随机点画与轻量时空重建网络规避逐帧排序，依赖额外后处理网络且未在 WebGL2 验证；另有 [AbacusGS](https://arxiv.org/abs/2611.01534)（v1 2026-11-01）已由作者于 2026-11-17 v2 撤回，暂不纳入参考依据。

## 2026-12-21 · RAD 分块浏览器缓存复用与 `sortRadial` 上游说明

完成 Spark 2.4.0 RAD 分块 LoD 在 Chromium 156（Apple M5 WebGL2）下的真实 HTTP 缓存对照（`Cache-Control: public, max-age=600`、`ETag`、`Accept-Ranges: bytes`）：[缓存对照报告](RAD-LOD.md#浏览器-http-缓存与跨进程重启复用2026-12-21) · [原始数据](benchmarks/rad-lod-cache-2026-12-21.json)
- **临时内存缓存与 `206` 根索引**：两场景 RAD 合计仅 31.27 MB（29.82 MiB）且 13 个文件均 `≤ 3.19 MB`，处于 Chromium 156 内存缓存总上限（50 MiB）与单文件上限（6.25 MiB）以内；实测在临时上下文往返 `pipes → office → pipes → office` 时，包括 `Range: bytes=0-65535` 的 `206` 根 `.rad` 在内全部 **7/7 + 6/6 命中缓存（0 B 重传）**，与 [Chromium `http_cache_transaction.cc`（BSD-3-Clause）](https://github.com/chromium/chromium/blob/156.0.8078.4/net/http/http_cache_transaction.cc#L371-L386) 的部分响应缓存路径一致；此前完整 PLY 与 4 MiB 串行分块 PLY 在相同临时上下文均 100% 重传。
- **跨进程磁盘缓存与流式排序观测**：在共享 8 MiB/s 链路下，持久化配置重启新 Chromium 进程后 `pipes` / `office` 同样 0 字节重传（802 / 584 ms 就绪，画布 SHA-256 完全一致）；但在 8 MiB/s 首次进入 `pipes` 时发现全部分块 ~2.38 秒下载完成后，`settle()` 持续逐帧提交导致 `SparkRenderer.sorting`（深度回读/排序）延续至 3.96–4.53 秒，待后续单独核查。公网 CDN、缓存过期 `304`、WebGPU、原生 Metal、CUDA 与移动端均未验证。

核对 2026-12-18–12-21 上游仓库更新：
- [Spark PR #517（`99c8cfa`，2026-12-18，MIT）](https://github.com/sparkjsdev/spark/commit/99c8cfa) 明确文档化 `SparkRenderer.sortRadial` 变更仅在下一次排序时生效，并在编辑器示例中切换时显式调用 `spark.update({ scene, camera })`（撤回了将 `sortRadial` 变动视为视角变更的初次尝试）；本项目固定 `sortRadial: false`，若将来提供开关需显式触发更新。`Brush`、`gsplat`、`SplatTransform`、`SuperSplat Viewer`、`Gaussian Splat Lite` 与 `WebSplatter` 均无 12-16 之后的新提交。

## 2026-12-18 · RAD 分页失败隔离、96 B/点后备缓冲与虚页论文核对

对 Spark 2.4.0（`ffe210dc`，MIT）`SplatPager` 的两条生产门槛完成实测对照：[P0/P1 实测报告](RAD-LOD.md#分块错误隔离加载中止与分页内存验证2026-12-18) · [原始数据](benchmarks/rad-lod-p0-memory-2026-12-18.json)
- **错误传播与取消**：原生 `SplatPager.driveFetchers` 对 chunk 503 与损坏字节重复退避请求 29–30 次直至 `settleFrames` 15 秒超时，且取消后仍残留待取队列；经自定义 `PagedSplatsFetcher` + `fetchDecodeChunk` 错误转发并配合 `pager.removeSplats()` 清理后，404 / 503 / 损坏分块分别在 148 / 273 / 253 ms 终止并允许 481–520 ms 内点击重试恢复，取消后即刻清空分页器。
- **分页池后备内存**：开启 `pagedExtSplats: true` 与 SH3 时，6 张 `RGBA32UI` `DataArrayTexture` 合计按 `96 B/点` 预分配 CPU 后备缓冲——默认 `maxPagedSplats = 16,777,216`（256 页）占用 `1,536 MiB`（`pipes` 就绪 `usedJSHeapSize = 1,590.55 MiB`），限制为 `1,048,576` / `524,288` 后降至 `96 / 48 MiB` 且往返切换画布完全一致、`viewer.dispose()` 均触发全部 6 张纹理与索引纹理 `dispose`。

核对 2026-12-17–12-18 上游仓库与论文（未升级依赖，以下均待在目标场景实测）：
- [Spark PR #524（`fb6c0bc`，2026-12-17，MIT）](https://github.com/sparkjsdev/spark/commit/fb6c0bc)（随后于 [`5464c3a`](https://github.com/sparkjsdev/spark/commit/5464c3a) 更新构建产物）：在流式读取 SPZ v4 时按最多 1 MiB 切片边收边用 `zrip` push 解码并直接喂给区段解析器，不再等待整文件解码及整缓冲搬移。本项目仍使用 Spark 2.4.0，尚未测量新 SPZ v4 WASM 解码对 `pipes`/`office` 的耗时变化；`Brush`、`gsplat`、`SplatTransform`、`SuperSplat Viewer`、`Gaussian Splat Lite` 与 `WebSplatter` 自 12-16 以来均无新提交。
- [Virtual Memory for 3D Gaussian Splatting](https://arxiv.org/abs/2506.19415)（2025-06-24 提交，CC BY-NC-ND 4.0，arXiv 页未附公开仓库）与 [A LoD of Gaussians](https://arxiv.org/abs/2507.01110)（v1 2025-07-01、v4 2026-02-17，CC BY-NC-ND 4.0，arXiv 页未附公开仓库）：分别通过虚拟纹理页表与 CPU 外存混合层次 / Sequential Point Trees 按视角动态流式换入可见高斯并降低显存；与 `SplatPager` 思路一致但未提供可复现浏览器实现，且本实验只覆盖桌面 Chromium 156 WebGL2 两个室内场景，未测 WebGPU、原生 Metal 或 CUDA。

## 2026-12-17 · Spark RAD 分页 LoD 与近期上游修复

Spark v2.4.0（2026-10-20，MIT，`ffe210dc`）自带的 `build-lod`（`--gsplat --quality --rad-chunked`）与 `SplatMesh({ paged: true })` 已在 pipes 与 office 完成实测：两场景模型总字节由 64.84 / 49.05 MB 降至 18.03 / 13.25 MB（−72.2% / −73.0%，分块 1.46–3.19 MB），共享 8 MiB/s 链路下约 0.62 秒显示首批 5.4 万点、2.68 / 2.24 秒全部分块稳定，留出视角 PSNR 与 PLY 相差仅 +0.0015 / −0.0002 dB，稳态 WebGL2 GPU 绘制无退化。[完整 RAD 对照](RAD-LOD.md)

核对 2026-12-16 上游仓库更新：
- [Spark PR #513（`de2bebb`，MIT）](https://github.com/sparkjsdev/spark/commit/de2bebb66c6c294a051b49d6d598594ef37d26d4) 将 SPZ v4 ZSTD 解码由 `ruzstd` 换为作者维护的纯 Rust `zrip 0.8.31`（要求 Rust 1.89）；PR 说明在 Node 24 WASM 下测量 5 组场景 ZSTD 流耗时降至约三分之一，但 `poll_sections` 从缓冲区头部移出数据仍是大图总耗时的主要瓶颈。本仓库仍锁定 Spark 2.4.0，尚未测量新版 WASM 与本项目 `pipes`/`office` 的耗时。
- [Spark PR #505（`8bfd00d`，MIT）](https://github.com/sparkjsdev/spark/commit/8bfd00dfe1ab0d8137cdab3fe86d3904f026825c) 为 `SparkRenderer` 增加 `trimAccumulators()`，用于在场景点数大幅下降并完成一次完整更新和排序后回收过大的 `SplatAccumulator` 显存；后续切出大模型时可参考。
- [Spark PR #470（`9e09240`，MIT）](https://github.com/sparkjsdev/spark/commit/9e09240) 修复 `encodeExtSh12Rgb` 读取二阶 SH 系数的步长错误（stride 5 改为 3）；[PR #526（`d727a9d`，MIT）](https://github.com/sparkjsdev/spark/commit/d727a9dd677667885b492c54a737a2e46c5c9c80) 修复自定义 `splatEncoding` 生成 LoD 时的 SH 频带缩放解码错误。
- [SplatTransform `f880c5c`（2026-12-16，MIT）](https://github.com/playcanvas/splat-transform/commit/f880c5c18bb10cc8dadbf2947d62ba9c40a3a6d9) 将 SOG 位置四舍五入到最近 16 位步长（`#393`）；[Brush `28ee6ee`（2026-12-16，Apache-2.0）](https://github.com/ArthurBrussee/brush/commit/28ee6ee) 在 CLI 训练 panic 时以非零状态退出（`#582`）。上述均在 WebGL2 之外或尚未升级依赖，待各自接入条件核验后再测。

## 2026-12-16 · 预览无缝接替与单流渐进边界

在 8 MiB/s 受控 HTTP 对照中，验证了本地隔离原型“均匀合并 4 MiB 预览（18,000 高斯）+ 后台下载完整 PLY 原地接替”：预览约 0.75–0.79 秒即可自由漫游、接替过程 0 次黑屏、Mesh 仅请求与解析一次，接替后画质与画面摘要完全一致；但因双 gzip PLY 不共享前缀字节，最终完整版就绪仍延后 0.55–0.59 秒。[后台接替实测](PLY-PREVIEW.md#后台完整模型接替与持续浏览对照2026-12-16)

核对近期 arXiv 流式研究：[GSStream](https://arxiv.org/abs/2603.09718)（2026-03-10 提交，CC BY-SA 4.0）关注视角预测与 DRL 码率自适应；[SplatStream](https://arxiv.org/abs/2607.25971)（v1 2026-07-28、v2 2026-07-29，arXiv 非独占许可）面向动态场景分层与 MPEG-DASH；[StreamSplat](https://arxiv.org/abs/2608.01659)（v1 2026-08-03、v2 2026-08-05，arXiv 非独占许可）研究前馈连续帧的体素因果缓存。三篇论文摘要均未附可核验公开仓库，且问题设定与静态 WebGL2 PLY 查看器不同。当日核对 Spark、Brush、gsplat、SplatTransform、SuperSplat Viewer、Gaussian Splat Lite 与 WebSplatter 主分支及发行版，均无 12-15 之后的新提交或发布。要同时消除双文件额外传输并保持首屏体验，后续需验证单流或前缀共享的分页容器（如 Spark RAD）。

## 2026-12-15 · 局部高斯合并、SOG v3 不透明度与剔除/剪枝候选

PlayCanvas SplatTransform v3.13.1（2026-12-02 发布，MIT，`6a750f9`）的局部矩匹配合并（`moment-match.ts` / `edge-cost-cpu.ts`）已在 pipes 与 office 18,000 高斯 / ≤ 4 MiB 预算下完成验证：均匀合并（`--decimate 18000`）在两场景均优于误差自适应合并（`--decimate-adaptive 18000`），且相对全局选点提升 2.14 / 3.54 dB PSNR、稳态 WebGL2 GPU 绘制降低约 36% / 48%。[合并与渲染实测](PLY-PREVIEW.md#局部高斯合并对照2026-12-15)

Spark 主分支于 2026-12-08 合入 [PR #506（`7703c46`，MIT）](https://github.com/sparkjsdev/spark/commit/7703c46720ba51a17463419c727dc955c404b160)以支持 SOG v3。说明明确指出 Spark 尚未实现 PlayCanvas 针对不透明度 > 1（最高 1.5625）的渲染补偿，因此在解码时将超过 1 的值截断至 1。本项目使用的 Spark 仍为 v2.4.0（2026-10-20，MIT），本次局部合并使用 `--ply-inria` / `--ply-logit-opacity` 输出标准 logit 不透明度以兼容 WebGL2 渲染器；未测试 SOG v3、WebGPU、原生 Metal 或 CUDA。

Brush 主分支于 2026-11-22 合入 [PR #512（`94ee1d8`，Apache-2.0）](https://github.com/ArthurBrussee/brush/commit/94ee1d8fdf540fcb2eae984ac993d9699cf6594b)，在瓦片求交中采用源自 [Speedy-Splat](https://arxiv.org/abs/2412.00578)（`arXiv:2412.00578`，v1 2024-11-30，v3 2025-08-14）的 SnugBox 与 AccuTile 算法。该优化面向计算着色器瓦片光栅化（Brush wgpu / CUDA），与本项目当前 Spark WebGL2 硬件四边形绘制路径不同，暂不移植。Gaussian Splat Lite 于 2026-11-28 发布 [v1.11.1（Apache-2.0）](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v1.11.1)，暴露浏览器端 RAD/SOG 转换器接口（Three.js >= 0.187.0，WebGL2/WebGPU），继续列为参考候选。

纯选点剪枝论文方面，[Provable Pruning via Coresets](https://arxiv.org/abs/2607.02721)（2026-07-02，CC BY 4.0）按分辨率敏感度采样带权重子集，[Camera-Agnostic Pruning via Descriptor-Based Beta Evidence](https://arxiv.org/abs/2603.21933)（v1 2026-03-23，v3 2026-08-28，arXiv 非独占许可）仅凭 `.ply` 邻域属性估计可靠度；两者均未在本机运行，且纯选点路径不合并邻近协方差。

## 2026-12-09 · 小字节预算下保留场景覆盖

PlayCanvas SplatTransform v3.13.1 于 12-02 发布（MIT）。12-01 提交所含的矩匹配实现对邻近高斯按面积与不透明度加权，合并后重新计算均值、协方差和不透明度。此次 4 MiB 基线仅按近似面积和不透明度全局选点，六个留出视角均损失细节。下一项可在同一压缩字节上限下比较局部合并的画质及离线成本，再决定是否保留预览。此次采用 CPU 选点与 WebGL2 渲染，未测 SplatTransform 的 WebGPU 路径、原生 Metal 或 CUDA。[发行说明](https://github.com/playcanvas/splat-transform/releases/tag/v3.13.1) · [提交](https://github.com/playcanvas/splat-transform/commit/da8caaf341f0d82f6f28e2f13f0321a138172398) · [合并实现](https://github.com/playcanvas/splat-transform/blob/v3.13.1/src/lib/decimate/moment-match.ts) · [场景结果](PLY-PREVIEW.md)

Lee 等的 SafeguardGS（WACV 2026）讨论全局阈值可能移除一条视线上的全部有效高斯，并以逐像素贡献排名约束裁剪。预印本 v2 于 2024-11-22 发布，采用 CC BY 4.0。作者仓库于 2026-03-05 更新，运行要求 CUDA，根许可证将使用限定于非商业研究和评估。本项目只验证了全局选点的画质损失，未运行作者训练器或测量射线覆盖率。[论文](https://openaccess.thecvf.com/content/WACV2026/papers/Lee_SafeguardGS_3D_Gaussian_Primitive_Pruning_While_Avoiding_Catastrophic_Scene_Destruction_WACV_2026_paper.pdf) · [作者实现](https://github.com/ASU-ESIC-FAN-Lab/SafeguardGS/tree/539ca22e52a4acf12594433217a898bdfcdcc75c) · [代码许可](https://github.com/ASU-ESIC-FAN-Lab/SafeguardGS/blob/539ca22e52a4acf12594433217a898bdfcdcc75c/LICENSE.md)

## 2026-12-08 · 可缓存的文件与可显示的首批数据

Spark 2.4.0（2026-10-20 发布，MIT）先从 RAD 头取得块索引，再按文件名或字节范围读取指定块，交给 Worker 解码该块的 LoD 数据。10-16 合入的接口允许替换取块方式。若要减少首次可见前的下载量，候选产物应能单独解码首批可见高斯。把现有 gzip 每 4 MiB 切开仍须按顺序读完整个压缩流。[发行说明](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) · [接口提交](https://github.com/sparkjsdev/spark/commit/9f541e0fdad4278d45e912bd8e15f3105144c7ca) · [索引与解码](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/PagedSplats.ts#L149-L235)

LapisGS 使用可渲染的基础层和后续增强层。后续对照可固定首批字节预算，逐个留出视角报告首次可见时与完整加载后的 PSNR/SSIM。论文 v2 发布于 2025-02-10，采用 arXiv 非独占分发许可。作者训练流程依赖 CUDA，仓库同时保留 MIT 和原始 3DGS 许可证。本项目此次实测覆盖 Chromium 的 HTTP 缓存与 WebGL2 查看器，WebGPU、原生 Metal、CUDA 和分层画质仍待验证。[论文 §3](https://arxiv.org/html/2408.14823v2) · [作者实现与许可](https://github.com/nus-vv-streams/lapis-gs/tree/d302c3508593423c69b5debd617a8646a43f77de) · [本地分块结果](LOAD-TIMING.md#4-mib-分块与临时缓存)

## 2026-12-07 · 大文件的浏览器缓存与首个画面

Chromium 156.0.8078.4（BSD-3-Clause）的内存 HTTP 缓存实现按物理内存确定默认容量，最多 50 MiB。其单文件上限为缓存容量的八分之一，写入超限会失败。该机制与临时上下文里两个 47–62 MiB 的 gzip PLY 均重传、较小的 GLB 均命中相符。实测记录了网络传输和缓存命中，未直接读取浏览器内部拒绝缓存的原因。[容量和单文件上限](https://github.com/chromium/chromium/blob/156.0.8078.4/net/disk_cache/memory/mem_backend_impl.cc#L35-L55) · [单文件计算](https://github.com/chromium/chromium/blob/156.0.8078.4/net/disk_cache/memory/mem_backend_impl.cc#L117-L119) · [写入判断](https://github.com/chromium/chromium/blob/156.0.8078.4/net/disk_cache/memory/mem_entry_impl.cc#L440-L448) · [线上记录](LOAD-TIMING.md#github-pages-实际传输与切回场景)

Spark 2.4.0（2026-10-20，MIT）的分页读取支持独立块 URL 和 HTTP Range。2026-10-16 的提交公开了可替换的取块接口。Koo 等的预印本（2026-11-24，arXiv 非独占分发许可）在附录 E 将按带宽建模的到达时间与实测处理时间组合。这里用真实响应和 WebGL2 画布可见时间建立完整场景基线。分块缓存和部分模型首帧仍待独立验证，WebGPU、原生 Metal 与 CUDA 未测。[Spark 提交](https://github.com/sparkjsdev/spark/commit/9f541e0fdad4278d45e912bd8e15f3105144c7ca) · [发行说明](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) · [取块实现](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/PagedSplatsFetcher.ts#L70-L139) · [论文附录 E](https://arxiv.org/html/2611.32628v1)

## 2026-12-07 · 相同 PLY 的整文件压缩

libdeflate 1.27 于 2026-12-01 发布，采用 MIT 许可。11-27 的提交合并了 10–12 级压缩器的初始化，12 级的匹配搜索深度为 300。作者报告的版本间加速取决于 CPU、编译器和输入。对本项目的假设是，离线改变 DEFLATE 匹配选择可以减小传输文件，浏览器可沿用现有 gzip 解码路径。两个默认 PLY 的实际节省均低于 0.3%。[发行说明](https://github.com/ebiggers/libdeflate/blob/v1.27/NEWS.md) · [提交](https://github.com/ebiggers/libdeflate/commit/03e9acfc3ab5e80d965b64b9190be20a9c7bafed) · [本地对照](PLY-SHUFFLE.md#只替换-gzip-编码器)

Koo 等在 2026-11-24 发布的预印本按已接收字节预算评估渐进重建，记录部分接收时的画质与解码延迟。论文采用 arXiv 非独占分发许可，论文页面未列出作者代码仓库。本项目的完整 PLY 读取器等到字节全部就绪才交给 Spark。若后续引入渐进输入，可固定相机，在收到相同比例的字节时比较可见画面。本次只实测 CPU 编码、Chromium 解压和现有 WebGL2 查看器，未测 WebGPU、原生 Metal 或 CUDA。[论文 §4 与附录 E](https://arxiv.org/html/2611.32628v1)

## 2026-12-04 · 核对评测数据的场景归属

Kulhanek 与 Sattler 的 NerfBaselines（NeurIPS 2025，arXiv v2 于 2025-10-29 修订，非独占分发许可）研究评测协议差异对结果的影响。作者的 MIT 实现在汇总前读取数据集与场景标识，缺少标识时跳过记录。本项目在应用相机前核对清单和当前选择，可防止把一组合法资产的结果记到另一场景名下。[论文 §4–5](https://arxiv.org/html/2406.17345v2) · [汇总代码](https://github.com/nerfbaselines/nerfbaselines/blob/cde53bda36e65985ca15c79957725a9054fb55b4/nerfbaselines/results.py#L239-L255) · [错配验证](LOAD-CANCEL.md#清单与所选场景错配2026-12-04)

gsplat 在 2026-05-13 的主线提交中按所选场景和迭代目录定位 ZIP 内的 PLY，找不到对应路径就停止。该脚本晚于 v1.5.3（2025-07-04，Apache-2.0）。PlayCanvas SplatTransform v3.13.1（2026-12-02，MIT）的 SOG 读取器则按元数据中的文件名读取位置和旋转纹理。若将来引入 SOG，仍需在外层场景与其相机之间保留相同校验。此次核对发生在 JavaScript 发起模型请求前，只在 Chromium / WebGL2 实测，未测试 WebGPU、原生 Metal 或 CUDA。[gsplat 提交与实现](https://github.com/nerfstudio-project/gsplat/blob/622fbfbbe9516f0645f2b991c11f237e7b1bcd35/examples/download_3dgs_paper_scenes.py#L174-L224) · [gsplat 发行说明](https://github.com/nerfstudio-project/gsplat/releases/tag/v1.5.3) · [SplatTransform 发行说明](https://github.com/playcanvas/splat-transform/releases/tag/v3.13.1) · [SOG 读取器](https://github.com/playcanvas/splat-transform/blob/v3.13.1/src/lib/readers/read-sog.ts#L175-L192)

## 2026-12-03 · 图形设备创建与场景加载

SuperSplat Viewer v1.44.0（2026-11-26，MIT）先等待图形设备创建，再按实际设备选择 WebGL2 或 WebGPU。11-11 的提交移除了 Quest 浏览器临时强制选择 WebGL 的逻辑。按浏览器型号判断可用性容易过时；对于本项目，第一张画布拿到 WebGL2 也不能保证第二张成功，需分别观察两侧的实际创建结果。[发行说明](https://github.com/playcanvas/supersplat-viewer/releases/tag/v1.44.0) · [Quest 变更](https://github.com/playcanvas/supersplat-viewer/commit/78a101876d4d1fb27c1447ad08798c10ebbbd06c) · [设备创建实现](https://github.com/playcanvas/supersplat-viewer/blob/v1.44.0/src/index.ts#L153-L172)

Han 等的 WebSplatter 使用 WebGPU。作者发布入口分别检查浏览器接口和适配器，设备创建失败时显示错误。论文 v1 发布于 2026-02-03，采用 arXiv 非独占分发许可；公开代码核对至 08-29 的 `16bb06e`（MIT）。本次只验证 Chromium 的 WebGL2 创建失败与清理。WebGPU、原生 Metal、CUDA 及自然驱动故障均未测试。[论文](https://arxiv.org/abs/2602.03207) · [作者实现](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/release/main.ts#L9-L38) · [双视图验证](CONTEXT-LOSS.md#webgl2-启动失败2026-12-03)

## 2026-12-02 · 切换时终止旧下载

Zhu 等在 MMSys 2025（3 月 31 日至 4 月 4 日）发表 SGSS。其 WebGL2 客户端会在空间分块的优先级变化时终止旧请求，再按字节偏移续传。论文为 CC BY 4.0，作者仓库在 `6c9e5ee` 未列出项目级软件许可证。本项目按整场景切换，验证的是旧 PLY 响应是否提前关闭。若以后验证分块续传，还需测量切回场景时重复传输的字节。[作者论文 §3–4](https://yaoliu-yl.github.io/publications/mmsys25-sgss.pdf) · [作者实现](https://github.com/symmru/SGSS/blob/6c9e5ee421c08f79aec21d4b2703d711851c7295/web_viewer/http2_priority.js#L1099-L1129)

Spark 在 2026-10-16 的提交中为分页读取传入取消信号，接口允许已取消的读取继续返回结果。2.4.0 于 10-20 发布，采用 MIT 许可。验证本地完整场景时，分别观察浏览器停止传输和迟到 Mesh 的归属。两者均可在 WebGL2 下复现，本次未涉及 WebGPU、原生 Metal 或 CUDA 后端。[Spark 提交](https://github.com/sparkjsdev/spark/commit/9f541e0fdad4278d45e912bd8e15f3105144c7ca) · [发行说明](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) · [分页读取接口](https://github.com/sparkjsdev/spark/blob/v2.4.0/src/PagedSplatsFetcher.ts#L1-L19) · [本地验证](LOAD-CANCEL.md#下载途中直接切换场景2026-12-02)

## 2026-12-01 · 大文件传输中的无损字节重排

Jamalidinan、Cheshmi 的 TDT 通过聚集浮点表示中相关的字节改善通用压缩。论文 v2 发表于 2025-08-08（CC BY 4.0），报告了 CPU/GPU 测量。Apache Arrow 的 C++ Byte Stream Split 有标量与 SIMD 分支；2026-04-28 的提交调整了实现分派，11-03 发布的 26.0.1 可查阅固定版本（Apache-2.0）。本项目以一条 236 字节的顶点记录为单位自行分组，在浏览器 CPU 上还原。Spark 2.4.0（10-20，MIT）仍按 PLY 属性与记录宽度读取完整记录。两个场景的本地解码耗时均增加，办公室的体积收益随块长变号。WebGL2 仅用于核对画面，WebGPU、原生 Metal 和 CUDA 性能未验证。[论文原文](https://arxiv.org/html/2506.18062v2) · [Arrow 提交](https://github.com/apache/arrow/commit/656e8e659b71c9275c351238bc679ec378e49e00) · [发行说明](https://arrow.apache.org/release/26.0.1.html) · [公开实现](https://github.com/apache/arrow/blob/apache-arrow-26.0.1/cpp/src/arrow/util/byte_stream_split_internal.cc) · [Spark PLY 读取器](https://github.com/sparkjsdev/spark/blob/v2.4.0/rust/spark-lib/src/ply.rs#L70-L85) · [本地验证](PLY-SHUFFLE.md)

Koo 等于 2026-11-24 发布 Completion-Aware Compression v1，按已收到的字节预算衡量部分重建质量。本文采用 arXiv 非独占分发许可，原文未提供可核验的作者代码及软件许可。可借鉴其“固定接收字节数时有多少高斯可绘制”的评价口径。当前 gzip 重排在返回完整模型后才绘制，没有提供渐进首帧。[论文原文](https://arxiv.org/html/2611.32628v1)

## 2026-11-30 · 设备丢失后的显示与资源恢复

PlayCanvas Engine 于 2026-09-10 修复 WebGL 上下文丢失期间的 SOG 加载。其 v2.24.3（11-23 发布，MIT）在准备高斯 GPU 数据时监听资源卸载，销毁数据会结束等待设备恢复的任务。手册明确说明渲染暂停后，网络请求和 JavaScript 回调仍可能执行。若引入 SOG 或原地恢复，需分别验证旧请求不会重新发布，以及新模型已具备可绘制内容。当前 PLY/GLB 查看器释放两侧渲染器、撤下旧场景，再由用户刷新。[修复提交](https://github.com/playcanvas/engine/commit/2ffa84bf1e6a096cb7dd0519926aa6bacde0f63f) · [解析器](https://github.com/playcanvas/engine/blob/v2.24.3/src/framework/parsers/sog-bundle.js#L369-L383) · [发行说明](https://github.com/playcanvas/engine/releases/tag/v2.24.3) · [设备丢失手册](https://developer.playcanvas.com/user-manual/graphics/advanced-rendering/device-loss/)

Han 等的 WebSplatter（arXiv v1，2026-02-03）研究 WebGPU 的跨设备渲染。作者项目页以各设备能否完成场景渲染报告可靠性。本项目另测运行途中失去一个 WebGL2 上下文后的显示状态；本机 ANGLE 使用 Metal 后端，原生 Metal、WebGPU 设备替换和 CUDA 均未实测。[论文](https://arxiv.org/abs/2602.03207) · [作者项目页](https://websplatter.github.io/) · [公开实现（MIT）](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be) · [双视图检查](CONTEXT-LOSS.md#故障后残留的场景内容)

## 2026-11-27 · GLB 文件头与场景清单

glTF 2.0 规定 GLB 前 12 字节按小端记录标识、版本和整个容器的字节数。项目锁定的 Three.js r180（2025-09-03，MIT）按声明长度遍历块，在此处拒绝低于 2 的版本。Khronos Validator 在读取时核对版本、尾随字节和最终长度。核对版本为 2026-11-24 的主分支 `40a561d`（Apache-2.0），该提交仅整理文件末尾换行；已发布的预览版 dev.3.10 日期为 2024-10-22。[GLB 规范 §4.4](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#binary-gltf-layout) · [Three.js r180](https://github.com/mrdoob/three.js/releases/tag/r180) · [GLTFLoader](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/loaders/GLTFLoader.js#L1914-L1975) · [Validator 读取器](https://github.com/KhronosGroup/glTF-Validator/blob/40a561dad1bfaee4f1adbcb3d0fb0718fdf6b200/lib/src/glb_reader.dart) · [预览版发行记录](https://github.com/KhronosGroup/glTF-Validator/releases/tag/2.0.0-dev.3.10)

Han 等的 WebSplatter 论文研究 WebGPU 上的排序与绘制。作者的 GLB Worker 先检查标识、版本和 JSON/BIN 块，再读取高斯扩展。代码核对至 2026-08-29 的 `16bb06e`（MIT）。本项目双场景互换还需要对照所选场景清单，文件头本身无法区分两个合法模型。字节检查运行在 JavaScript，可独立于图形后端；此次在 Chromium WebGL2 实测，WebGPU、原生 Metal 和 CUDA 均未测。[论文原文](https://arxiv.org/html/2602.03207v1) · [作者的 GLB 读取实现](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/workers/gltf-worker.ts#L275-L307) · [本地错配与重试](LOAD-CANCEL.md#mesh-响应错配与重试2026-11-27)

## 2026-11-26 · 解码完成后再显示原照片

Photo Tourism §5.2 将选中照片的完整图像与对应相机对齐。这里的显示条件还取决于浏览器解码。HTML 标准规定，图像请求失败或在解码期间换源时，`decode()` 可拒绝；新视角应接管两侧的显示，旧请求的失败也应随之失效。两场景已用损坏 JPEG、延迟响应和快速切换验证。[论文](https://phototour.cs.washington.edu/Photo_Tourism.pdf) · [HTML 标准](https://html.spec.whatwg.org/multipage/embedded-content.html#dom-img-decode) · [实测](PHOTO-THUMBNAILS.md#原照片对照的加载与失败)

SuperSplat Viewer 于 2026-10-22 引入 GSAF 播放器，11-17 发布的 v1.43.3 仍区分播放位置、已显示帧和解码失败。该播放器在 WebGPU 上播放动画，WebGL 显示首帧；本项目的 JPEG 对照由 DOM 管理，已在 Chromium / WebGL2 验证。此项没有 Metal 或 CUDA 性能数据。[作者提交](https://github.com/playcanvas/supersplat-viewer/commit/3aec4aa6cf4b1ac3c9bcf8917db321735ecaf751) · [解码及状态更新](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/src/gsaf/gsaf-player.ts#L132-L186) · [发布说明](https://github.com/playcanvas/supersplat-viewer/releases/tag/v1.43.3) · [MIT 许可](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/LICENSE)

## 2026-11-25 · 视角导航与原图读取

Snavely、Seitz、Szeliski 在 SIGGRAPH 2006 的 Photo Tourism 中用缩略图栏选择照片，再显示选中照片的完整分辨率。作者公开的 Bundler 是 SfM 部分。本项目借鉴浏览方式，未引入其重建代码。[论文 §5](https://phototour.cs.washington.edu/Photo_Tourism.pdf) · [作者项目页](https://phototour.cs.washington.edu/)

SuperSplat Viewer 的浏览器入口分别接收海报和模型 URL，海报可先作为 HTML 图像加载。11 月 10 日的提交调整了不同模型格式的预取分支，11 月 17 日发布的 v1.43.3（MIT）保留独立海报路径。该实现用于场景海报，本项目将类似的资源选择用于照片条；普通 JPEG 解码与 WebGL2、WebGPU、Metal 或 CUDA 渲染后端无关。[相关提交](https://github.com/playcanvas/supersplat-viewer/commit/fa9812e5808cad5ee600c047bc1ddc87e28108ab) · [版本说明](https://github.com/playcanvas/supersplat-viewer/releases/tag/v1.43.3) · [入口实现](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/src/index.html#L85-L96) · [许可证](https://github.com/playcanvas/supersplat-viewer/blob/v1.43.3/LICENSE)

在 pipes 和 office 中，长边 200 像素的导航图降低了实际请求字节；三倍显示尺寸的缩略图存在细节损失。原图按需下载，六个留出视角仍从相同参考 JPEG 评分。实测覆盖 Chromium / WebGL2，其他浏览器及真实 CDN 耗时待验证。[照片条实验](PHOTO-THUMBNAILS.md)

## 实现

| 项目                                                   | 关注点                                            | 当前状态                                                                                                                 |
| ------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [Spark](https://github.com/sparkjsdev/spark)           | 浏览器渲染、排序、LoD、资源生命周期与压缩格式支持 | 当前使用 2.4.0，基础加载与查看已检查；应用层加载取消与回滚有专项测试，分页/LoD 和新格式仍待验证 |
| [Brush](https://github.com/ArthurBrussee/brush)        | 跨平台重建、训练与模型导出                        | 默认模型来自 0.3.0；新版本和参数另建实验                                                                                 |
| [gsplat](https://github.com/nerfstudio-project/gsplat) | 光栅化、训练与内存管理实现                        | 参考；先核对后端和设备条件                                                                                               |
| [COSA-GS](https://github.com/pengpeng-yu/COSA-GS)      | 压缩模型与跨平台解码一致性                        | 待评估；检查实现、许可和浏览器解码成本                                                                                   |
| [Gaussian Splat Lite](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite) | LCC2 流式加载、相机驱动 LoD、共享预算、径向排序 | 1.6.2 已发布；仅作协议与调度参考，当前 SPZ/PLY 资产未接入 |

## 论文

| 论文                                                                                                 | 日期    | 研究方向与本项目关注点                                   |
| ---------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------- |
| [3D Gaussian Splatting for Real-Time Radiance Field Rendering](https://arxiv.org/abs/2308.04079)     | 2023-08 | 表示、优化与光栅化基础；作为实现和测量口径参考           |
| [Mip-Splatting](https://arxiv.org/abs/2311.16493)                                                    | 2023-11 | 多尺度抗锯齿；检查缩放与远近视角中的细节变化             |
| [StopThePop](https://arxiv.org/abs/2402.00525)                                                       | 2024-02 | 排序与视角一致性；关注移动相机中的跳变及计算代价         |
| [Towards Practical Compression of 3D Gaussian Splatting / COSA-GS](https://arxiv.org/abs/2609.30245) | 2026-09 | 压缩与跨平台解码；关注模型体积、解码一致性和本地可实现性 |
| [RDCompGS](https://arxiv.org/abs/2610.19538)                                                         | 2026-10 | 面向图像编码的率失真优化；关注码率、解码成本与画质权衡   |

## 近期结论

### 场景切换与首帧就绪

SuperSplat Viewer v1.43.3（2026-11-17，MIT）在 `firstFrame` 到来时设置 `state.loaded`。引擎可请求 WebGPU 并回退 WebGL2。11-21 的主分支提交更新了主题配色，首帧行为以发布标签为准。本项目以当前请求的两侧模型完成首帧准备作为显示条件。MoQSplat v1（2026-09-16）另有基础几何与后续增强层。如果引入渐进加载，应分别记录目标场景首次覆盖与完整质量。当前页面状态仅在 Chromium WebGL2 验证。[SuperSplat 发布说明](https://github.com/playcanvas/supersplat-viewer/releases/tag/v1.43.3) · [首帧实现](https://github.com/playcanvas/supersplat-viewer/blob/d8c74450e3d4a1be7d669cc5ac0578114a4d8bc4/src/viewer.ts#L422) · [后端选择](https://github.com/playcanvas/supersplat-viewer/blob/d8c74450e3d4a1be7d669cc5ac0578114a4d8bc4/src/index.ts#L153) · [MoQSplat 原文 §II](https://arxiv.org/html/2609.18624v1#S2) · [作者实现](https://github.com/emanuele-artioli/MoQSplat/tree/15e02a669456d767abf5d68f9fb1f909f260dde0)

Spark 11-19 的 SOG 解码提交在 ZIP 预读后丢弃原缓冲，按最多 65,536 个高斯复用属性数组。输入仍累积至 `finish()`，解码后的图像仍同时保留。该提交晚于项目使用的 MIT 版 2.4.0，适合作为以后 SOG/WASM 峰值内存实验的候选。两组默认资产走 PLY 路径，此处没有对浏览器内存或 Metal/CUDA 作实测。[作者解码实现](https://github.com/sparkjsdev/spark/blob/0bca3ab50a4bf7db1c8f7b24aa7a0ecd874583cf/rust/spark-lib/src/sogs.rs#L126) · [2.4.0 发布说明](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)

### WebSplatter：WebGPU 管线候选，不能替代当前 WebGL2 基线

2026-11-07 核对 [WebSplatter 项目页](https://websplatter.github.io/)、[作者代码](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)与 [arXiv:2602.03207](https://arxiv.org/abs/2602.03207)。固定代码主分支 `16bb06e`（2026-08-29，MIT）采用 WebGPU 原生等待无关基数排序、硬件光栅化和按不透明度调整四边形；项目页给出 11 台设备、5 类 GPU、1.1–2.5× 相对存活网页基线和平均 0.07dB ΔPSNR。arXiv 摘要写成 1.2–4.5×，口径存在差异，不能把任一数字当作本项目结果。项目只要求 WebGPU，代码还提供 GLB/SPZ 与 `KHR_gaussian_splatting` 入口；没有当前 Spark WebGL2、ETH3D pipes/office 或本机 Metal 路径的同条件对照。

可行动结论是先把 WebGPU 作为独立后端候选：固定同一 SH3 属性、相机、768 画幅、留出像素和漫游路径，分别记录排序等待、P95 CPU/GPU 提交、画面摘要与 PSNR/SSIM；若浏览器不提供 WebGPU，保留 WebGL2 基线，不做回退混合。当前不复制其排序或着色器代码、不改依赖、不替换默认入口；本轮的生命周期探针仍只覆盖 Spark WebGL2 的资源清理。

### Mesh 纹理源引用与共享所有权

2026-11-09 对照 [Three.js r180 `Source`](https://github.com/mrdoob/three.js/blob/r180/src/textures/Source.js) 与当前 [Spark `ExtSplats.dispose`](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/ExtSplats.ts)：GPU `dispose()` 不等于调用方 CPU 源引用断开，Spark 对自有 DataTexture 还会把 `source.data` 置空。本项目的 GLTF 根拥有其 Mesh geometry、material、texture 和 ImageBitmap，因此 `disposeMeshResources` 将纹理的 `source.data` 置空，再关闭已收集的位图。三组场景切换实测 46 个纹理源均断开，未改变像素摘要。

这不是通用共享纹理的安全证明；若未来引入跨场景材质/纹理缓存，必须改为引用计数或显式所有权，不能无条件置空共享源。当前默认页面没有共享 GLTF 纹理，Three.js 0.180.0 / Spark 2.4.0 依赖未升级。

### 场景切换后的资源边界（2026-11-08 更正）

11-07 版本只检查清理后的活动模型指针，不能单独证明旧资源清理；有关“Worker 已实测释放”和剩余计数归因的描述已撤回。新版[生命周期探针](LIFECYCLE-MEMORY.md)保留旧模型、ExtSplats、纹理与 ImageBitmap：三组旧属性字段清空，18 个高斯纹理各 dispose 一次且 source.data 为空，46 个旧 ImageBitmap 关闭，pipes 初次/回载的首个留出视角摘要一致。新增只丢指针、遗漏关闭/数据清空、重复释放、backing buffer 去重及零长度视图容量回归；完整原始 JSON 与输入摘要保留，不再手录摘要代替原始记录。

`renderer.info.memory` 的 1 个几何 / 3 个纹理仍未归因；本探针没有观测解析/排序 Worker 或驱动回收，也不计量峰值。重新阅读 [WebSplatter arXiv v1 §4.5](https://arxiv.org/html/2602.03207v1#S4.SS5)（2026-02-03，arXiv 永久非独占许可）：其 Windows / RTX 显存观测与当前 Chrome / Apple M5 的对象计数不是同一指标，不能套用收益。作者 [main 16bb06e](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)仍为 08-29，Release 1.0.0 为 08-10，MIT / WebGPU；未在本项目验证独立 WebGPU、原生 Metal 或 CUDA 路径。

### GSL 1.7.0：共享 SH 码本的所有权

2026-11-08 核对 [GSL v1.7.0](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v1.7.0)于 11-06 09:18 UTC 发布，标签 `7774bdd`；最新 main `8534f6f` 为同日 09:23 UTC 的文档修正。新 [3683dfd](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/3683dfd6b870cbe758c540f402e41b542d90aaa4)（11-06 07:51 UTC）使带码本的 RAD/SOG 在普通与流式路径共享 SH 调色板；[ShPalette](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/7774bdd759cff1f77a1ccdf9cbdaaa7782c831a1/src/data/shPalette.js)持有 CPU data，dispose 只退出上传队列并释放纹理，允许缓存块之后重新绑定。IndexedSplats 的共享 storage 与每点 label 必须配套，不能把纹理 dispose 当 CPU 码本同步回收。

该版本同时包含先前记录的 smallest-three 旋转布局；发行说明的属性内存百分比排除了其他渲染/加载开销，并依赖码本大小，不当作当前 PLY 的收益。Apache-2.0、Three.js >=0.187.0，提供 WebGL2/TSL-WebGPU 路径；当前 Three.js 0.180.0 / Spark 2.4.0 不直接兼容，原生 Metal/CUDA 未验证。可行动假设是以后若制作码本资产，按唯一 backing buffer、模型/块所有权、共享码本、GPU 纹理分别记账，并验证留出画质与漫游；当前不移植、不改默认资源。

Spark main / Release 仍为 `ffe210d` / v2.4.0（10-20，MIT），Brush main `1388f74`（10-03）和 gsplat main `512d366`（09-19）未变；没有为版本检查制造升级。

### 静态发布构建：初始化收益不等于首次总等待收益

2026-11-06 完成[无开发转换的静态对照](RELEASE-STARTUP.md)：匹配主线程与 Worker WASM，运行时 gzip 合计 1,139,810 / 1,145,001B。16 份文档、32 次加载中，pipes / office 首次初始化减少 28.45 / 27.10ms，但首次总等待增加 2.60 / 减少 33.45ms；范围有重叠，不作为稳定首开提速。缓存复用总等待减少 32.95 / 32.50ms，96 次画面与 32 组完整属性一致。未改生产依赖或默认资产，下一步测进程冷启动、真实 CDN 和峰值内存，不重复同一热运行时矩阵；论文的基础层可见与本次完整 SH3 提交仍分别记录。

### 上游候选：旋转编码须与初始化测量分开

2026-11-06 核对 Spark main 仍为 `ffe210d` / [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20，MIT），Brush 和 gsplat 最新主分支也未变。Gaussian Splat Lite 最新主分支新增 [4615af6](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/4615af69f7e46fd0f5f713101053645008f04efb)（2026-11-05 06:08 UTC，Apache-2.0），尚未进入最新发行 v1.6.2。[作者编码实现](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/4615af69f7e46fd0f5f713101053645008f04efb/src/data/splatCodec.js)省略绝对值最大的四元数分量，以两个索引位及三个 10 位有符号值打包，改变内部旋转布局和公开工具接口；WebGL/TSL 着色器同步解码。现有文件可重新载入，但不能把新编码字直接交给旧着色器。

该布局属于 WebGL2/WebGPU 源属性和工作缓冲变更，与本地 SPZ 专用 SH 入口无关；当前 Three.js 0.180.0 / Spark 路径没有采用，原生 Metal/CUDA 移植及性能未验证。后续如尝试旋转打包，应独立核对点身份、协方差、全属性与留出画质，不能把不同布局的字节摘要当成同属性控制。本次继续使用既有完整属性，优先验证静态发布构建；复读 [MoQSplat §III–IV](https://arxiv.org/html/2609.18624v1#S3)区分基础层可见、完整质量完成和缓存复用，不采用其剪枝或传输协议。

### 新候选：径向排序键的距离精度

2026-11-04 核对 [Gaussian Splat Lite v1.6.2](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v1.6.2)（2026-11-03，Apache-2.0）及其[发布前后提交差异](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/compare/v1.6.1...v1.6.2)。WebGL 与 WebGPU 的径向排序键从相机距离平方改为距离本身，Rust 快速排序路径同样在量化前开平方；几何上的远近顺序不变，但量化键的相邻值和 `fastSort` 的键碰撞会改变。[WebGL 帧栅栏轮询修复](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/9f8d1562009c816cd3bcdd8115dd7b88ba296292)为 11-03 11:07 UTC 的后续 main 提交，晚于该版本 04:23 UTC 发布时间；2026-11-06 已纠正原先将其混入发布版的描述，两项改动均不能直接作为当前项目排序收益。

本项目当前 `SparkRenderer` 明确设置 `sortRadial: false`，并关闭 LoD，默认管道房/办公室使用完整 PLY；因此不升级依赖，也不把 v1.6.2 的行为移植到 Spark。可行动验证是后续若启用径向排序，固定同一 SH3 模型、相机路径和画幅，分别记录排序等待、P95 帧时间、同视角 PSNR/SSIM 与像素摘要，并在 WebGL2 与 WebGPU 分开测试；不能用静态相机或单次截图证明收益。当前只记录候选，不改代码、默认资源或页面。

### 新候选：LCC2 流式调度与共享 LoD 预算

2026-11-03 核对 [Gaussian Splat Lite v1.6.1](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v1.6.1)（2026-11-02，Apache-2.0）及其 [LCC2 调度文档](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/73b052d4a2b6bee1ca8fe0f77d91129c9e2764c0/docs/Lcc2StreamScheduler.md)。`Lcc2StreamScheduler` 可从 LCC2 索引读取 SOG、SPZ 或 PLY 分块，依据注册相机选择细节，共享 splat budget，并在块失败时对网络错误和 408/425/429/5xx 退避重试；`firstRenderable` 只等待首个可显示覆盖，后续细节继续更新。文档明确指出预算不是严格内存上限，保留细节、环境和淡入期间可能超出，且 `update()` 必须持续调用，即使本帧跳过绘制。

对本项目的可行动结论是：若未来将 pipes/office 转为可分块资产，应同时记录“首个可显示覆盖”“完整 SH3 完成”“CPU/GPU 常驻字节”和失败重试墙钟，避免把渐进首帧或预算目标写成内存峰值。当前两组固定 SPZ/AP16 与 PLY 没有 LCC2 索引和分层模型，WebGL2/Metal 实测只覆盖现有入口；不复制实现、不改依赖、不套用其速度数字。先完成发布包启动和峰值内存验证，再决定是否制作独立 LCC2 转换产物。

Spark 官方按需渲染说明，建议通过 `onDirty` 合并异步排序、LoD 和流式加载的重绘请求，避免静态场景用定时器轮询。当前项目采用同样的失效通知机制，但仍固定使用完整 PLY 和关闭 LoD；版本升级与 LoD 模型另行验证。

### 首次运行时与渐进质量完成

2026-11-02 核对 Spark main 仍为 `ffe210d`（2026-10-20），最新 [v2.4.0 Release](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) 于 2026-10-20 04:13 UTC 发布，说明标题使用 Oct 19；MIT。阅读 [wasm.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/wasm.ts) 与 [SplatWorker.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)：模块导入即启动主线程编译，Worker 共享模块；该机制来自 [#335 / 71b7558](https://github.com/sparkjsdev/spark/commit/71b75587ee432eb179b08c1a67cd745f3ac7d6a0)（2026-05-21），不能当作最新版本新增功能。仅替换 Worker 或预编译候选不能代表其完整首次启动。

本地[首次运行时对照](SCOPED-STARTUP.md)已改用匹配的主线程/Worker 构建：16 个新文档、32 次实际 HTTP 加载中，首次初始化减少 38.90 / 34.20ms，96 次画面与 32 组属性一致。但开发服务转换、未重置的编译/着色器缓存和模型供给节奏均影响总等待；后续[静态发布包验证](RELEASE-STARTUP.md)已完成，真实网络与峰值仍待测量，暂不修改生产依赖。

新读 [MoQSplat v1](https://arxiv.org/abs/2609.18624)（2026-09-16，IEEE MMSP 2026）[§II–IV](https://arxiv.org/html/2609.18624v1)。设计支持空间/语义分层与 SH 增强；实测原型采用单 Track、五个各 20% 的几何子层，以未剪枝渲染为 VMAF 参考，不是原照片 PSNR/SSIM。可行动假设：将“基础层可见”和“完整质量完成”分别计时，不能用较少高斯的首画面代替当前完整配对加载。本项目未实现渐进层、MoQ 或剪枝，未套用其跑分。

[作者代码](https://github.com/emanuele-artioli/MoQSplat/tree/15e02a669456d767abf5d68f9fb1f909f260dde0)最新提交 `15e02a6` 为 2026-09-16 12:42 UTC，无 GitHub Release。已读[缓存实现](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/render/cache.py)：CPU 属性命中后仍可能拼接并移到目标设备，只有特定未变条件复用已组装结果，支持把网络缓存与运行时复用分开测。作者路径为 Python/PyTorch/gsplat、CUDA，Rust 提供 MoQ 传输；未找到可直接接入的 WebGL2/WebGPU/Metal 渲染路径。[pyproject](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/pyproject.toml) 声明 MIT，但固定树没有独立 LICENSE/COPYING；论文页标记 CC BY-SA 4.0，正文另有 IEEE 使用声明。当前仅引用，不复制或再分发其实现；移植前需进一步确认许可与后端。

### 有界初始化与等待代价

2026-11-01 复核 Spark main 仍为 `ffe210d`、最新 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) 发布于 2026-10-20（MIT）。新读固定版本 [SplatPager](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatPager.ts)：通过 `numFetchers` 限制在途分页任务，取消后丢弃迟到结果并在 finally 归还位置。该文件最近提交 [2d1f297](https://github.com/sparkjsdev/spark/commit/2d1f297f20c44b5a064a945dfd31c604a144c1b8) 为 2026-10-16 的 extra 类型整理，不能当作新增取消机制。分页路径与整文件解析不同；这里仅借鉴在创建前限制在途任务的思路，没有启用分页、LoD 或复制分页代码。

新增 [BoundedGS: Memory-Efficient High-Resolution Training for 3D Gaussian Splatting](https://arxiv.org/abs/2610.34233)（v1：2026-10-25 12:00 UTC，截至查阅无新修订，论文 arXiv perpetual non-exclusive license）。阅读[原文 §3.1–3.4](https://arxiv.org/html/2610.34233v1)：顺序处理局部区域以限制同时存活的光栅化前后向缓存，再完成一次整视图更新。这是训练缓存生命周期设计，不能直接解决浏览器加载池；局部 SSIM 的窗口边界也不能据此认为与全图计算完全相同。

[作者实现](https://github.com/XiaoBin2001/BoundedGS/tree/23bca8369a793ab9e29cc2b5d7c5966d4660d850)最新提交 `23bca83`（2026-10-27 09:52 UTC，更新链接），没有 GitHub Release。额外阅读 [image_prefetch.py](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/utils/image_prefetch.py)：线程池与待消费队列均受预取数限制，分别统计后台解码和主线程等待，关闭时取消未运行任务并等待线程结束。其边界支持本项目分别记录排队与初始化耗时的测量方式，不代表能中断已开始的解码。

作者验证环境为 Ubuntu 22.04、PyTorch 2.5.1 / CUDA 12.1、RTX 4090；依赖 CUDA 扩展，没有可直接接入的 WebGL2/WebGPU/Metal 后端。许可[按来源分层](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/LICENSE.md)：原创贡献 MIT，继承的 3DGS / ImprovedGS 和附带依赖保留各自条件，不能将全仓概括为 MIT。未运行训练或移植其代码，不套用论文峰值和质量数字。

本地[初始化排队对照](SCOPED-QUEUE.md)只采用可选的每加载器入口限制。等待请求可取消，已开始任务仍拥有槽位直至实际结束；完整属性和像素保持一致，但重试有额外等待，因此保留实验开关，暂不改默认策略。容量控制与交互延迟必须一并验收。

### 加载池容量与渲染显存分开处理

2026-11-01 重新核对 Spark main `ffe210d` 与 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20，MIT），阅读固定版本 [SplatWorker](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)和 [ExtSplats.dispose](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/ExtSplats.ts)。解析池默认上限四个，释放作业后放回 freelist；模型 dispose 则清空属性数组及纹理 `source.data`。本地[边界测量](SCOPED-MEMORY.md)验证后一行为，并观测串行/受控重叠保留的 WASM 容量为 25.5625 / 51.125 MiB；不能把两者误判为同一类资源，也不能把容量当作实际峰值。后续[排队对照](SCOPED-QUEUE.md)已确认容量降低但增加重试等待，暂不默认采用。

新读 [GSL 808dbfb 完整补丁](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/808dbfb3fc2bd8faa9df1ad9208df2933cd9c564)，确认其 DataTexture CPU 数据和 WebGPU 空闲槽绑定处理；最新提交仍为 2026-10-31，最新 Release 仍为 2026-10-29 的 v1.5.4。Spark 当前 WebGL2 路径已有相应数组清理，不据此增加重复释放代码；GSL Apache-2.0、Three.js >=0.187.0 及后端差异仍适用。

新增 [NVGS: Neural Visibility for Occlusion Culling in 3D Gaussian Splatting](https://arxiv.org/abs/2511.19202v2)：v1 2025-11-24、v2 2026-04-20，CVPR 2026，论文 CC BY-NC-ND 4.0。已读[原文 §3.3、§4.1–4.2](https://arxiv.org/html/2511.19202v2)：先共享资产，再仅为通过剔除的高斯建立实例；这减少渲染阶段 VRAM，不解决加载 Worker 的保留容量。评价以渲染控制为参考、使用组合场景，与本项目原照片留出协议不同。

[作者查看器](https://github.com/UHasselt-DigitalFutureLab/NVGSViewer/tree/0038a9ec8fc1b2ac4c16f90f4123c073336ff274)最新提交 `0038a9e`（2026-04-02，修正拼写）、没有 GitHub Release，主仓 MIT。已读 [rasterization.cu](https://github.com/UHasselt-DigitalFutureLab/NVGSViewer/blob/0038a9ec8fc1b2ac4c16f90f4123c073336ff274/NVGSCudaBackend/NVGSCudaBackend/rasterization/src/rasterization.cu)：视锥检查后依据距离调用 TCNN，再筛选可见实例。实现要求 NVIDIA GPU、CUDA（作者推荐 12.8）和 TCNN/Tensor Core；当前 WebGL2、WebGPU 或 Metal compute 均不能直接使用，未运行或移植。未来可借鉴共享资产与推迟实例分配的思路，但本项目首先解决加载并发；不套用其显存或帧率数字。

### 加载生命周期与渐进首帧的边界

2026-11-01 核对 Spark 最新提交仍为 `ffe210d`、最新 Release 为 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20，MIT）。新读 [#480](https://github.com/sparkjsdev/spark/pull/480) 和 [ea822f9 实现](https://github.com/sparkjsdev/spark/commit/ea822f9841a9d286b2dfb86cb06f27ed104205f6)（2026-10-12）：标记 WASM RuntimeError，并在归还池时替换损坏 Worker；这不提供调用方的初始化取消。项目已[单独修复候选等待](SCOPED-CANCEL.md)，并验证迟到结果释放；没有强行终止共享解析池，也未声称覆盖 trap 或实际内存回收。

新核对 [Gaussian Splat Lite 808dbfb](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/commit/808dbfb3fc2bd8faa9df1ad9208df2933cd9c564)（2026-10-31 08:59 UTC，Apache-2.0）：释放 DataTexture 后清空 CPU 数据，清理 WebGPU 空闲槽的源纹理绑定。最新 [v1.5.4](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/releases/tag/v1.5.4) 于 2026-10-29 发布，其说明为 SH 代码本聚类调整；上述释放补丁在其之后，不能混作已发布内容。[SplatLoader](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite/blob/808dbfb3fc2bd8faa9df1ad9208df2933cd9c564/src/loaders/SplatLoader.js)传递 AbortSignal 并在 finally 清理请求记录，但本地未运行其后端。该项目支持 WebGL2/WebGPU，依赖 Three.js >=0.187.0，与本项目 0.180.0 不可直接替换；Metal compute/CUDA 适配与收益未验证。可行动方向是检查取消后的纹理数组与绑定持有，先测峰值再决定改动，不直接套用清理代码。

阅读 [PRoGS: Progressive Rendering of Gaussian Splats v1](https://arxiv.org/html/2409.01761v1) §3.1、§3.5、§4（2024-09-03；[WACV 2025](https://openaccess.thecvf.com/content/WACV2025/html/Zoomers_PRoGS_Progressive_Rendering_of_Gaussian_Splats_WACV_2025_paper.html)，论文 CC BY-NC-ND 4.0）。它按贡献排序并构造可独立解码的分块；量化边界也须随块提供。评价以完整训练模型为参考，与本项目照片留出评分不同。[作者主页](https://brent-zoomers.github.io/)与论文入口未找到可核验版本/许可的专属代码链接；具体 WebGL2/WebGPU/Metal/CUDA 移植仍待确认。可用前缀和完整配对校验属于不同协议，不能把取消更快、并行下载或降低点数直接称为渐进首帧收益。该文为补充基础参考，未当作新发表结果或启动分块转换。

### 已验证：SH 优化应限制在 SPZ 接收入口

[三组同条件对照](SH-SCOPED.md)发现通用网格判断使 PLY 初始化增加 5.55% / 9.66%。保持原编码和通用批处理方法，新增 SPZ 专用接收入口后，PLY 回到基线范围，SPZ 初始化仍减少 20.28% / 20.24%；120 组属性与 216 次画面一致。WASM 增加 4,237B，生产尚未接入。

2026-10-31 核对 Spark main `ffe210d` 与 v2.4.0 Release（均 2026-10-20，MIT），阅读 [SplatReceiver](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/decoder.rs)、[SPZ 输出](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)和 [ExtSplatsData](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/ext_splats.rs)。[#418](https://github.com/sparkjsdev/spark/pull/418)（2026-09-08，合入 `f43b877`）提供编译期格式/表示/LoD 裁剪，与本地接收入口分流不同；包体收益需另测，须保留 PLY 回退。下一步优先验证专用构建的 HTTP、取消回退与内存边界。

### 新候选：紧凑神经外观与打包 SH

[Compact Neural Appearance Models for Efficient Gaussian Splatting v1](https://arxiv.org/abs/2609.05255)于 2026-09-04 提交；已读[原文 §5.2 与附录 B.3](https://arxiv.org/html/2609.05255v1)，许可为 arXiv perpetual non-exclusive。其 WebGL 查看器先算外观、再异步 CPU 排序与绘制；稳态计时不含排序和上传，不能用于当前初始化结论。

[作者页面](https://fhahlbohm.github.io/efficient-gaussian-appearance/)及[公开代码](https://github.com/nerficg-project/efficient-gaussian-appearance/tree/5235b9b96ccd36f1b87c5b9be84faff45b233fe1)已核验：Apache-2.0，无 GitHub Release，最新 `5235b9b`（2026-10-30）。该提交修复 CUDA 反向传播中不足一组元素时的无符号减法边界，不是浏览器加载优化。[实际 SH 着色器](https://github.com/nerficg-project/efficient-gaussian-appearance/blob/5235b9b96ccd36f1b87c5b9be84faff45b233fe1/viewer/shaders/eval_sh.glsl)按阶使用 7/8/6 位、每场景尺度，与本项目 ExtSplats 共享指数布局不同。

可行动方向是把视角无关计算移到导出阶段，再单独测外观布局和浏览器代价；涉及神经外观时需重新训练并校验画质。作者 CUDA 路径依赖 NVIDIA/Tensor Core，WebGL 路径另行实现；WebGPU/Metal compute 适配未验证。论文的 SH/神经外观压缩比不能直接套到当前 ExtSplats；暂不移植、不引用其速度倍数。

### 已验证：离散 SH 指数计算可减少候选初始化

2026-10-31 重新核对 Spark main `ffe210d`（2026-10-20）与最新 v2.4.0 Release（同日），未升级依赖；阅读 [#465 实际补丁](https://github.com/sparkjsdev/spark/commit/8779cbd8ba07cfed50ff30d50063c358a8743881)及原 `encode_ext_rgb`，保持 ceil 语义。本地[独立候选](SH-GRID.md)对最大绝对值位于 `[0,1]`、步长 `1/128` 网格的输入使用整数指数与 f32 二次幂构造；其他输入保留原 log2/exp2。全部离散三通道组合和额外随机/特殊值校验一致，初始化减少 21.40% / 21.02%，40 组属性与 72 次画面保持一致。

这是固定设备上的 CPU/WASM 加载收益，非 GPU 帧率或冷下载结论。复读 [Visionary v1 §3.4](https://arxiv.org/html/2512.08478v1)的一次预打包路径，不套用其每帧排序跑分。候选尚未接入默认页面；后续 PLY 对照已发现通用分支退化，现以 [SPZ 专用入口](SH-SCOPED.md)继续验证，原通用分支仅保留实验记录。

### 新候选：Gaussian Point Splatting 的压缩属性与后端限制

阅读[作者页面及摘要](https://www.momentsingraphics.de/Siggraph2026.html)（作者版 2026-05-20，SIGGRAPH 2026-07-20）和[公开实现 54d1308](https://github.com/JorisAR/gaussian-point-splatting/tree/54d1308ede68662c9129db5b4af61c26f69499a6)（最新提交 2026-08-19，无 GitHub Release，BSD-3-Clause）。[属性实现](https://github.com/JorisAR/gaussian-point-splatting/blob/54d1308ede68662c9129db5b4af61c26f69499a6/src/core/gaussians/gaussian_types.cuh)按场景 SH 边界构造 CompactSH，再分块复制到 CUDA 缓冲；不同于当前 SPZ 固定网格与 Spark 共享指数，不能直接替换其布局。

作者方法用不透明点、64 位原子操作及随机透明度避开排序，存在噪声/混叠差异；实现明确依赖 NVIDIA、CUDA 12.6 与 CUDA/OpenGL 互操作。未核验 WebGL2/WebGPU/Metal 移植，也未复现其渲染或加载收益。论文 PDF 本次因检索服务文件大小限制未完整读取，论文再分发许可尚未核实；当前只作为后续属性布局与渲染研究线索，不据此改动默认流程。

### 已定位：SH 状态机成为初始化优化重点

2026-10-31 的[固定工具链实验](WASM-INTERNAL.md)将 gzip 写入/刷新与属性状态机分开：SH 为 73.75 / 57.10ms，约占属性处理 79%；80 组属性、144 次画面一致。该阶段包含展开、布局、编码、JS 写回和 drain，尚不能把全部时间归于单个函数。

新读 Spark [#465](https://github.com/sparkjsdev/spark/pull/465)与 [8779cbd](https://github.com/sparkjsdev/spark/commit/8779cbd8ba07cfed50ff30d50063c358a8743881)（2026-10-02，MIT）：共享指数从 floor 改为 ceil，防止颜色通道截断。[当前编码](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/splat_encode.rs)包含 log2/exp2；限定 SPZ 离散 SH 的整数/查表方案仅为下一步假设，须保留向上取整、符号与舍入，先做边界和全属性位级校验，再测无计时构建，不能回退旧量化语义。

复读 [Visionary v1](https://arxiv.org/html/2512.08478v1)（2025-12-09，arXiv 非独占永久发布许可）§3.4、§4.1–4.4；其一次 FP16 预打包和每帧 GPU 工作分开，RTX 4090 / PIX 对 Spark 0.1.10 的帧时不适用于当前初始化。[作者 76a2b93 加载器](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)（2026-10-15，Apache-2.0，未找到 latest Release）直接生成 FP16 SH；格式与 Spark 共享指数不同。当前结论适用 CPU/WASM 解码与 WebGL2/ANGLE Metal 验证，不代表 WebGPU、CUDA 或其他设备收益。

### 已验证：批量数组边界不宜直接套用上游加速倍数

2026-10-31 新读 Niantic [SPZ #74](https://github.com/nianticlabs/spz/pull/74)补丁（2026-04-09 合入，b2a63b9）：Emscripten 导出从逐元素调用改为 typed_memory_view + TypedArray.set。当前 [affd0ec 实现](https://github.com/nianticlabs/spz/blob/affd0ecea7fbb4c265ee119475af7ee5b2997482/src/emscripten/spz-bindings.cc)为 2026-08-05，最新库 v3.0.0 为 2026-05-05，MIT。Spark 2.4.0 / ffe210d（2026-10-20，MIT）的 [ExtSplatsData](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/ext_splats.rs)已经批量传递，不重做同一补丁。

[数组边界实验](WASM-IMPORTS.md)记录复制流量 137,345,116 / 105,201,327B，所计量函数体累计中位数仅 4.40 / 3.50ms；40 组属性、72 次画面控制一致。计时不含全部跨语言、内部计算和插桩开销，不能给出复制成本上界或纯 inflate 占比。当前是 CPU/WASM 解码，WebGL2 经 ANGLE Metal 绘制，非 WebGPU/CUDA 优化。后续已完成[固定构建与内部分段](WASM-INTERNAL.md)，重点转向 SH 状态机；不重复导入矩阵或把流量当峰值内存。

### 后续候选：SH 图形纹理编码

Amir Said、Randall Rauwendaal 的 [GPU-friendly Graphics Texture Coding v1](https://arxiv.org/html/2607.14513v1)（2026-07-16，CC BY 4.0）研究 SH 重排、BC1/BC7 和随机访问。已读 IV、V-A；质量实验用 Compressonator 压解后恢复 SH，不等于当前浏览器已能直接采样压缩 SH 或获得首帧收益。未找到可核验版本/许可的作者完整实现，论文许可不替代代码许可。

WebGL BC7 需核验 [BPTC 扩展](https://registry.khronos.org/webgl/extensions/EXT_texture_compression_bptc/)和数据布局；WebGPU/Metal/CUDA 适配仍未验证。暂不改格式、位宽或训练，待现有初始化瓶颈与质量协议明确后再评估。

### 已验证：Worker 边界不能等同于纯解压或结果复制

2026-10-31 复核 [Spark 2.4.0 / ffe210d](https://github.com/sparkjsdev/spark/tree/ffe210dc0a45d0515a06c9235878108112827d61)（2026-10-20，MIT）及[发行说明](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)。直接阅读 [ChunkDecoder](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/decoder.rs)和 [ExtSplatsData](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-rs/src/ext_splats.rs)：push 内含至多 1MiB 暂存片段的 JS→WASM 复制、解压、属性消费和 JS 数组写回；finish 才完成最后刷新与对象导出，但不是全部结果数组成本。

[32 个正式样本](WORKER-PROFILE.md)定位 push 中位数 146.50 / 111.20ms，占 handler 的 99.3% / 99.8%；结果收尾与往返余量较小。40 组属性、72 次像素摘要一致。插桩后总等待增加 3.90 / 8.40ms，未作生产优化；下一步拆分 push 内部，而非直接改结果导出。WASM 容量保持 25.5625MiB 不代表实际内存峰值或回收；六个 JS 结果数组在其外，分别有 27.5625 / 21.375MiB。当前为 CPU/WASM 解码与 WebGL2 绘制，ANGLE 使用 Metal；未运行 WebGPU 或 CUDA。

### 测量参考：SpeedyGS 的解码成本拆分

[SpeedyGS v1](https://arxiv.org/abs/2607.12656)发布于 2026-07-14，[作者实验室页面](https://vision.nju.edu.cn/29473/list.htm)列为 ACM MM 2026。阅读[原文](https://arxiv.org/html/2607.12656v1) §3.4.1、§4.1.1 与附录 E.4：结构优化与统计编码分阶段，定长编码作为低复杂度候选，解码成本分解到不同模块。它涉及训练、剪枝和量化，不能与当前同属性容器实验互换。

截至查阅时，未找到作者提供且可核实提交/版本及许可的公开实现入口。原文的 arXiv perpetual non-exclusive license 不等于代码许可；论文使用 PyTorch/GPU，具体 CUDA 与 WebGL2/WebGPU/Metal 适配未核实。仅采用分段验证思路，不移植实现、不使用论文速度倍数，不因此启动新的训练或位宽扫描。

### 已采用：关闭 GLTF 解码位图

Three.js 的 `Texture.dispose()` 释放 GPU 纹理，但不会替应用关闭 `ImageBitmap`。GLTFLoader 会优先使用 ImageBitmapLoader，且同一场景可能共享材质和图像源。当前独立加载的 GLB 按场景持有资源；切换或销毁时去重释放 GPU 对象，并关闭对应位图。两组默认场景已复现并验证修复，记录见[资源回收对照](benchmarks/mesh-resources-2026-10-24.json)。

参考：[Three.js 资源释放](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)、[GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html)。

### 加载取消与销毁边界

Spark 2.4.0 的 [#476](https://github.com/sparkjsdev/spark/pull/476) 处理渲染器销毁后仍在运行的排序与 LoD 任务拒绝；该补丁不改变调用方持有的 `SplatMesh.initialized` Promise。当前依赖使用 2.4.0。应用层增加每次加载独立的资源所有权与取消检查，覆盖旧元数据晚返回、旧首帧晚完成、单模型失败及销毁后的回调。不可中断的解析与初始化仍可能继续计算，但其结果到达后会被释放，不能再安装到当前场景。分页/LoD 路径不在这些验证范围内。详见[加载生命周期检查](LOAD-LIFECYCLE.md)。

重新查阅的 [COSA-GS](https://arxiv.org/abs/2609.30245) 涉及率失真训练与跨平台解码，继续保留为独立压缩实验候选；文件压缩率和解码资源回收分别测量。

### 训练候选：gsplat 图片缓存

gsplat 最近的 [image cache 提交](https://github.com/nerfstudio-project/gsplat/commit/512d366b67073d77ca099ede742683c165dfc23b) 报告在 8 张 B200 上将 steady step 从 13.88ms 降至 9.78ms（1.42×），代价是每 rank 约 502MiB 主机缓存和 1.44s 预加载。当前项目只在浏览器查看预训练模型，没有训练数据加载路径，因此不直接移植；后续 Brush 训练实验应单独核对主机内存和端到端时间。

### 已采用：gzip PLY 流式读取

现有 PLY 不改格式，使用浏览器响应流直接解压，并把加载取消信号传入读取与解压阶段。HTTP 已自动解压的响应按原始 PLY 读取。验证范围是完整字节一致性和中断行为，未将其称为 LoD 或渐进渲染；详见[读取验证](MODEL-STREAM.md)。

### 待验证：分块格式与渐进传输

Spark [#463](https://github.com/sparkjsdev/spark/pull/463)（2026-10-16 合并）将分页内容获取抽象成 FetchSource，适合后续探索分块读取。当前完整 PLY 不是分页资源，不能直接以该接口替换并宣称首帧收益。

[SPZ 官方实现](https://github.com/nianticlabs/spz)采用 MIT 许可；查阅版本 [affd0ec](https://github.com/nianticlabs/spz/commit/affd0ecea7fbb4c265ee119475af7ee5b2997482)（2026-08-05）的说明包含 SPZ v4 的 ZSTD 压缩及属性量化。转换会涉及精度与坐标约定，需要独立测试 SH3、解码耗时和留出画质，当前尚未转换默认模型。

[SplatStream](https://arxiv.org/abs/2607.25971)（2026-07-28，v2 更新于 07-29）研究动态 GS 的质量/分辨率分层、重要性分包和自适应传输。分包思路值得研究，但其动态编码与传输系统不能直接等同于本项目的静态 PLY 流式解压；暂列研究候选，不记录为已实现收益。

### 已采用：区分页面缓存与永久离页

浏览器的 `pagehide.persisted=true` 表示文档计划进入 bfcache，不能直接按永久销毁处理。当前页面保留已就绪且上下文有效的查看器，返回时重新请求绘制；普通离页则中止评测并释放资源，监听在首次异步加载前安装。未就绪或失效的缓存视图恢复时重载。

[Google 的 bfcache 指南](https://web.dev/articles/bfcache)（页面更新于 2026-10-16）和 [MDN pagehide](https://developer.mozilla.org/en-US/docs/Web/API/Window/pagehide_event) 用于确定事件语义；[Spark 按需渲染](https://sparkjs.dev/docs/on-demand-rendering/) 用于恢复时的重绘请求。合成事件回归已通过；静态构建的实际导航得到 `persisted=false`，尚不能给出真实缓存命中下的性能结论。详见[页面生命周期记录](PAGE-LIFECYCLE.md)。

### 暂缓：同时关闭两侧绘图缓冲保留

在 Spark 2.4.0 / Three.js 0.180.0、Apple M5 / Chromium 153 上完成 ABBA 对照。全部留出像素一致，但办公室 3DGS 的 GPU 时间没有稳定收益，Mesh 时间增加，故保留默认值。仅调整高斯上下文可另建实验。详见[耗时、画质与原始样本](DRAWING-BUFFER.md)，此次 GPU 查询不覆盖完整浏览器合成成本。

### 待验证：WebSplatter 的不透明度边界

[WebSplatter 论文 v1](https://arxiv.org/html/2602.03207v1)发表于 2026-02-03；[作者主页](https://websplatter.github.io/)列为 ACM Multimedia 2026，标题与 v1 有调整。查阅[公开实现 16bb06e](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)（2026-08-29）及 [1.0.0 发行](https://github.com/websplatter/WebSplatter/releases/tag/1.0.0)（2026-08-10，未附发行说明），代码为 MIT。论文与新版主页的设备集合、速度数字不同，均不作为本项目结果。

其 [WGSL 绘制实现](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/shaders/gaussian_render_conic.wgsl)按峰值不透明度收紧 quad，减少最终低于 alpha 阈值的片元；排序则采用分阶段 WebGPU compute，避免跨工作组自旋等待。后者需要 WebGPU，不能直接接入当前 WebGL2 Spark；Apple 设备还需浏览器支持 WebGPU/Metal 后端，不依赖 CUDA，当前未运行该实现。

可行动假设是先在现有 GLSL 光栅化中评估等阈值的不透明度边界，而非更换整个后端。已核对 [Spark 2.4.0 顶点着色器](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/shaders/splatVertex.glsl)：普通高斯仍以 `maxStdDev` 定义覆盖范围，另做低 alpha 剔除。其默认 `minAlpha=0.5/255`，普通衰减为 `exp(-0.5*r²)`，与 WebSplatter 的坐标和阈值不同，不能直接复制半径公式。候选需限定普通高斯与默认 falloff，保留抗锯齿后的 alpha、现有最大半径及精度边界，并对全部留出视角和移动路径核对像素差异。尚未实现或测得收益。

### 已修复：评测的迟到参考图像

应用在参考照片解码期间可能被取消或销毁。Spark 的内部释放处理不覆盖该 Promise；现在在图像返回后检查评测信号，且不再恢复已销毁的查看器。实际模型的闸门测试复现旧版多余绘制和相机操作，修复后均为 0，详见[取消检查](QUALITY-CANCELLATION.md)。

同时核对了仍标为 open 的 [Spark #408](https://github.com/sparkjsdev/spark/issues/408)：几何释放修复 [#410](https://github.com/sparkjsdev/spark/pull/410)已于 2026-09-21 合并，当前 [2.4.0 源码](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)的 `dispose()` 已释放 geometry 和 material，故不再额外补写同一清理逻辑。该判断来自当前实现，未声称所有内存泄漏均已消除。

### 测量参考：重建系统的任务边界

[Gaussian Splatting for Real-Time Scene Reconstruction: Methods, Systems, and Trade-offs](https://arxiv.org/abs/2610.17513)（v1，2026-10-13，论文 CC BY 4.0）在第 4.2–4.3 节区分已有模型渲染、场景生成、更新与训练成本，并要求一致的输入、设备和计时范围。它是综述；正文未发现配套评测仓库入口，本次没有移植代码或验证其跨方法结果。该测量口径适用于当前 WebGL2，以及后续 WebGPU/Metal/CUDA 实验；具体后端收益仍须独立测量。

对本项目的直接约束是：取消路径只报告避免的无效绘制/读回次数；后续加载实验单列下载、解码、初始化与首帧，不用稳态 FPS 代替交互等待时间。

### 已采用：解码流中的文件头校验

重新核对 [Spark 2.4.0 的 SplatLoader](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)后，保留应用先解压、再显式按 PLY 初始化的路径；gzip 魔数只能确认容器，不能确认解码内容。当前在解码流中提前检查 PLY 签名，避免错误响应必须读到末尾才失败。分块源对照与预读限制见[记录](PLY-HEADER.md)，未新增正常加载耗时或内存峰值结论。

### 压缩候选：KISS-GS / SOG-XT

[论文 v1](https://arxiv.org/abs/2608.26948)发表于 2026-08-27、收录 ECCV 2026，arXiv 使用非独占永久发布许可。研究把高斯精简、图像编码和可选微调分开，SOG-XT 将属性和 SH 码本存为图像；后续若验证，须先固定高斯数量与 SH3，仅评估编码，再单列剪枝与微调的画质代价。

[作者主页](https://fraunhoferhhi.github.io/KISS-GS/)仍标注完整代码待发布，但提供[独立 NumPy 解码器](https://fraunhoferhhi.github.io/KISS-GS/decode_sogxt.py)；已阅读附录 6.9 和脚本，依赖 NumPy、Pillow、PyYAML，解码本身无需 CUDA。下载响应的修改时间为 2026-09-03，SHA-256 为 `05ddc2cb9a243ffc5a231cee987cd0aa4e0d28230a8d537c0cd8dab051876573`，脚本未附明确代码许可。

[公开仓库 24e78b5](https://github.com/fraunhoferhhi/KISS-GS/tree/24e78b5c29f32a70a7802cc5dd0ada15e70bb6b0)只有项目页 README，链接至 [ffsplat](https://github.com/w-m/ffsplat/tree/3fb6444c5faed6de9aa55fa2313df6c2a4104193)（当前 main 提交 2025-07-10，Apache-2.0，快速启动要求 CUDA 12.x）。该旧版框架不能直接视为论文完整实现，其许可也不能自动套用于独立脚本。本项目暂未复制代码、转换模型或运行训练。

浏览器图像解码思路可用于未来 WebGL2/WebGPU 上传路径，但 SOG-XT 不等同于 Spark 已支持的 SOGS，仍需属性、SH 布局和量化兼容验证；Metal 训练支持也未验证。下一步条件是取得可核实许可的实现与格式版本，再测相同模型的压缩体积、解码时间、CPU 内存峰值和全部留出画质，不使用论文压缩倍数作为本项目成绩。

### 已采用：画布尺寸检查与相机重绘分开

Three.js r180 的 [setSize 实现](https://github.com/mrdoob/three.js/blob/r180/src/renderers/WebGLRenderer.js)每次都会给 canvas 宽高赋值。[Spark 当前 2.4.0 实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)（2026-10-20，MIT）从渲染器读取 drawing buffer 尺寸；[按需渲染说明](https://sparkjs.dev/docs/on-demand-rendering/)要求相机改变和异步结果到达后继续绘制。应用现在只去掉相同尺寸的重复设置，保留这些失效通知。实测照片切换每侧 2 次降为 0 次，画质不变，详见[对照记录](VIEW-RESIZE.md)；未把调用数下降等同于 GPU 加速。

### 暂缓：随机光栅化与时序神经降噪

[Ultra-fast Neural Inference for Stochastic Gaussian Splatting Denoising](https://arxiv.org/html/2609.25604v1)（v1，2026-09-22，arXiv 非独占永久发布许可）通过随机采样去掉排序/混合，再用历史重投影、双路 EMA 和神经置信度降噪；论文在随机 2DGS 上验证，并明确仍与有序混合存在 PSNR 差距。

第 5.1 节实现使用 PyTorch、SlangPy 与 NVRHI/Vulkan，在 RTX 3090 上测量；不能据此推断 WebGL2、WebGPU 或 Metal 的收益。正文称补充材料提供代码，但当前 arXiv 页面没有可核实版本和许可的作者仓库入口，本项目尚未移植。其逐高斯额外参数和多帧历史也超出当前标准 SH3 PLY 路径。

对后续实验的约束是：相机/分辨率变化后的历史有效性和静止画面的收敛帧数必须单独检查。当前按需渲染会在没有新结果时停帧，若换成随机渲染，不能只比较单帧吞吐而忽略噪声、收敛和持续绘制开销。先保持现有有序渲染，优先完成加载与移动相机分段测量。

### 已采用：将模型初始化与首帧准备分开计时

Spark 2.4.0（最新发行 2026-10-20，MIT）的 [SplatMesh.initialized 实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatMesh.ts)覆盖模型解析与生成器初始化；首帧绘制和异步排序仍由渲染路径驱动。应用现在独立记录这两个阶段，以及并行模型读取、GLB 解析和总等待，失败或过期请求不发布记录。详见[计时边界与本地样本](LOAD-TIMING.md)。

重新核对 [#321](https://github.com/sparkjsdev/spark/issues/321)（2026-04-24 创建，当前 open）及 [FetchSource #463](https://github.com/sparkjsdev/spark/pull/463)（2026-10-16 合并）：脚本/Worker 的初始化与分块模型读取是不同层次的等待，现有 load() 记录不覆盖脚本下载，也不能代表分页初始视图。后续网络实验须另列导航起点和缓存控制。

### 待验证：LMG 的分层就绪边界

[LMG: Efficient Streaming of Layered Mesh–Gaussian 3D Scenes](https://doi.org/10.1145/3793853.3795764)发表于 MMSys 2026（Crossref 出版日期 2026-04-04、在线 04-06）；[作者主页](https://aiins-nthu.github.io/LMG/)说明先交付可交互 Mesh 基础层，再按可见性加载 Gaussian 增强层。其模型是联合训练的混合表示，与本项目两个独立重建结果不同。

已阅读[公开实现 2ab8767](https://github.com/SYJINTW/layered-mesh-gaussian/tree/2ab8767a3db44c2e7adfd63cb983ee652d2cbf90)（2026-04-11）中的安装说明、Mesh-Gaussian renderer 和许可。实现依赖 CUDA（安装说明测试 11.7）、PyTorch、自定义高斯光栅化及 Mesh 深度/颜色合成；使用限制于非商业研究/评估的 Gaussian-Splatting 许可，并非 MIT。未复制实现或训练模型；当前 WebGL2 路径不能直接调用，WebGPU/Metal 适配未验证。

可行动结论是后续分页或低精度预览实验必须分别报告“基础视图可交互”和“完整目标画质就绪”，并固定画质预算。现在只测完整模型就绪，不能从论文分层传输结果推导当前 PLY 的收益；更不能把它作为传统 Mesh 与 3DGS 的独立公平对照。

### 暂缓：按解压长度预分配缓冲

在原 PLY/gzip 格式上完成 32 次串行 A/B/B/A 对照，完整输出哈希一致。预分配在已解压内存输入上减少约 2ms，gzip 输入差值仅约 1–2ms且范围重叠，未证明首帧或峰值内存改善，默认加载器保持原样。详见[实验与复现](READ-BUFFER.md)。当前主要等待仍值得从解压成本与格式入手研究。

核对 [Spark 当前 SplatLoader](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)（2.4.0，2026-10-20，MIT），`fileBytes` 路径还会复制输入后交给 Worker；因此当前读取器局部实验不代表整个初始化链的分配次数。公开 stream 接口可请求下一块，但与模型解码、取消和进度的整合需要独立验证。

### 压缩候选：SpeedyGS 的编码复杂度取舍

[SpeedyGS](https://arxiv.org/html/2607.12656v1)（v1，2026-07-14，arXiv 非独占永久发布许可）将量化/剪枝的结构形成与后续统计编码分开；第 3.4 节比较按通道固定比特宽度和学习式自回归编码。对本项目有用的假设是较简单的解码可能抵消更大文件的传输成本，需以目标网络和设备的总就绪时间验证，不能只比较文件大小。

当前论文页面未提供可核实版本和代码许可的作者仓库，定向检索也未找到对应实现；没有移植或复现论文数字。其训练和学习式编码并非当前浏览器 PLY 读取流程，WebGL2/WebGPU/Metal 及 CUDA 的可复现实现条件仍未确认，暂不进入默认资产转换。后续若取得实现，应固定照片与相机，分别列出量化/剪枝画质代价、解码、上传和首帧成本。

### 暂缓：默认 SPZ3 属性量化

当前 Spark 2.4.0（2026-10-20，MIT）的 [SPZ API](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/spz.ts)只写 SPZ2/3；[SPZ4 读取补丁](https://github.com/sparkjsdev/spark/pull/484)于 10-15 合并。Niantic 的 [v3.0.0 库发行](https://github.com/nianticlabs/spz/releases/tag/v3.0.0)（05-05）包含 SPZ4 文件格式；库标签和文件版本不可混淆。参考库当前提交仍为 [affd0ec](https://github.com/nianticlabs/spz/tree/affd0ecea7fbb4c265ee119475af7ee5b2997482)（08-05，MIT）。

已用 Spark 浏览器转换器独立生成两场景 SPZ3，保持点数与 SH3；但[编码器](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)量化位置、颜色、不透明度、尺度、旋转与 SH，SH1 用 5bit、SH2/3 用 4bit。16 次内存输入加载和全部六个留出视角验证显示：文件减少约 89%，加载等待下降，但平均 PSNR 分别降低 0.692/0.758dB。默认模型不替换，完整[参数、耗时及截图](SPZ-FORMAT.md)保留。

本次只验证 WebGL2 + CPU/WASM 解码、ANGLE Metal 绘制，不依赖 CUDA，也没有改成 GPU 驻留压缩或 WebGPU。后续先分离各属性量化误差，或用参考 SPZ4 编码器调整精度，再测目标网络端到端等待；不能把多流容器支持解释成当前浏览器已并行解码，或将文件缩小等同显存节省。

### 候选：GPU 纹理编码与传输压缩分开

[Compression of 3D Gaussian Splatting Data Using GPU-friendly Graphics Texture Coding](https://arxiv.org/html/2607.14513v1)（v1，2026-07-16，CC BY 4.0）研究按颜色分组后的 BC1/BC7 SH 编码和随机访问。第 V-A 节使用 AMD Compressonator 编解码 SH；其余属性保持浮点，论文图像 PSNR 对照原始渲染，并非留出照片分数。

论文及定向检索未找到可核实版本、许可证的作者完整仓库，尚未移植；第三方编码工具也不能代替论文完整实现。可行动假设是单独比较传输容器和渲染驻留表示，检查上传后是否仍展开，分别测 CPU 解码、GPU 内存与画质。WebGL2/WebGPU 的纹理格式能力以及 Metal/CUDA 后端条件需独立验证，不能从论文画质表推断当前 Spark 的运行性能。

### 已验证：SPZ3 的 SH 属性误差

[属性对照](SPZ-ATTRIBUTES.md)保持高斯数、相机、完整 SH3 和 768 长边不变，以原始/压缩的其他属性与 SH 做四组组合。恢复原始 SH 后 pipes / office 的平均 PSNR 相对完整 SPZ 回升 0.522 / 0.462dB，仍低于原始 PLY；20 组复制控制逐像素一致。优先验证高精度 SH 的实际文件体积与画质，不将内存混合属性当作已实现压缩收益。

核对 Spark 主分支仍为 [ffe210d](https://github.com/sparkjsdev/spark/commit/ffe210dc0a45d0515a06c9235878108112827d61)（2026-10-20，2.4.0）。[SH 共享指数修复 #465](https://github.com/sparkjsdev/spark/pull/465)已于 10-02 合并，当前版本已包含。另确认 [GsplatArray](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/gsplat.rs)采用半精度中间属性，并固定返回抗锯齿标志 true；[SPZ 解码](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)未将 bit 0 应用成渲染选项。因此属性对照覆盖整条转换路径，不能将损失全部归到 SPZ 单一量化步骤。代码 MIT，实际验证 WebGL2 / ANGLE Metal；没有 CUDA 或 WebGPU 实验。

### 待验证：以图像失真约束 SH 压缩

[Transforming Harmonic Coefficients for 3D Splat Compression](https://arxiv.org/abs/2609.15735)（Tam Thuc Do、Philip A. Chou、Gene Cheung；v1，2026-09-14；论文 CC BY-NC-ND 4.0）从图像空间误差出发讨论 SH 正交化与 KLT。[正文第 4.1 节](https://arxiv.org/html/2609.15735v1#S4.SS1)实验基于稀疏体素、RAHT、量化和 ANS，不能直接视作 Spark 高斯实现。正文未提供匹配实现链接，本次检索也未找到可核实的作者公开代码及代码许可；WebGL2/WebGPU/Metal/CUDA 支持均未验证。

可行动方向是先在本项目的固定画面上检验 SH 精度，避免仅用系数均方误差决定压缩参数。若后续估计变换，限定训练相机拟合，留出视角不参与调参；作者报告的收益不作为本项目结果。

### 已验证、暂不采用：SPZ3 的 8 位 SH 文件

[实际文件对照](SPZ-SH8.md)仅替换 SH 字节，原 5/4 位量化控制全部复现，非 SH 字节完全不变。两场景平均 PSNR 相对原 SPZ 回升 0.520 / 0.461dB，候选为 11.96 / 8.51MiB；但六个留出视角仍低于原始 PLY，默认不替换。8 位候选已接近恢复原始 SH 的组合，下一步优先拆分其他属性，暂不继续搜索 SH 位宽。

本次仍按 [Spark 2.4.0 / ffe210d](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)（2026-10-20，MIT）核对编码；[Niantic 主分支 affd0ec](https://github.com/nianticlabs/spz/tree/affd0ecea7fbb4c265ee119475af7ee5b2997482)仍为 2026-08-05、MIT。文件缩小约 81% 不代表新的加载、首帧、显存或 GPU 性能收益；本次只验证 Spark 解码、WebGL2 / ANGLE Metal 绘制，没有验证其他解码器、WebGPU 或 CUDA。

### 暂缓：CCT-GS 的学习式 SH 压缩

[CCT-GS: Codec-Compatible Learned Compression for 3D Gaussian Splatting](https://arxiv.org/abs/2610.26920)的 v1 提交于 2026-10-17，页面注明收录 IEEE VCIP 2026，论文为 arXiv 非独占永久发布许可。[原文](https://arxiv.org/html/2610.26920v1)将 45 个 SH-AC 通道编码为 15 通道潜变量，再用 HEVC 编码属性图；LoRA 适配还需传输场景相关权重。实验使用 RTX 4090、HM18.0 与 DeepCABAC，不能据此推断浏览器的解码或上传收益。

论文摘要链接公开实现，但截至 2026-10-27，[作者仓库 73c4f3e](https://github.com/yfffffy/CCT-GS/tree/73c4f3e917a7ea0938180935bd7b62cdcbebb0fe)（提交 2026-10-16）只有 README，明确表示代码和预训练模型待发布，未附代码许可证。未复制实现、训练或复现论文跑分；WebGL2/WebGPU/Metal 适配没有证据，CUDA 可复现实验也需等待代码与依赖。

后续进入实验的条件是取得有许可的编码器、解码器和权重，再将共享解码模型、LoRA、属性图的总传输量与解码成本一起测量。若需要场景适配，只使用训练视角；当前先完成非学习式属性误差定位，避免仅凭单个压缩文件大小判断可部署性。

### 已定位：SH8 文件中的不透明度误差

[非 SH 属性对照](SPZ-NONSH.md)固定 SH8，逐项恢复位置、DC 颜色、不透明度、尺度和旋转。只恢复不透明度，pipes / office 平均 PSNR 回升 0.171 / 0.306dB；其他单项影响较小且不总是改善。80 次画面、20 项复制控制及全部不透明度字节复现通过；两个场景都没有正值被量化成零。当前是内存诊断，没有对应新文件大小或加载时间，默认仍保留 PLY。

继续核对 [Spark 主分支 ffe210d](https://github.com/sparkjsdev/spark/commit/ffe210dc0a45d0515a06c9235878108112827d61)（2026-10-20）、[2.4.0 发行](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)、[SPZ 编码](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)及[扩展属性布局](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/utils.ts)，MIT。当前非 LoD 路径的 alpha 使用均匀 uint8；下一步先验证保留较高精度 alpha 的实际存储和浏览器解码成本，不能直接将诊断组合称为标准 SPZ3。已验证 WebGL2 / ANGLE Metal；WebGPU、CUDA 和跨解码器互操作未验证。

### 待验证：PLEDGE 的属性约束边界

[PLEDGE](https://arxiv.org/abs/2610.17605)（v1，2026-10-13，arXiv 非独占永久发布许可）按位置、形状、颜色和不透明度约束组织渐进量化。[原文](https://arxiv.org/html/2610.17605v1)明确：不透明度仅有参数误差约束；合成颜色的界限要求几何和 alpha 固定；默认剪枝处于保证范围之外。论文使用 A100 编码并以 gsplat 重渲染，正文和定向检索未找到可核实的作者代码版本及许可。未移植或复现数字，WebGL2/WebGPU/Metal/CUDA 的可复现实现条件未确认。

对当前实验的约束是：alpha 数值误差小并不能替代最终画质检查；若后续采用渐进或裁剪，须分开报告缺失高斯和参数量化的代价。先完成固定点数下的高精度不透明度文件验证。

## 后续研究记录

记录新增来源时注明论文日期或仓库 commit/tag，以及与当前瓶颈的关系。进入实现前，补充最小实验、对照设置和可验证指标；完成后链接对应 CHANGELOG 或实验报告，标明采用或暂缓的理由。

优先验证现有渲染器能够支持的局部改进。涉及新训练流程、格式或 GPU 后端的方案，先在独立实验中验证兼容性和收益。


### 已验证、待接入：SH8 的高精度不透明度附加文件

[AP16 文件实验](SPZ-ALPHA16.md)将原始 Spark 解码的 binary16 不透明度独立 gzip 存储，绑定准确的 SH8 文件 SHA-256 与点序。合计 12.47 / 8.90MiB，20 个画面完全复现此前诊断，附加处理 7.40 / 4.80ms；完整加载只测暖运行时、内存输入，未测冷/热网络和内存峰值。它是自定义附加格式，不能宣称为标准 SPZ3 或通用解码器能力。默认仍为 PLY，下一步验证候选加载的取消、回退、解压上限与缓存。

核对 [Spark 2.4.0 主分支](https://github.com/sparkjsdev/spark/commit/ffe210dc0a45d0515a06c9235878108112827d61)仍为 2026-10-20 的 ffe210d，MIT；按 [ExtSplats 作者实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/ExtSplats.ts)在首次绘制前恢复低 16 位并触发纹理上传，其他属性不变。实际使用 WebGL2 / CPU-WASM / ANGLE Metal；没有 WebGPU、CUDA 或手机测试。

### 候选：MesonGS++ 的总码流核算与分属性精度

[MesonGS++](https://arxiv.org/abs/2604.26799v2)于 2026-04-29 提交 v1，05-07 更新 v2，论文 CC BY-NC-SA 4.0。[正文 III-D 至 III-G](https://arxiv.org/html/2604.26799v2)联合考虑属性精度、点保留量与存储预算；其体积核算包括几何、属性、码本和元数据。可行动启示是先验证属性敏感性，并统计全部实际文件，而非仅按位宽估算或只计主码流；不直接采用论文压缩率。

截至 2026-10-27，[作者仓库最新提交 0004153](https://github.com/mmlab-sigs/mesongs_plus/commit/0004153458b73387e0044b6f553f62116117388d)为 05-07（增加结果表），没有 GitHub Release。[qbit_search_tool.py](https://github.com/mmlab-sigs/mesongs_plus/blob/0004153458b73387e0044b6f553f62116117388d/splatwizard/model_zoo/mesongs_plus/qbit_search_tool.py)实际生成属性流和元数据，再读取 ZIP 大小校正预算。根目录许可证为 MIT，仓库另含第三方组件的独立许可，不能据此概括全部依赖。

作者安装路径使用 PyTorch 2.4.0 + CUDA 12.1、CUDA 扩展及外部 G-PCC `tmc3`；未见 WebGL2/WebGPU/Metal 的等价运行路径。当前机器未运行该编码器或搜索，不把其 CUDA 结果当作浏览器收益。若后续移植，先核对所有依赖许可、顺序一致性、解码器大小及总耗时，任何重要性估计或拟合仅使用训练视角。此时优先完成已有 AP16 候选的可靠加载。


### 已验证、待接入：AP16 响应流取消与完成边界

[CPU 读取验证](ALPHA16-STREAM.md)新增按已知点数限定长度的流式读取器，支持原始 gzip 与 HTTP 已展开的 AP16，完整校验和取消检查后才写回。旧路径取消后仍会写入的合成用例已复现，新路径保留目标数组；真实文件解码位一致。没有占用正在被其他训练任务使用的 GPU，也没有据此新增画质或性能数字。模型加载事务、回退和真实缓存仍待接入。

截至 2026-10-27，Spark 最新仍为 [ffe210d / 2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（发布 10-20，MIT）。[SplatLoader](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)的流选项与 Worker `nextChunk` 路径没有向调用方提供 AbortSignal 参数；因此不能把自有响应流的取消视为已经终止 Spark 的模型初始化。后续应隔离请求所有权，并清理迟到结果；不修改或重复实现已有渲染器释放修复。

### 候选：MoQSplat 的接收状态与完整数据发布

[MoQSplat](https://arxiv.org/abs/2609.18624) v1 为 2026-09-16，页面注明 IEEE MMSP 2026，arXiv 标注 CC BY-SA 4.0。[正文 III 节](https://arxiv.org/html/2609.18624v1)区分缺失、下载中和缓存完成状态，接收中断后重新请求，使用已有层维持显示。对当前附加属性的启示是数据完成之前不发布，取消不修改现有模型；这是待接入事务的设计假设，不等于采用该论文的渐进表示。

[作者仓库](https://github.com/emanuele-artioli/MoQSplat/tree/15e02a669456d767abf5d68f9fb1f909f260dde0)最新提交为 15e02a6（09-16），没有 GitHub Release。已阅读 [client.py](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/transport/client.py) 的接收与断开、[cache.py](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/render/cache.py) 的缓存边界；客户端读取完整消息再解码/写缓存，断开时取消接收任务。[包元数据](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/pyproject.toml)声明 MIT，但仓库没有独立 LICENSE/COPYING 文件，未复制作者代码。

作者路径为 Python/PyTorch/gsplat 与 CUDA、MoQ/QUIC 组件，论文使用 NVIDIA GV100；没有验证 WebGL2/WebGPU/Metal 等价实现。当前静态 Pages 没有引入中继或新服务；没有复现其网络跑分，后续需要将传输、缓存、解码和 GPU 上传的完成状态分别验证。


### 已验证：候选文件配对、迟到初始化与回退

[独立加载验证](PAIRED-MODEL.md)把流式 AP16 与真实 Spark 模型连通：固定 SPZ/原始 AP16/解压后 PLY 三份摘要，发布前核对点数与 SH3；取消不回退，迟到初始化释放后拒绝。30 个画面和 12 个模型释放记录通过，默认网页未变。真实缓存、冷/热首帧及峰值内存仍待测，不能把 dispose 次数当作显存回收量。

重新核对 [Spark 2.4.0 / ffe210d](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20，MIT）。[#392](https://github.com/sparkjsdev/spark/pull/392)于 08-24 合并，改动 [SplatPager.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatPager.ts)：PagedSplats 释放时取消 fetch，获取结果后再次检查中止状态。它不是普通 `SplatMesh.initialized` 的取消 API；当前实验仍等待初始化结束，再按所有权释放。已测 WebGL2 / ANGLE Metal，未测 WebGPU 或 CUDA。

### 候选：ProGS 的版本清单与完整前缀

[ProGS: Towards Progressive Coding for 3D Gaussian Splatting](https://arxiv.org/abs/2603.09703) v1 提交于 2026-03-10，论文 CC BY-SA 4.0。[正文 III 节](https://arxiv.org/html/2603.09703v1)通过八叉树父子依赖组织渐进层级，低层画质需要单独训练约束。此处与 Zhiye Tang 等人的 ProGS 对应，不混同其他同名缩写项目。

[作者公开实现 f0e7b5d](https://github.com/ZhiyeTang/ProGS-Official/tree/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9)于 08-28 发布源码，截至 10-27 无 GitHub Release。[artifact.py](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/progs/artifact.py)检查格式版本、文件存在性、字节数和 SHA-256；[model_codec.py](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/progs/model_codec.py)在解码前校验所需前缀文件和模型配置。可行动启示是分别验证每个依赖文件的身份，不能只检查主文件或 URL；本项目已增加 AP16 自身摘要，尚未采用其渐进表示。

作者环境为 Ubuntu / PyTorch 2.1.2 / CUDA 12.1 / RTX 4090，含本地 CUDA 扩展和神经解码组件，没有验证 WebGL2/WebGPU/Metal 路径。根 [LICENSE.md](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/LICENSE.md)为 Gaussian-Splatting 研究/非商业许可，子模块另有许可证，并非 MIT。未复制作者实现、安装编码器或复现论文性能；若未来评估渐进数据，应先核对依赖许可、完整前缀的总字节与解码成本。

### 已验证：HTTP 缓存身份与文件摘要的不同作用

[真实 HTTP 实验](HTTP-MODEL.md)确认，长期有效的固定 URL 可能持续返回旧 AP16；摘要校验能阻止错配显示，但重复加载仍回退。实验清单采用包含内容摘要的新 URL 后正常加载并缓存。两场景 304、断连与取消也通过，尚未验证 CDN 或首帧速度。后续应先发布版本资源再更新清单，摘要校验与版本 URL 同时保留。

2026-10-28 核对 Spark 最新发行仍为 [2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（10-20），主分支 [ffe210d](https://github.com/sparkjsdev/spark/commit/ffe210dc0a45d0515a06c9235878108112827d61)，MIT。[worker.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/worker.ts)和 [PagedSplatsFetcher.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/PagedSplatsFetcher.ts)构造普通 Request，没有显式覆盖 cache 模式；后者另传 Range 与 AbortSignal。不能据此推断它已提供内容版本管理或把分页行为套到普通模型初始化。参考 [Fetch 缓存说明](https://developer.mozilla.org/en-US/docs/Web/API/Request/cache)，本地服务器记录 304，应用收到合并缓存后的 200；仅本机 WebGL2 / ANGLE Metal 实测，WebGPU、CUDA 和移动端未测。

### 待验证：SplatStream 的依赖清单与网络评价边界

[SplatStream](https://arxiv.org/abs/2607.25971v2) v1 为 2026-07-28，v2 为 07-29，页面注明 Asilomar 2026 接收；论文为 arXiv 非独占永久发布许可。[正文 II-F / II-G](https://arxiv.org/html/2607.25971v2)让清单记录分层字节数、预测元数据和依赖，解码按依赖关系进行。第 III 节与表 II 的所需带宽按四帧 GOP、30fps 和字节量计算，并非浏览器 HTTP 缓存或启动等待测量。

本次原文与定向检索未找到可核实的作者实现仓库、发布版本及代码许可；正文也未明确可复现的 WebGL2/WebGPU/Metal/CUDA 软件配置。没有移植其动态预测、剪枝或引用论文性能作为本项目结果。可行动约束是将完整依赖数据量、实际 HTTP 请求/缓存、解码及首帧分开记录；当前静态双文件候选先完成后两项，不能把文件缩小或估算带宽直接换算成用户等待改善。


### 已测：候选读取收益与初始化成本分离

[受控 HTTP 加载](PACED-MODEL.md)固定 5MiB/s 正文、每请求服务器等待 40ms，保持 SH3/点数/画幅。热运行时下，候选缓存未命中等待缩短 77.4% / 78.3%，缓存命中缩短 45.0% / 44.9%；候选初始化反而较慢。32 个样本、52 个像素控制通过。后续应定位初始化与内存成本，不能把总等待下降写成解码或 GPU 加速。

再次核对 [Spark 2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)仍为最新发行，GitHub 发布时间 2026-10-20（发行说明标题为 10-19），主分支仍为 `ffe210d`，MIT。发行说明包含 SPZ gzip 后端替换，但本次两组使用同一版本，不归因为库升级。[worker.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/worker.ts)的 `fileBytes` 分支重新建立读取流，没有证明命中 HTTP 缓存能复用已解码模型。

### 候选：KoalaGS 的时间—画质评价

[KoalaGS v1](https://arxiv.org/abs/2610.28615v1)提交于 2026-10-20，标注 NeurIPS 2026 Spotlight，论文 CC BY-SA 4.0。[正文 §5.5、附录 B.2 / D.3](https://arxiv.org/html/2610.28615v1)研究按复杂度排序的模型前缀与时间—画质关系；实现基于 gsplat 的 3DGS-MCMC，实验为 NVIDIA H100。保留大面积高斯提高低预算覆盖，但不保证更快渲染；未验证 WebGL2/WebGPU/Metal 移植。

[作者页面](https://rdbch.github.io/koalags/)明确区分演示和论文：演示使用降低 SH 阶数的 SPZ 分块并模拟到达时间，不能直接比较本项目完整 SH3 的真实 HTTP 加载。论文正文写每点 236B，页面对论文设置写 244B，核算前需澄清，不据其带宽曲线推导本项目首帧。

截至 2026-10-28，[作者仓库 `5821f00`](https://github.com/rdbch/koalags/tree/5821f00dfe9f2fe9fb5289d45344aee9ee58fb1e)最新提交为 10-21，仅 README 提示代码待发布；没有可核实的训练实现或代码许可证，不把论文许可当作代码许可。可行动结论是后续渐进实验同时记录实际传输、达到的画质与 SH/点数预算；当前先补冷运行时和内存测量，暂不重训或移植。


### 已采用：默认 PLY 读取核对解压后长度

[PLY 长度检查](PLY-SIZE.md)把清单的 `decodedBytes` 用于默认加载，超长块在结果收集前拒绝，短包和缺失长度也拒绝。4 组真实文件字节、3 种查看器失败与恢复、10 个原始画面控制通过；没有测峰值内存或声称正常加载加速。模拟流供给量不能替代进程、Worker 或显存统计。

Spark 最新发行仍为 [2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)，发布于 2026-10-20，主分支 `ffe210d`，MIT；本次没有升级依赖。[SplatLoader.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)向 Worker 传递 `fileBytes?.slice()`，完整输入之后还有复制和解析阶段。当前先在这些步骤前拒绝长度不符的数据；正常初始化副本的生命期及实际峰值仍待测，不把文件大小当作总内存。

### 待验证：BoundedGS 的工作集与预取生命周期

[BoundedGS v1](https://arxiv.org/abs/2610.34233v1)发表于 2026-10-25，论文为 arXiv 非独占永久发布许可。[正文 §3.4 / §4.1](https://arxiv.org/html/2610.34233v1)区分临时渲染工作集、持久参数/优化器状态及主机内存，限制同时驻留的解码图像。其训练内存口径不能直接用于浏览器加载峰值。

[作者仓库 `23bca83`](https://github.com/XiaoBin2001/BoundedGS/tree/23bca8369a793ab9e29cc2b5d7c5966d4660d850)最新提交为 10-27 的链接更新，截至 10-28 无 GitHub Release，已公开实现。[image_prefetch.py](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/utils/image_prefetch.py)按 `prefetch_count` 限制待处理队列，结束时取消未执行任务并等待执行器关闭。可行动启示是同时核对容量与释放时点；本项目的流取消和输出字节计数仍不能说明内部解压/WASM 状态已释放。

[README 环境](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/README.md)为 Ubuntu 22.04、PyTorch 2.5.1 / CUDA 12.1 / RTX 4090；WebGL2、WebGPU、Metal 未验证。[LICENSE.md](https://github.com/XiaoBin2001/BoundedGS/blob/23bca8369a793ab9e29cc2b5d7c5966d4660d850/LICENSE.md)对原创贡献使用 MIT，继承的 3DGS / ImprovedGS 及其他组件继续受各自许可约束，不能称整个工程为纯 MIT。未安装或移植作者实现，暂保留为后续内存计量参考。


### 已采用：页面调度与排序就绪分开处理

[后台排序恢复](SETTLE-VISIBILITY.md)修复可见性计时与取消，不更换排序算法。[MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)说明隐藏标签页通常暂停动画帧；当前 15 秒上限改为累计可见时间，加载报告仍保留墙钟等待。合成可见性测试通过，原生限流/睡眠恢复仍待验。

2026-10-28 再次核对 Spark 最新发行仍为 [2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)，10-20 发布，主分支 `ffe210d`，MIT。[SparkRenderer.driveSort](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)先异步 `readbackDepth`，再 `sortWorker.call("sortSplats32")`，最终才清除 `sorting`。网页长时间没有帧不能独立证明 Worker 或 GPU 排序故障；本次不提前宣告就绪，也不改库内同步。

### 候选：WebSplatter 的排序推进保证

[arXiv v1](https://arxiv.org/abs/2602.03207v1)为 2026-02-03，非独占永久发布许可；截至 10-28 仅列 v1。[§3.3](https://arxiv.org/html/2602.03207v1)把跨工作组依赖拆成多阶段 radix sort，避免忙等。当前[作者页面](https://websplatter.github.io/)标注 ACM Multimedia 2026，其标题、作者列表及评价口径与早期 arXiv 不同；仓库 README 的会议届次又与项目页不一致，引用时保留各版本原链接，不合并跑分。

[作者仓库](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)最新提交为 2026-08-29，`16bb06e`；[1.0.0 发行](https://github.com/websplatter/WebSplatter/releases/tag/1.0.0)为 08-10，[Zenodo 归档](https://zenodo.org/records/21798977)标 08-05、提交 `beb9532`。仓库 [LICENSE](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/LICENSE)为 MIT，保留 shrekshao 版权。

已阅读 [gaussian-renderer.ts](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/gaussian-renderer.ts)与 [scatter WGSL](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/shaders/gaussian_sort_scatter.wgsl)：每个 radix round 分直方图、六个前缀子 pass 与 scatter；局部位图通过 `atomicOr`、工作组屏障和 `countOneBits` 得到稳定 rank。需要 WebGPU compute，不能直接放进当前 WebGL2 Spark 渲染器。论文含 Apple 设备，但本项目未运行其 WebGPU/Metal 路径；也不是 CUDA 移植结果。

可行动方向是后续独立排序后端原型明确记录 GPU pass、读回、Worker 等待与页面可见性，并在相同 SH3/点数/画幅下检查画质。当前先保留已验证的 WebGL2 路径，不把 GPU 工作组推进保证当作浏览器后台恢复保证。

### 暂缓：将默认 PLY 改为分块 Worker 输入

2026-10-28 复核 [Spark v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20 发布，MIT）与 main `ffe210d`。[SplatLoader](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatLoader.ts)会复制完整 `fileBytes`，也提供按需 `stream` 输入；[Worker](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/worker.ts)逐块送入解码器。输入分块不能证明解码器总分配有界。

[实际对照](STREAM-INPUT.md)把最大单次输入消息由 67.52 / 52.09MiB 限为 1MiB，累计复制量不变；16 个热运行时样本未证明初始化提速，36 次画面校验一致。另在第二次读取报错后，初始化于一秒观察窗口内仍 pending，reader 未解锁并出现一次未处理拒绝。[SplatWorker 状态调用](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)没有等待异步回调，与复现吻合；不据此断言无限等待。

默认仍保留读取/解压完成后提交 `fileBytes`。流失败与取消的错误传递、reader 释放、Worker 作业结束及恢复必须先有可验证实现，再做冷启动和峰值内存测量。此次为 WebGL2 / Chromium 156 / Apple M5 的浏览器 Worker 实验，非 WebGPU、原生 Metal 或 CUDA 结果。

### 测量参考：RLSplat 的预算与生成工作量

[RLSplat](https://arxiv.org/abs/2610.27712) v1 为 2026-10-20，v2 为 2026-10-23；arXiv 使用非独占永久发布许可。[论文 v2 §4.1](https://arxiv.org/html/2610.27712v2)明确只计高斯生成延迟/峰值显存，排除加载、位姿对齐和渲染；RTX A6000、batch=1、256×256，首次场景预热不计入。该口径提醒后续分别测输入传递、实际分配和屏幕呈现，不能把预算变小直接当作整体峰值内存或加载收益。

[作者仓库](https://github.com/mlvlab/RLSplat/tree/0eee023e1892996a35dd2af58a32738d331a57a3)最新提交为 2026-10-23（链接项目主页），没有 Release；公开推理/评测实现使用 MIT，保留 LICENSE 的 2025 Honggyu An 版权，第三方依赖及权重须分别核实条款。[预算分配](https://github.com/mlvlab/RLSplat/blob/0eee023e1892996a35dd2af58a32738d331a57a3/src/model/gaussian_allocation/sampling.py)使用最大余数和容量重分配，[生成器](https://github.com/mlvlab/RLSplat/blob/0eee023e1892996a35dd2af58a32738d331a57a3/src/model/encoder/common/gaussian_token_generator.py)按分配计数展开 token，再执行预测，而非先产生全量 token 后裁剪。

作者快速启动要求 Python 3.11、CUDA 兼容 PyTorch，涉及 PyTorch3D、DVLT 和 gsplat；首次运行还可能下载权重并编译 CUDA 扩展。未找到作者已验证的 WebGL2/WebGPU/Metal 路径。本项目未运行、未移植、未减少高斯数量；不引用论文倍数作为本项目性能，也不把生成预算算法等同浏览器字节分块。后续若开展生成实验，需单列其输入/相机/训练与质量边界。

### 已修复：性能评测的帧等待取消

[取消对照](BENCHMARK-CANCEL.md)复现应用等待与 Spark 内部任务的不同边界：即使调用方信号已取消，直接等待下一帧仍不会结束。现在信号覆盖排序准备、采样和查询收尾；7 项浏览器检查通过，3 个已创建查询及时删除，18 次画面控制不变。没有将该修复写为排序或 GPU 加速。

2026-10-28 复核 Spark 最新发行仍为 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（10-20，MIT，`ffe210d`）。[#476](https://github.com/sparkjsdev/spark/pull/476)于 10-15 合并，屏蔽销毁后内部任务的迟到拒绝；[#480](https://github.com/sparkjsdev/spark/pull/480)于 10-12 合并，在任务结束后替换遇到致命 trap 的池化 Worker。两者均不承诺取消应用层 Promise 或停止已提交 GPU 作业，不替代此次帧回调与查询清理。

### 测量参考：TIGAS 的交互时延与取消边界

新补查 [TIGAS v1](https://arxiv.org/abs/2605.08699)（2026-05-09，arXiv 非独占永久发布许可）。论文把远端渲染、传输及客户端处理纳入交互时延；这与本项目的主线程提交、GPU 查询和刷新间隔不同。未套用论文速度或把本次取消响应视为运动到显示的时延。

[作者仓库](https://github.com/Rekenar/GaussianAdaptiveStreamer/tree/8143b03687577e91b106ea5fe1be44678dd66cf2)最新提交为 2026-05-26 的 WebTransport 合并，无 GitHub Release，仓库未见 LICENSE 或明确代码授权。[player.html](https://github.com/Rekenar/GaussianAdaptiveStreamer/blob/8143b03687577e91b106ea5fe1be44678dd66cf2/templates/player.html)的取消按钮设置 `EXP_CANCEL` 并显示等待当前请求结束，顺序实验在执行边界检查标志。可行动约束是分别验证“提出取消”和“挂起工作结束”，不能只凭状态标志宣告清理完成。

[作者环境说明](https://github.com/Rekenar/GaussianAdaptiveStreamer/blob/8143b03687577e91b106ea5fe1be44678dd66cf2/readme.md)要求 NVIDIA / CUDA 11.8，依赖 PyTorch 2.5.1、gsplat 1.5.3；浏览器 WebGPU 用于可选超分，不是把服务器光栅化直接移入 WebGL2。未验证 Metal 后端，没有复制代码或安装服务端，公开代码许可未明确前不移植。当前静态页面保留本地渲染。


### 已修复：画质取消覆盖恢复阶段

[画质帧等待](QUALITY-FRAMES.md)补齐评分间隔和原相机恢复的取消信号，10 项检查通过；取消后的预览恢复与评分结果发布分别处理。复测保存 18 份实际评分输入摘要后结果一致，初测的微小波动仍保留待查。没有增加帧率或画质提升结论。

2026-10-29 复核 [Spark v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)仍为最新发行（10-20，MIT，`ffe210d`）；[SparkRenderer](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)的内部销毁检查不能取消应用 `finally` 中另一次等待。本次没有修改排序或依赖。

### 待验证：Brush 的帧身份与读回资源

[Brush 当前 main 1388f74](https://github.com/ArthurBrussee/brush/commit/1388f74c6fe0236f68ee4915564bf00e9d2e3747)提交于 2026-10-03，最新 GitHub Release 仍为 [v0.3.0](https://github.com/ArthurBrussee/brush/releases/tag/v0.3.0)（2025-09-14），两者不能混作同一版本。仓库 Apache-2.0，已阅读提交与[作者实现](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/apps/brush-app/src/ui/splat_backbuffer.rs)。

实现将异步读回物化为 CPU 像素，以弱引用跟踪帧身份；相同帧的重复重绘跳过上传，上传缓冲增长时才重建绑定。可行动假设是未来缓存读回时分别记录帧身份、强引用保留及上传次数，不能凭跳过调用就声称显存下降。当前本地取消修复不移植该路径，不引入像素缓存。

作者使用 Burn / CubeCL 与 wgpu，README 列出原生 macOS/Windows/Linux 与 WebGPU 浏览器支持；不是 WebGL2 接口，也不要求以 CUDA 作为唯一后端。本项目未构建或实测其 WebGPU/Metal 版本，未采用提交中的训练改动或引用其速度为本项目结果。

再次阅读 [WebSplatter v1 §4](https://arxiv.org/html/2602.03207v1#S4)（2026-02-03，arXiv 非独占永久发布许可）及[当前作者页面](https://websplatter.github.io/)：运行失败、总帧时间和跨设备画质分别报告。当前页面的设备和画质口径不同于早期 v1，继续保留版本边界。[公开实现](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)仍为 08-29 的 `16bb06e`，Release 1.0.0 为 08-10，MIT；需要 WebGPU compute，未在本项目验证 Metal/CUDA 对照。此处只用其失败记录与分段评价方式约束测量，不把工作组推进保证当作页面取消保证。


### 已采用：加载取消入口与迟到结果隔离

2026-10-29 复核 Spark 最新发行仍为 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)，发布于 10-20，main 为 `ffe210d`，MIT。发行说明中的读取抽象在当前源码为 [PagedSplatsFetcher.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/PagedSplatsFetcher.ts)：URL 路径把信号传入 Request，但接口允许实现取消后继续完成。不能只依赖请求拒绝清理迟到模型。

[页面加载取消](LOAD-CANCEL.md)复用既有 LoadScope，并在清理前让界面请求编号失效；10 项受控检查、两次真实 HTTP 取消与重试通过。该修复未使用 RAD 分页或修改 Spark Worker，WebGL2 渲染器与完整 SH3 资源不变；没有 WebGPU、原生 Metal 或 CUDA 性能结论。

### 候选：MoQSplat 的传输状态与取消边界

[MoQSplat v1](https://arxiv.org/abs/2609.18624v1)发布于 2026-09-16，arXiv 页面标 CC BY-SA 4.0，正文另有 IEEE 版权说明，引用保留原链接，不再分发论文内容。[原文第三节](https://arxiv.org/html/2609.18624v1#S3)区分 MISSING / DOWNLOADING / CACHED，在失败后重新请求；原型采用单 Track 与五级剪枝层，不能将完整多 Track 架构描述当作已实现和验证结果。

[作者仓库](https://github.com/emanuele-artioli/MoQSplat/tree/15e02a669456d767abf5d68f9fb1f909f260dde0)最近提交为 2026-09-16 的 `15e02a6`，无 GitHub Release；[pyproject.toml](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/pyproject.toml)标版本 0.1.0、MIT，但树中未见独立 LICENSE 文件，依赖与发布代码仍需分别核实。已读 [transport/client.py](https://github.com/emanuele-artioli/MoQSplat/blob/15e02a669456d767abf5d68f9fb1f909f260dde0/src/moq3dgs/transport/client.py)：disconnect 取消并等待接收任务，再关闭写入器。请求停止、任务结束和缓存可用是不同状态。

作者环境固定 Python 3.10 / PyTorch 2.5.1 / CUDA 12.1，论文使用 Python gsplat 与定制 moq-lite 服务；不是可直接加入 GitHub Pages 的 WebGL2/WebGPU 模块，未找到已验证 Metal 路径。本项目未安装、复制或测试其实现，也未采纳论文跑分。可行动假设是后续渐进加载必须分别验证不完整层、取消后的迟到内容与重试；当前完整 PLY 保留原状，先记录真实 CDN/缓存证据，不因单次慢加载就迁移传输协议。


### 已修复：参考照片的等待与原生解码分离

[参考照片取消实验](IMAGE-DECODE.md)验证了不同生命周期：取消评测后调用方及时结束，移除图片源并不保证原生 decode Promise 立即结束；实际停流 JPEG 在服务器关闭后，原生 Promise 在 150ms 观察点仍为 pending。当前保留成功与失败处理，避免迟到读取和未处理拒绝，不把控件恢复等同底层资源回收，也不新增缓存。

评分输入进一步缩小了既有波动范围：office 第一张参考图经 drawImage 后的 RGBA 摘要变化，全部 12 份重建画面一致；旧版复测也出现相同输入和评分。下一步分别对照原尺寸解码像素、缩放结果与缓存状态，先验证原因，再决定是否固定重采样或缓存参考输入。

### 候选：gsplat 的图片缓存与启动成本

2026-10-29 核对 [gsplat main 512d366](https://github.com/nerfstudio-project/gsplat/commit/512d366b67073d77ca099ede742683c165dfc23b)，提交于 2026-09-19，来自 [#1062](https://github.com/nerfstudio-project/gsplat/pull/1062)。最新 GitHub Release 仍为 [v1.5.3](https://github.com/nerfstudio-project/gsplat/releases/tag/v1.5.3)（2025-07-04），不能将当前 main 的缓存选项归入该旧发行；代码 [LICENSE](https://github.com/nerfstudio-project/gsplat/blob/512d366b67073d77ca099ede742683c165dfc23b/LICENSE)为 Apache-2.0。

已读 [COLMAP Dataset](https://github.com/nerfstudio-project/gsplat/blob/512d366b67073d77ca099ede742683c165dfc23b/examples/datasets/colmap.py)与 [simple_trainer](https://github.com/nerfstudio-project/gsplat/blob/512d366b67073d77ca099ede742683c165dfc23b/examples/simple_trainer.py)：可选 cache_images 默认关闭，训练前用四线程完成读取与去畸变，将解码 dtype 的张量保留于主机内存；拷贝到 GPU 后才转浮点并除 255。只对训练集预载，NCore 路径拒绝该选项。提交报告的稳态步耗时改善伴随每 rank 的预载成本和常驻内存，总运行墙钟未改善；这正是不能只报内层速度的例子，未在本项目复现实验或引用倍数。

[gsplat 论文 v1](https://arxiv.org/abs/2409.06765v1)为 2024-09-10，CC BY 4.0；[第四节](https://arxiv.org/html/2409.06765v1#S4)在相同 ADC 和配置下分别报告画质、内存与训练时间，使用 A100、PyTorch 2.1.2、CUDA 11.8。2026 年提交使用的 8×B200 训练条件与该论文、当前浏览器均不同。当前 main README 要求 PyTorch 2.7+ 并面向 CUDA；这些接口不是 WebGL2/WebGPU 实现，也未提供本项目可复现的 Metal 路径。

可行动假设是参考图缓存只有在重复读取收益覆盖首次解码、失效与常驻内存成本后才值得采用，并需按场景、照片、尺寸与像素口径验证。当前每次评分只读少量留出照片，且已存在参考像素波动，先保持 HTMLImageElement 解码和评分公式，完成输入稳定性诊断；没有移植训练缓存、下载权重或启动 CUDA 任务。

### 测量参考：参考图管线也是评分协议的一部分

2026-10-29 再查 Brush，main 仍为 [1388f74](https://github.com/ArthurBrussee/brush/commit/1388f74c6fe0236f68ee4915564bf00e9d2e3747)（10-03），最新 Release 仍为 [v0.3.0](https://github.com/ArthurBrussee/brush/releases/tag/v0.3.0)（2025-09-14）。最近影响图片文件的 [#521 / 8b7f5c6](https://github.com/ArthurBrussee/brush/commit/8b7f5c6c0638892204b540d9aced219f62fc2192)（2026-08-17）减少掩码处理与缓存批次复制，在比例不变的 LoD 边界保留加载器；这些是作者实现说明，未在本项目复测。

已读固定 main 版本的 [load_image.rs](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/crates/brush-dataset/src/load_image.rs)与 [eval.rs](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/crates/brush-train/src/eval.rs)：JPEG 按上限请求缩放解码，必要时再用 Lanczos3 调整尺寸；评价按参考尺寸渲染并将预测 RGB 四舍五入到 8 位。参考重采样、量化与指标计算都是评价链路，不能仅因公式同名就与浏览器结果混算。代码 [Apache-2.0](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/LICENSE)；项目为 Burn / WebGPU 兼容技术，提供 macOS 原生与浏览器路径，不要求 CUDA。没有将该 Rust 解码器接入当前 WebGL2 查看器，WebGPU / Metal 上的该版本效果与耗时均未验证。

新读 [Quality Assessment of 3D Gaussian Splatting](https://arxiv.org/abs/2609.23027)（v1，2026-09-19，ICIVC 2026；arXiv 标 CC BY 4.0），[第四、五节](https://arxiv.org/html/2609.23027v1#S4)讨论指标对失真类型和观察协议的依赖，并建议分别说明留出、压力视角、固定轨迹和渲染配置。该文为综述，所读原文未提供新的解码或渲染实现；不将其当作可安装的优化或套用文中引用的跑分。

本项目的[72 组参考读回实验](REFERENCE-PIXELS.md)表明：`willReadFrequently` 不应作为透明优化直接启用；原尺寸读回本身也有变化，尚不能认定只改插值便能消除波动。固定并校验解码 RGB 的后续对照见下一节；取样方案改变时标识新的评分协议。生产路径保持原样，未宣称 GPU 或画质提升。

### 候选：固定评价输入与分维度质量检查

[独立解码实验](REFERENCE-DECODE.md)使用 Pillow 11.3.0 / libjpeg-turbo 3.1.1，为六张网页 JPEG 生成固定 RGB 与 PNG。原尺寸 PNG 全部复现该 RGB，默认 Canvas2D 缩放也复现 office 历史恢复状态，但不能消除不同画布设置的重采样差异；文件总体积为原来的 4.02 倍，暂不采用。后续性能实验保留输入摘要，比单独比较小幅 PSNR/SSIM 变化更可核查。

2026-10-29 复核 Brush main 仍为 `1388f74`（2026-10-03，Apache-2.0），最新 Release 为 v0.3.0（2025-09-14）。[decode_jpeg_scaled](https://github.com/ArthurBrussee/brush/blob/1388f74c6fe0236f68ee4915564bf00e9d2e3747/crates/brush-dataset/src/load_image.rs)显式调用 Rust JPEG 解码器并区分 RGB24 / L8，其他像素格式回退；本次独立控制使用另一套 Pillow/libjpeg-turbo 实现，未宣称与 Brush 逐像素相同。Brush 的 WebGPU / macOS 路径此前已记录，本次没有训练或后端迁移。

[原始 3DGS 当前主分支](https://github.com/graphdeco-inria/gaussian-splatting/tree/54c035f7834b564019656c3e3fcc3646292f727d)为 2024-10-30 的 `54c035f`，无 GitHub Release；这是较早的基础实现，不称为新研究。[render.py](https://github.com/graphdeco-inria/gaussian-splatting/blob/54c035f7834b564019656c3e3fcc3646292f727d/render.py)保存参考/渲染 PNG，[metrics.py](https://github.com/graphdeco-inria/gaussian-splatting/blob/54c035f7834b564019656c3e3fcc3646292f727d/metrics.py)用 Pillow 读回并转 CUDA 张量后评分；[LICENSE](https://github.com/graphdeco-inria/gaussian-splatting/blob/54c035f7834b564019656c3e3fcc3646292f727d/LICENSE.md)限制非商业研究与评价，不能当作 MIT 代码复制。这里只参考评价输入落盘的边界，未运行其 CUDA 实现，也没有 WebGL2/WebGPU/Metal 移植结论。

新读 [3DGSI-Assessor v1](https://arxiv.org/abs/2608.03279)（2026-08-04，arXiv 永久非独占许可），[第四、五节](https://arxiv.org/html/2608.03279v1#S4)分别建模整体、几何与颜色质量，并使用参考/渲染图配对。作者方案为 PyTorch / NVIDIA GPU 上的多模态模型评价；不套用其跑分，也不将这种评价器当作渲染加速。

[作者仓库 6e50dad](https://github.com/YukeXing/3DGSI-Assessor/tree/6e50dad6491fcafd2793e76eb30dace3223e55a9)只有 2026-03-04 的初始提交，README 仅标题，另附 Apache-2.0 LICENSE，无发行版、实现、权重或环境说明；仓库更新时间不能当作代码发布日期。因公开实现尚缺，CUDA 依赖和 WebGL2/WebGPU/Metal 适用性无法验证，暂不接入。可行动结论是先保存明确的参考输入与分维度证据，待代码公开再评估成本和是否优于现有图像检查。


### 测量结论：首次模型初始化不能替代格式成本分析

[新文档实验](RUNTIME-INIT.md)测得：首次各创建解析/排序 Worker，同页重复均复用，但候选解析初始化仍比 PLY 慢约 20–23ms。文件读取已在计时外，PLY 已展开 gzip、SPZ 则在 Worker 内展开，不能把此差距直接解释为纯属性解析或端到端速度。暂不增加常驻预热，优先分解压缩容器、属性转换、传递与峰值内存。

2026-10-29 复核 [Spark main / v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)仍为 `ffe210d`，发行时间 2026-10-20，MIT。[wasm.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/wasm.ts)在模块求值时调用 WebAssembly.compile；[SplatWorker](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SplatWorker.ts)复用编译模块，在各 Worker 实例化并池化解析任务。调用方“新模型”不等于“新运行时”，模型释放也不等于池化 Worker 终止。当前路径为 WebGL2 + WASM，不需要 CUDA；ANGLE Metal 不是原生 Metal 渲染器测试。

重新阅读 2026-10-16 合并的 [#485 / 538ed22](https://github.com/sparkjsdev/spark/pull/485)及[当前 SPZ 实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)：v1–v3 gzip 已改为 flate2，分块展开后逐段消费；裸 NGSP 分支用于 v4。当前依赖已经包含该变更，不能再次升级来宣称收益；浏览器原生预解压 v3 也不是可直接传回该接口的输入。本次没有修改依赖或复制解码器。

### 候选：Visionary 的加载分段与浏览器后端边界

补充 [Visionary v1](https://arxiv.org/abs/2512.08478)（2025-12-09，arXiv 永久非独占许可），阅读[第 3.4、4.1–4.4 节](https://arxiv.org/html/2512.08478v1#S3.SS4)。它把预处理和排序放到 WebGPU，论文在 RTX 4090 上用 PIX 回放测 GPU 时间，对照 Spark 版本为 0.1.10；这些条件与本项目 Spark 2.4.0 / M5 / WebGL2 不同，不能套用论文倍数或把帧时间当作启动成本。

[作者当前 main 76a2b93](https://github.com/Visionary-Laboratory/visionary/tree/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48)提交于 2026-10-15，无 GitHub Release，仓库 Apache-2.0；最新提交修改项目 URL，不是新的解码算法。[SPZLoader](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)最近文件提交为 2025-12-09 的 `0727fe8`：通过浏览器 DecompressionStream 先展开 gzip，再解析 v1–v3、转换并打包属性；仍有解压后的整块缓冲和 CPU 转换，不代表零复制或较低峰值内存。只将“分开测容器展开与属性转换”列为待验证假设，未移植。

[当前 README](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/README.md)要求支持 WebGPU 的 Chromium，推荐 Windows 独显，并列出 Ubuntu fp16 问题及 macOS 性能限制；没有可直接接入本项目的 WebGL2 后端。所读 SPZ 文件解码路径不依赖 CUDA，但其它 ONNX 导出/训练工具需单独审查。此处未运行其 WebGPU/Metal 实现、下载权重或复现论文结果。

### 候选已验证：配对文件并行读取与完整性边界

2026-10-30 再查 Spark main 仍为 2026-10-20 的 [ffe210d](https://github.com/sparkjsdev/spark/commit/ffe210dc0a45d0515a06c9235878108112827d61)，最新 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) 当日发布（说明标题使用 10-19），MIT，没有新的可升级版本。重新阅读 [PagedSplatsFetcher](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/PagedSplatsFetcher.ts) 的取消信号及完整正文读取边界，未将获取接口等同于可中断的 Spark 初始化或真正渐进渲染。当前验证仍为 WebGL2/WASM，经 ANGLE Metal 执行；没有新增 WebGPU、原生 Metal 或 CUDA 后端。

本项目 SPZ 与 AP16 的下载不需要彼此内容，故在清单快照下并行读取，再等待两份实际摘要和绑定全部通过后发布；失败取消同组请求，PLY 回退使用独立父生命周期。阶段时间改用区间并集避免重复加总。[32 个同模型样本](PARALLEL-PAIR.md)支持在每请求独立带宽预算下减少串行等待，热缓存无明显收益；共享链路和峰值内存尚无证据。此改动仅进入候选夹具，默认 PLY 不变。

### 待验证：ProGS 渐进前缀的依赖与许可

新读 [ProGS v1](https://arxiv.org/abs/2603.09703)（2026-03-10，论文 CC BY-SA 4.0），重点为[第 III-D–III-F 节](https://arxiv.org/html/2603.09703v1#S3.SS4)的父子上下文和头部—层级解码顺序。论文以八叉树组织可累积 LoD，先获得共享头部再由根至叶解码；不能据此假设所有解码任务互相独立，也不引用其压缩率或画质数字作为本项目收益。

作者仓库当前只有 2026-08-28 的 [f0e7b5d](https://github.com/ZhiyeTang/ProGS-Official/commit/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9)，无 GitHub Release。阅读 [artifact.py](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/progs/artifact.py)、[model_codec.py](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/progs/model_codec.py) 和[格式文档](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/docs/ARTIFACT_FORMAT.md)：清单保存文件长度及 SHA-256，解码前验证所需前缀，再重建哈希与层级；容器核查可在 CPU 上做，但模型解码显式使用 CUDA，不是现有 SPZ 的浏览器即插即用解码器。公开 README 的父级上下文及 refinement 描述与论文分别记录，未假定代码已复现全部论文结果。

[参考环境](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/README.md)为 Ubuntu 22.04、Python 3.9、PyTorch 2.1.2、CUDA 12.1 / RTX 4090，论文实验写 Ubuntu 20.04；[许可证](https://github.com/ZhiyeTang/ProGS-Official/blob/f0e7b5d977fe38bde47eeb45a985c7b15940d0d9/LICENSE.md)限非商业研究/评价，不是 MIT。未下载权重、运行训练或复制实现，WebGL2/WebGPU/Metal 的完整训练/解码/渲染适配均未验证。

可行动结论：后续若引入分页，先列出可独立下载与必须按序解码的依赖，再验证文件绑定、缺块恢复和前缀画质；ProGS 需要重新训练及后端、许可评估，暂不改变当前模型。当前 AP16 并行读取只借鉴这一依赖区分，不称为实现 ProGS 或 LoD。

### 已验证：共享正文预算下的并发收益边界

[共享限速实验](SHARED-PAIR.md)将两请求放入一份 5MiB/s 正文上限，新增 16 个串行对照样本；同条件总等待中位数减少约 71 / 58ms，36 次候选画面保持一致。实际供给速率为 4.127–4.286MiB/s，不将设定上限当作已达到吞吐。新的调度器禁止空闲额度与补发突发，因此只比较本批同调度器样本，不把前后批次差额全归因于共享带宽。

2026-10-30 核对 Spark 最新 main 仍为 [ffe210d / v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)（2026-10-20，MIT）。发行说明的 FetchSource 分离并不提供额外网络带宽；固定版本 [SparkRenderer.ts](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)将 numLodFetchers 默认设为 3，注释说明与其它任务共享 4 个 Worker。增加获取任务、解码线程与减少必需传输字节是不同问题，当前无 LoD 查看器不调整此配置。保持 WebGL2/WASM 路径，未运行 WebGPU 或原生 Metal/CUDA 对照。

### 待验证：LapisGS 分层模型与不透明度更新

阅读 [LapisGS v2](https://arxiv.org/html/2408.14823v2)第 3 节：首版 2024-08-27，v2 为 2025-02-10，3DV 2025，arXiv 永久非独占许可。它构建可累积的基础层与增强层，加入新层时仍优化旧层不透明度，并在层间插值；这是有独立训练和画质约束的模型表示，不是简单多开几个下载请求。论文不是 2026 年新发表，相关的是近期作者实现的更新。

作者仓库 main 为 2026-06-08 的 [d302c35](https://github.com/nus-vv-streams/lapis-gs/commit/d302c3508593423c69b5debd617a8646a43f77de)，无 GitHub Release；新增 [top-down 流水线](https://github.com/nus-vv-streams/lapis-gs/blob/d302c3508593423c69b5debd617a8646a43f77de/train_full_pipeline_topdown.py)从完整模型重要性排序和分层，再逐层微调，和论文的原始 bottom-up 流程分开记录。代码启用 dynamic_opacity 时保留旧层除不透明度以外的属性；可选固定层大小还涉及剪枝。这提示后续分层文件需要绑定点身份、层级和对应的不透明度版本，不能直接把当前 AP16 视为所有 LoD 通用。

公开入口显式使用 CUDA 数据设备，重要性评分还依赖额外 CUDA 光栅化器；没有直接接入本项目的 WebGL2/WebGPU/Metal 训练与分层运行时适配。根目录同时有 [MIT LICENSE](https://github.com/nus-vv-streams/lapis-gs/blob/d302c3508593423c69b5debd617a8646a43f77de/LICENSE)和原始 3DGS 的[非商业研究 LICENSE.md](https://github.com/nus-vv-streams/lapis-gs/blob/d302c3508593423c69b5debd617a8646a43f77de/LICENSE.md)，不能仅凭 GitHub 的 MIT 标签概括全部派生代码或子模块。未复制实现、运行流水线、改变原模型或沿用作者跑分。

可行动结论：完整文件加载优先分解解压/属性转换与真实 CDN 等待；若后续研究可用前缀，需要独立产物验证各层画质、点身份、不透明度切换和传输体积，不跳过候选配对完整校验。

### 计时可靠性与失败后的重试

2026-10-30 复核 [Spark v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)，main 仍为 2026-10-20 的 `ffe210d`，MIT；本次没有升级依赖。活动查询遗漏发生在本项目的 benchmark 包装层，修复和真实浏览器记录见 [GPU 查询异常清理](BENCHMARK-QUERY.md)。

重新阅读 [WebSplatter arXiv v1](https://arxiv.org/html/2602.03207v1#S4.SS2)（2026-02-03，arXiv 非独占分发许可），§4.2 列出特定浏览器时间戳异常；它支持“先验证测量路径”的研究方向，不能用 GPU 查询与 JavaScript 墙钟差值直接推导本项目的速度。[作者主页](https://websplatter.github.io/)标记 ACM Multimedia 2026，标题及结果范围与该 arXiv 版本不同；本次 DOI 页面读取失败，不将二者视为同一版全文或合并其跑分。

[作者代码](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be) main 为 `16bb06e`（2026-08-29，合入调试交互变更），最新 Release 1.0.0 发布于 2026-08-10，无发行说明正文。[LICENSE](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/LICENSE) 为 MIT，保留其 shrekshao 版权。阅读 [gaussian-renderer.ts](https://github.com/websplatter/WebSplatter/blob/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be/src/gaussian-renderer.ts) 的 `readPerfMetrics`：仅在 timestamp-query 可用时读取，使用查询环形缓冲，等待提交完成与异步映射，剔除缺写或逆序的阶段时间戳后统计。这是 WebGPU / WGSL 实现；不能直接接入当前 Spark WebGL2 计时，亦非原生 Metal 或 CUDA 模块，未在本机验证其跨后端收益。

采用：按 [WebGL 扩展规范](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/)把当前活动查询与待结果查询一起清理；分配失败留空，不伪造零耗时。待验证：未来增加 WebGPU 候选时，分别记录阶段 GPU 时间、异步排序、CPU 提交和呈现等待，并检查能力缺失、失效查询与失败重试。此处没有移植上游代码或沿用论文速度倍数。

### 已验证：SPZ 容器成本与图像编码候选

2026-10-30 复核 [Spark main / v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)仍为 `ffe210d`（2026-10-20，MIT）；SPZ 文件最近实现变更为 2026-10-16 的 [538ed22 / #485](https://github.com/sparkjsdev/spark/commit/538ed2201cdbb902064ba3af50dea5906383f00a)。阅读[固定版本解码器](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)：gzip v1–v3 分块展开并消费属性，裸 NGSP 为另一条 v4 路径。当前依赖已包含 flate2，不再重复升级。

[相同属性的容器实验](SPZ-CONTAINER.md)使用原 gzip 与 level 0 stored gzip，展开摘要、点序与 AP16 值序列完全相同。32 个正式样本支持容器路径存在可优化成本，52 次画面一致；文件增大，且传递、分块和分配也改变，暂不发布 stored 格式或把差值当作纯 inflate 时间。WebGL2/WASM 经 ANGLE Metal 验证；原生 Metal、WebGPU、CUDA 和峰值内存未测。

新读 [KISS-GS v1](https://arxiv.org/html/2608.26948v1#S3.SS5)（2026-08-27，ECCV 2026，arXiv 永久非独占分发许可），重点是 §3.5、§6.1、§6.9。它把裁减、图像编码和微调分开；SOG-XT 的图像解码之后仍需属性重建、SH 码本查表和有效点筛选。论文的 CPU Python 解码计时含文件读取、不含 PLY 写出，不能当作浏览器首帧或本项目收益。

[作者下载脚本](https://fraunhoferhhi.github.io/KISS-GS/decode_sogxt.py)已读：NumPy/Pillow/PyYAML 在 CPU 上读 WebP、恢复属性并写标准 PLY，无 CUDA 调用；它不是可直接导入 Spark 的 WebGL2/WebGPU 模块。现有数据会重新量化，后续须独立验证 PSNR/SSIM、字节数与总转换成本，未运行编码、移植脚本或套用论文压缩率。

公开代码状态需分开看：[项目仓库 main 24e78b5](https://github.com/fraunhoferhhi/KISS-GS/tree/24e78b5c29f32a70a7802cc5dd0ada15e70bb6b0)（2026-08-27）仅说明页面源码内部维护，gh-pages 承载构建产物，无 Release 或根许可证；主页顶部仍写“Code (coming soon)”。页面底部链接 [ffsplat](https://github.com/w-m/ffsplat/tree/3fb6444c5faed6de9aa55fa2313df6c2a4104193)，其公开 main 停在 2025-07-10 的 `3fb6444`，无 Release、根许可证 Apache-2.0；[README](https://github.com/w-m/ffsplat/blob/3fb6444c5faed6de9aa55fa2313df6c2a4104193/README.md)的完整工具要求 CUDA 12.x，[SceneDecoder](https://github.com/w-m/ffsplat/blob/3fb6444c5faed6de9aa55fa2313df6c2a4104193/src/ffsplat/coding/scene_decoder.py)按清单执行转换。不能由旧仓库许可或页面演示推定独立脚本许可、2026 论文完整实现及 WebGL2/WebGPU/Metal 训练适配；本项目只记录原链接，没有复制代码。

下一步优先验证现有 SPZ 的解压/转换边界和内存，图像容器列为后续研究。即便浏览器自带图像解码，也需算上反量化、码本展开和 GPU 上传，不预设更低首帧等待。

### 暂不采用：SPZ v4 在当前解码器中的初始化表现

2026-10-30 阅读 Niantic 的 [SPZ 4 发布说明](https://www.nianticspatial.com/blog/spz4)（2026-05-05）及最新 [库版本 v3.0.0](https://github.com/nianticlabs/spz/releases/tag/v3.0.0)（同日发布）：**库版本 3.0.0 与文件格式 v4 是不同编号**。ZSTD 多流改动 [#73](https://github.com/nianticlabs/spz/pull/73) 于 2026-04-29 合入。当前 main [affd0ec](https://github.com/nianticlabs/spz/commit/affd0ecea7fbb4c265ee119475af7ee5b2997482)（2026-08-05）最近修正大模型 PLY 写出溢出与分块，不是新的浏览器解压加速；根 [LICENSE](https://github.com/nianticlabs/spz/blob/affd0ecea7fbb4c265ee119475af7ee5b2997482/LICENSE) 为 MIT，Niantic Labs 版权所有。

[作者实现 load-spz.cc](https://github.com/nianticlabs/spz/blob/affd0ecea7fbb4c265ee119475af7ee5b2997482/src/cc/load-spz.cc)采用 32 字节头、流目录与独立属性压缩流，默认压缩级别为 12。原生 C++ 解压通过并行任务直接写各属性目标；Emscripten 分支仍按流串行调用 ZSTD_decompress，并明确留下并行后续事项。因此不能把原生多线程数据等同于浏览器 WASM 表现。[公开构建说明](https://github.com/nianticlabs/spz/blob/affd0ecea7fbb4c265ee119475af7ee5b2997482/README.md)使用 CPU 上的 C++ / libz / libzstd，支持 Emscripten；这是 codec，不是 WebGL2/WebGPU/Metal/CUDA 渲染后端。

Spark main 仍为 2026-10-20 的 [ffe210d / v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0)，MIT；v4 读取 [#484](https://github.com/sparkjsdev/spark/pull/484) 于 2026-10-15 合入。[固定版本 spz.rs](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/rust/spark-lib/src/spz.rs)先等完整 v4 输入，以 ruzstd 逐流追加到统一缓冲，再消费属性并移除已读字节；不是上游 C++ 并行直写路径。这些区别可用于后续剖析，但尚未证明哪个步骤主导本项目慢值。本次只验证现有 WebGL2/WASM，经 ANGLE Metal 执行，未测试原生 C++、C++ WASM、WebGPU 或 CUDA 性能。

[同属性实验](SPZ-V4.md)用系统 Zstandard 1.5.7、level 12、单线程生成六个独立帧，逐段回读校验，并把 AP16 副本重新绑定到实际 v4 文件。没有复用 Niantic 编码器或改变 SH、点序、量化和坐标。32 个正式样本中，v4 文件减少 8.8% / 10.2%，初始化中位数反而增加 16.95 / 10.80ms；36 组解码属性与 52 次 RGBA 对照均一致。暂不采用为初始化优化，不据此否定弱网络端到端收益；下载、冷运行时、峰值内存和其它解码器仍未测。

重新阅读 [KISS-GS v1 §3.5、§6.1](https://arxiv.org/html/2608.26948v1#S3.SS5)（2026-08-27，ECCV 2026，arXiv 永久非独占分发许可）：SOG-XT 包含位置重新量化、SH 码本及图像编码，不能视作本实验这种属性字节不变的容器转换。论文 CPU 解码计时含读取、不含 PLY 写出，并另有慢样本剔除协议；本实验保留全部八个正式样本，不能直接合并时间或套用论文速度。独立脚本与完整实现的公开代码、许可限制仍见上一节，未复制算法或改训练。后续优先取得解压/属性消费的分段证据，涉及加载接入时再验证网络、取消、回退及峰值缓冲。

### 已修复：上下文丢失后的页面状态与释放

2026-10-30 核对 Spark main 仍为 `ffe210d`（2026-10-20），最新 [v2.4.0](https://github.com/sparkjsdev/spark/releases/tag/v2.4.0) 同日发布；[MIT 许可](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/LICENSE)，保留 World Labs 版权。新读 [#476](https://github.com/sparkjsdev/spark/pull/476)（2026-10-15 合入）及[固定实现](https://github.com/sparkjsdev/spark/blob/ffe210dc0a45d0515a06c9235878108112827d61/src/SparkRenderer.ts)：dispose 停止排序/LoD Worker 与定时任务，只在已经释放时吞掉相关异步拒绝；未释放时仍传播错误，SplatMesh.initialized 不变。不能把停止绘制等同于执行释放。

另读 [#480](https://github.com/sparkjsdev/spark/pull/480)（2026-10-12 合入）：解析池遇到 WASM trap 后才替换损坏 Worker；文档级池和渲染器的排序 Worker 生命周期不同。当前已安装这些改动，不再升级依赖。[本项目修复](CONTEXT-LOSS.md)在上下文丢失时释放查看器，并让页面终态优先于异步收尾；六项检查每文档两 Worker 中一个终止，未宣称全部解析任务或内存同步回收。此路径为 WebGL2/WASM，经 ANGLE Metal 运行；不是 WebGPU device.lost、原生 Metal 或 CUDA 恢复实现。

重新阅读 [WebSplatter v1 §4.2、§4.5](https://arxiv.org/html/2602.03207v1#S4.SS2)（2026-02-03，arXiv 永久非独占许可）：论文将设备兼容性、失败和内存占用与帧时间分列，支持把可用性纳入验收；它没有证明本项目的自动上下文恢复能力。作者 [main 16bb06e](https://github.com/websplatter/WebSplatter/tree/16bb06e86b8fb12193d4bb4cd2b0b3d4f3ab62be)仍为 2026-08-29，最新 Release 1.0.0 为 2026-08-10，无说明正文，既有 MIT / WebGPU 范围不变；未移植其算法或引用跑分。

采用 [Khronos WEBGL_lose_context](https://registry.khronos.org/webgl/extensions/WEBGL_lose_context/)（ratified revision 15，2020-02-06）产生真实浏览器丢失事件，分别检查加载、评测收尾与刷新。扩展模拟不能代表自然 GPU 故障。[WebGL 上下文说明](https://registry.khronos.org/webgl/specs/latest/1.0/#5.15.2)为 2026-06-30 编辑草案，恢复后旧资源失效，需要重建资源；本项目目前明确采用整页刷新，原地恢复与硬件故障路径保留待验证。


### 暂不采用：原生展开再装入 stored gzip

2026-10-31 复核 Spark main / 最新发行仍为 [ffe210d / 2.4.0](https://github.com/sparkjsdev/spark/tree/ffe210dc0a45d0515a06c9235878108112827d61)（2026-10-20，MIT）。新检索并阅读 [#181](https://github.com/sparkjsdev/spark/pull/181) 的作者实现：2025-09-25 合并，将旧 TypeScript fflate 换成 DecompressionStream，并把读头/属性接口改为异步；其数字属于旧架构。当前 Rust 解码已由 [#485](https://github.com/sparkjsdev/spark/pull/485)（2026-10-16）切为 flate2 / zlib-rs，不能将旧 PR 当作尚未合入的 2.4.0 补丁。

重读 [Visionary v1 §3.4、§4.1](https://arxiv.org/html/2512.08478v1#S3.SS4)（2025-12-09，arXiv 永久非独占许可）和[原生 SPZ 展开实现](https://github.com/Visionary-Laboratory/visionary/blob/76a2b93cec0e0dfaeb598fd320b6ceabf4b39d48/src/io/spz_loader.ts)。作者 main 仍为 2026-10-15 的 76a2b93、Apache-2.0、无 Release。原生 gzip 可独立于 WebGPU 使用，但论文 WebGPU/ONNX 与 RTX 4090 测量不能推导 WebGL2/M5 的启动性能；未测试其 Metal 路径，也不涉及 CUDA 训练。

据此验证一个边界明确的假设：保留原始下载文件，在浏览器原生展开后无损转装 stored gzip，继续调用 Spark 原有属性转换。32 个正式样本中，预处理 43.90 / 32.15ms 基本抵消初始化减少的 46.75 / 34.20ms，总等待只少 0.10 / 0.30ms；36 组属性及 52 次像素控制一致。详见[原生解压实验](SPZ-NATIVE.md)。暂不采用，未更改生产 PLY 或候选加载器。

下一步需要直接观测 Worker/WASM 的分段和峰值缓冲，再判断是否值得提供裸属性输入或直接写入接口。当前结果只排除此适配层的明显总等待收益，不否定原生解压本身；也没有证明解码、转换或复制中的任何一项是唯一瓶颈。HTTP、冷运行时、取消与回退仍未测。
