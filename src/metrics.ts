import type { Quality, Sample, Summary } from "./types";

export function quantile(values: number[], q: number) {
  if (!values.length) throw new Error("没有有效样本");
  const a = [...values].sort((x, y) => x - y),
    p = (a.length - 1) * q,
    i = Math.floor(p);
  return a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (p - i);
}

export function summarize(samples: Sample[]): Summary {
  const cpu = samples.map((s) => s.cpuMs),
    frames = samples.map((s) => s.intervalMs),
    gpu = samples.flatMap((s) => (s.gpuMs === null ? [] : [s.gpuMs]));
  return {
    cpuMedian: quantile(cpu, 0.5),
    cpuP95: quantile(cpu, 0.95),
    frameMedian: quantile(frames, 0.5),
    fps: 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length),
    gpuMedian: gpu.length ? quantile(gpu, 0.5) : null,
    samples,
  };
}

const SSIM_WEIGHTS = (() => {
  const weights = Array.from({ length: 11 }, (_, i) =>
    Math.exp(-((i - 5) ** 2) / (2 * 1.5 ** 2)),
  );
  const total = weights.reduce((x, y) => x + y);
  return Float64Array.from(weights, (v) => v / total);
})();

// Reuse scratch across quality() calls (up to ~4K width = ~2 MiB) to avoid per-call Float64Array GC churn.
const MAX_CACHED_SCRATCH = 262144;
let cachedScratch = new Float64Array(0);

function acquireScratch(length: number): Float64Array {
  if (length <= MAX_CACHED_SCRATCH) {
    if (cachedScratch.length < length) cachedScratch = new Float64Array(length);
    return cachedScratch;
  }
  return new Float64Array(length);
}

// Wang et al. SSIM: 11×11 Gaussian window, sigma=1.5, valid interior,
// per-channel RGB, L=255; no crop/masking of missing Mesh geometry.
export function quality(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  w: number,
  h: number,
): Quality {
  if (w < 11 || h < 11 || a.length !== w * h * 4 || a.length !== b.length)
    throw new Error("画质图像尺寸不匹配");
  const innerW = w - 10;
  const ringPlane = 11 * innerW;
  const buf = acquireScratch(w * 5 + ringPlane * 5);
  const rx = buf.subarray(0, w);
  const ry = buf.subarray(w, w * 2);
  const rxx = buf.subarray(w * 2, w * 3);
  const ryy = buf.subarray(w * 3, w * 4);
  const rxy = buf.subarray(w * 4, w * 5);
  const hx = buf.subarray(w * 5, w * 5 + ringPlane);
  const hy = buf.subarray(w * 5 + ringPlane, w * 5 + ringPlane * 2);
  const hxx = buf.subarray(w * 5 + ringPlane * 2, w * 5 + ringPlane * 3);
  const hyy = buf.subarray(w * 5 + ringPlane * 3, w * 5 + ringPlane * 4);
  const hxy = buf.subarray(w * 5 + ringPlane * 4, w * 5 + ringPlane * 5);

  const k0 = SSIM_WEIGHTS[5];
  const k1 = SSIM_WEIGHTS[6];
  const k2 = SSIM_WEIGHTS[7];
  const k3 = SSIM_WEIGHTS[8];
  const k4 = SSIM_WEIGHTS[9];
  const k5 = SSIM_WEIGHTS[10];
  const c1 = 6.5025;
  const c2 = 58.5225;
  let mse = 0;
  let mae = 0;
  let ssim = 0;

  // Compute one channel at a time in an 11-row rolling ring buffer (~480 KiB at 1024 px)
  // rather than materializing 15 full-frame Float64Array planes per channel.
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < h; y++) {
      let idx = y * w * 4 + c;
      for (let x = 0; x < w; x++, idx += 4) {
        const vx = a[idx];
        const vy = b[idx];
        rx[x] = vx;
        ry[x] = vy;
        rxx[x] = vx * vx;
        ryy[x] = vy * vy;
        rxy[x] = vx * vy;
        const diff = vx - vy;
        mse += diff * diff;
        mae += diff < 0 ? -diff : diff;
      }

      const ringOff = (y % 11) * innerW;
      for (let i = 0; i < innerW; i++) {
        const xc = i + 5;
        hx[ringOff + i] =
          k0 * rx[xc] +
          k1 * (rx[xc - 1] + rx[xc + 1]) +
          k2 * (rx[xc - 2] + rx[xc + 2]) +
          k3 * (rx[xc - 3] + rx[xc + 3]) +
          k4 * (rx[xc - 4] + rx[xc + 4]) +
          k5 * (rx[xc - 5] + rx[xc + 5]);
        hy[ringOff + i] =
          k0 * ry[xc] +
          k1 * (ry[xc - 1] + ry[xc + 1]) +
          k2 * (ry[xc - 2] + ry[xc + 2]) +
          k3 * (ry[xc - 3] + ry[xc + 3]) +
          k4 * (ry[xc - 4] + ry[xc + 4]) +
          k5 * (ry[xc - 5] + ry[xc + 5]);
        hxx[ringOff + i] =
          k0 * rxx[xc] +
          k1 * (rxx[xc - 1] + rxx[xc + 1]) +
          k2 * (rxx[xc - 2] + rxx[xc + 2]) +
          k3 * (rxx[xc - 3] + rxx[xc + 3]) +
          k4 * (rxx[xc - 4] + rxx[xc + 4]) +
          k5 * (rxx[xc - 5] + rxx[xc + 5]);
        hyy[ringOff + i] =
          k0 * ryy[xc] +
          k1 * (ryy[xc - 1] + ryy[xc + 1]) +
          k2 * (ryy[xc - 2] + ryy[xc + 2]) +
          k3 * (ryy[xc - 3] + ryy[xc + 3]) +
          k4 * (ryy[xc - 4] + ryy[xc + 4]) +
          k5 * (ryy[xc - 5] + ryy[xc + 5]);
        hxy[ringOff + i] =
          k0 * rxy[xc] +
          k1 * (rxy[xc - 1] + rxy[xc + 1]) +
          k2 * (rxy[xc - 2] + rxy[xc + 2]) +
          k3 * (rxy[xc - 3] + rxy[xc + 3]) +
          k4 * (rxy[xc - 4] + rxy[xc + 4]) +
          k5 * (rxy[xc - 5] + rxy[xc + 5]);
      }

      if (y >= 10) {
        const o5 = ((y - 10) % 11) * innerW;
        const p5 = (y % 11) * innerW;
        const o4 = ((y - 9) % 11) * innerW;
        const p4 = ((y - 1) % 11) * innerW;
        const o3 = ((y - 8) % 11) * innerW;
        const p3 = ((y - 2) % 11) * innerW;
        const o2 = ((y - 7) % 11) * innerW;
        const p2 = ((y - 3) % 11) * innerW;
        const o1 = ((y - 6) % 11) * innerW;
        const p1 = ((y - 4) % 11) * innerW;
        const o0 = ((y - 5) % 11) * innerW;
        for (let i = 0; i < innerW; i++) {
          const mx =
            k0 * hx[o0 + i] +
            k1 * (hx[o1 + i] + hx[p1 + i]) +
            k2 * (hx[o2 + i] + hx[p2 + i]) +
            k3 * (hx[o3 + i] + hx[p3 + i]) +
            k4 * (hx[o4 + i] + hx[p4 + i]) +
            k5 * (hx[o5 + i] + hx[p5 + i]);
          const my =
            k0 * hy[o0 + i] +
            k1 * (hy[o1 + i] + hy[p1 + i]) +
            k2 * (hy[o2 + i] + hy[p2 + i]) +
            k3 * (hy[o3 + i] + hy[p3 + i]) +
            k4 * (hy[o4 + i] + hy[p4 + i]) +
            k5 * (hy[o5 + i] + hy[p5 + i]);
          const ex =
            k0 * hxx[o0 + i] +
            k1 * (hxx[o1 + i] + hxx[p1 + i]) +
            k2 * (hxx[o2 + i] + hxx[p2 + i]) +
            k3 * (hxx[o3 + i] + hxx[p3 + i]) +
            k4 * (hxx[o4 + i] + hxx[p4 + i]) +
            k5 * (hxx[o5 + i] + hxx[p5 + i]);
          const ey =
            k0 * hyy[o0 + i] +
            k1 * (hyy[o1 + i] + hyy[p1 + i]) +
            k2 * (hyy[o2 + i] + hyy[p2 + i]) +
            k3 * (hyy[o3 + i] + hyy[p3 + i]) +
            k4 * (hyy[o4 + i] + hyy[p4 + i]) +
            k5 * (hyy[o5 + i] + hyy[p5 + i]);
          const exy =
            k0 * hxy[o0 + i] +
            k1 * (hxy[o1 + i] + hxy[p1 + i]) +
            k2 * (hxy[o2 + i] + hxy[p2 + i]) +
            k3 * (hxy[o3 + i] + hxy[p3 + i]) +
            k4 * (hxy[o4 + i] + hxy[p4 + i]) +
            k5 * (hxy[o5 + i] + hxy[p5 + i]);
          const vx = Math.max(0, ex - mx * mx);
          const vy = Math.max(0, ey - my * my);
          const cov = exy - mx * my;
          ssim +=
            ((2 * mx * my + c1) * (2 * cov + c2)) /
            ((mx * mx + my * my + c1) * (vx + vy + c2));
        }
      }
    }
  }

  mse /= w * h * 3;
  return {
    psnr: mse === 0 ? null : 10 * Math.log10((255 * 255) / mse),
    ssim: ssim / (innerW * (h - 10) * 3),
    mae: mae / (w * h * 3),
  };
}
