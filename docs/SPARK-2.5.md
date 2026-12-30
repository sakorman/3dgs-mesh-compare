# Spark v2.5.0 隔离版本对照（`6af54f0` vs `v2.4.0`）

针对上游 [Spark v2.5.0（`6af54f0`，2026-12-25 发布，MIT）](https://github.com/sparkjsdev/spark/releases/tag/v2.5.0) 的关键更新，在隔离双构建环境中完成与主干锁定版本 `@sparkjsdev/spark@2.4.0` 的同条件实测对照。核对 `@sparkjsdev/spark` 在 npm 注册表当前最新版本仍为 `2.4.0`。

## 1. 测试方法与范围

- **对照对象**：`site-240`（主干锁定的 `2.4.0`）与 `site-250`（仅通过 Vite alias 替换为 [`sparkjsdev/spark` `6af54f0` `dist/spark.module.js`](https://github.com/sparkjsdev/spark/commit/6af54f0)，其余代码与依赖 `three@0.180.0` 完全一致）。
- **测试环境**：Apple M5，Chromium 156（Playwright `headless: false`），视口 `1440 × 1000`，`devicePixelRatio: 1`，渲染长边 `768 px`，串行 ABBA 顺序执行，GPU 基准轮次之间间隔 `10–12 s` 冷却。
- **对照项目**：
  1. **SPZ v4 解码与流式加载（[PR #513](https://github.com/sparkjsdev/spark/pull/513) `zrip` + [PR #524](https://github.com/sparkjsdev/spark/pull/524)）**：使用 `pipes-v4.spz`（`11.44 MB`、`300,000` 点、SH3）与 `office-v4.spz`（`8.02 MB`、`231,428` 点、SH3）分别测本地整包解码（6 轮 `ABBAAB`）与 `8 MiB/s` 流式加载（4 轮 `ABBA`），并核对 768 px 留出画质与画布像素。
  2. **`trimAccumulators()` 显存槽位回收（[PR #505](https://github.com/sparkjsdev/spark/pull/505)）**：沿默认 `.ply.gz` 顺序加载 `pipes`（30 万点）→ 切换 `office`（231,428 点）→ 调用 `spark.trimAccumulators()` → 切回 `pipes` 验证静态像素 SHA-256 与 `dispose()` 纹理释放。
  3. **默认 PLY 静态与运动性能（含 [PR #528](https://github.com/sparkjsdev/spark/pull/528)、[PR #538](https://github.com/sparkjsdev/spark/pull/538) 等）**：768 px 下执行 4×40（160 帧）固定照片 `ABBA`（含 Mesh GPU 对照）与 90 帧固定运动相机轨迹 `ABBA`。
  4. **RAD 分页 LoD（`guarded=1, maxPagedSplats=524288, mpr=4096`）**：`8 MiB/s` 首帧与全块就绪、768 px 留出画质及 90 帧运动相机轨迹 `ABBA`。
- 原始指标见 [spark-2.5.0-2026-12-30.json](benchmarks/spark-2.5.0-2026-12-30.json)。

## 2. 实测结果

### 2.1 SPZ v4 解码与 8 MiB/s 流式（`zrip` + 增量解码）

| 场景 / 路径 | 指标 | `2.4.0`（`ruzstd`）中位 | `2.5.0`（`zrip`）中位 | 变化幅度 | 768 px 画布/画质差异 |
| --- | --- | --- | --- | --- | --- |
| `pipes-v4.spz` 本地缓冲 | `gaussianInitialize` / 总耗时 | `262.6 ms` / `472.4 ms` | **`173.6 ms` / `352.3 ms`** | **−33.9% / −25.4%** | `maxDiff = 0`（16.0974 dB / 0.7295） |
| `office-v4.spz` 本地缓冲 | `gaussianInitialize` / 总耗时 | `192.9 ms` / `412.1 ms` | **`133.4 ms` / `355.6 ms`** | **−30.8% / −13.7%** | `maxDiff = 0`（18.6567 dB / 0.8360） |
| `pipes-v4.spz` `8 MiB/s` 流式 | `gaussianInitialize` / 总耗时 | `1,603.6 ms` / `1,746.1 ms` | **`1,389.9 ms` / `1,563.0 ms`** | **−13.3% / −10.5%** | — |
| `office-v4.spz` `8 MiB/s` 流式 | `gaussianInitialize` / 总耗时 | `1,135.1 ms` / `1,325.0 ms` | **`978.4 ms` / `1,153.7 ms`** | **−13.8% / −12.9%** | — |

注：默认正式清单仍采用 `.ply.gz`；与 `2026-10-30` 结论一致，当前 `office-v4.spz` 留出画质比 PLY（18.9534 dB）低 0.2967 dB。

### 2.2 `trimAccumulators()` 切小场景回收（PLY `pipes` 300k → `office` 231,428）

| 状态 | `current.maxSplats` | `display.maxSplats` | `accumulators` 上限 | `info.memory.textures` | 切换后 768 px 留出 PSNR / `2.5.0 vs 2.4.0` 差 |
| --- | --- | --- | --- | --- | --- |
| `2.4.0` 切至 `office` | `301,056` | `301,056` | `[0, 301,056]` | `14` | `18.9534 dB / 0.8390` |
| `2.5.0` 调用 `trimAccumulators()` 前 | `301,056` | `301,056` | `[0, 301,056]` | `14` | — |
| `2.5.0` 调用 `trimAccumulators()` 后 | **`233,472`**（−22.45%） | **`233,472`**（−22.45%） | **`[0, 233,472]`** | **`12`** | `18.9534 dB / 0.8390`（`maxDiff = 0`） |

切回 `pipes` 后静态画布 SHA-256 完全一致，`dispose()` 后两侧均释放至 `geometries = 1, textures = 3`。

### 2.3 默认 PLY 静态 / 运动与 RAD 分页对照（持平、未见帧级提速）

| 模式 / 场景 | 口径 | `2.4.0` 实测 | `2.5.0` 实测 | 结论 |
| --- | --- | --- | --- | --- |
| PLY 静态 160 帧（`pipes`） | GPU 中位 / FPS / Mesh GPU | `6.095, 5.991 ms`（均值 `6.043`）/ `120.0` / `0.132–0.311 ms` | `6.087, 6.280 ms`（均值 `6.183`）/ `120.4` / `0.142–0.186 ms` | 噪声内持平（CPU 同为 `0.100 ms`） |
| PLY 静态 160 帧（`office`） | GPU 中位 / FPS / Mesh GPU | `5.335, 5.112 ms`（均值 `5.223`）/ `120.9` / `0.219–0.399 ms` | `4.929, 5.128 ms`（均值 `5.028`）/ `119.5` / `0.206–0.450 ms` | 噪声内持平（±3.7%） |
| PLY 90 帧运动（`pipes`） | GPU P50 / P95 / FPS | `8.336 / 14.595`（首轮热身异常），`5.864 / 7.432 ms` / `118.6` | `6.505 / 12.722`，`6.350 / 10.232 ms` / `118.5–118.6` | 无稳定提速（`sort 98.9%`, `lag45 ≤ 0.0005%`） |
| PLY 90 帧运动（`office`） | GPU P50 / P95 / FPS | `4.885 / 6.673`，`5.207 / 6.662 ms` / `118.7` | `4.764 / 5.582`，`4.745 / 5.678 ms` / `118.7` | 噪声内接近（P95 降 ~1 ms，帧率持平） |
| RAD 分页 `8 MiB/s` 加载（`pipes` / `office`） | 首帧 / 全块就绪 / 768 px | `596.3 / 2,522.7 ms`（16.371 dB），`575.7 / 1,817.3 ms`（19.996 dB） | `593.6 / 2,522.2 ms`（16.371 dB），`583.5 / 1,827.5 ms`（19.996 dB） | 持平 |
| RAD 分页 90 帧运动（`pipes` / `office`） | GPU P50 均值 / 第 45 帧滞后 | `12.081 ms`（0.21%–7.13%），`8.786 ms`（0.07%–59.6%） | `12.720 ms`，`9.271 ms` | 持平；分页树遍历与第 45 帧滞后未改善 |
| Vite 生产主包体积 | `main.js` raw / gzip | `3,310.11 kB` / `1,104.93 kB` | `3,350.81 kB` / `1,134.36 kB` | **`+40.70 kB` raw / `+29.43 kB` gzip** |

**机理核对**：Spark `v2.5.0` 的 [PR #528](https://github.com/sparkjsdev/spark/commit/ffb10ba) 通过 `"pixelStorei" in renderer.state ? renderer.state : gl` 规避重复 GL 查询，而主干使用的 `three@0.180.0` `WebGLState` 尚未实现 `pixelStorei`，实际仍回退到 `gl` 调用；且 `v2.5.0` 未修改 `splatVertex.glsl`/`splatFragment.glsl`，因此默认 `.ply.gz` 管线与 `RAD-Paged` 帧耗时均无净改善。

## 3. 结论与局限

1. **暂不以手动打包文件替换主干 `2.4.0`**：在当前默认 `.ply.gz` 管线与 `three@0.180.0` 下，`v2.5.0` 无稳定帧级加速却增加 `+40.70 kB` 主包体积，且 npm 尚未发布 `2.5.0`。
2. **明确后续升级触发条件**：一旦 `@sparkjsdev/spark@2.5.0` 发布至 npm，或项目接入多场景缩容时的 `trimAccumulators()`（已实证 `-22.45%` 缓冲槽位且像素零差）、SPZ v4 流式（`-30.8%~-33.9%` 本地初始化、`-10.5%~-12.9%` 8 MiB/s 加载）或同步升级 `three` 以启用 `#528`，即可直接升级受惠。
3. **局限**：仅在桌面 Apple M5 + Chromium 156 WebGL2 + `768 px` 验证，未测 WebGPU、原生 Metal、CUDA、移动端及 SOG v3（#506）。
