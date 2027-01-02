import test from "node:test";
import assert from "node:assert/strict";
import { quality, quantile, summarize } from "../src/metrics";

function naiveQuality(a: Uint8ClampedArray, b: Uint8ClampedArray, w: number, h: number) {
  const weights = Array.from({ length: 11 }, (_, i) => Math.exp(-((i - 5) ** 2) / (2 * 1.5 ** 2)));
  const sum = weights.reduce((x, y) => x + y);
  const k = weights.map((v) => v / sum);
  let mse = 0, mae = 0, ssim = 0;
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < w * h; i++) {
      const d = a[i * 4 + c] - b[i * 4 + c];
      mse += d * d;
      mae += Math.abs(d);
    }
    for (let y = 5; y < h - 5; y++) {
      for (let x = 5; x < w - 5; x++) {
        let mx = 0, my = 0, ex = 0, ey = 0, exy = 0;
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            const wgt = k[dy + 5] * k[dx + 5];
            const idx = ((y + dy) * w + (x + dx)) * 4 + c;
            const vx = a[idx], vy = b[idx];
            mx += vx * wgt;
            my += vy * wgt;
            ex += vx * vx * wgt;
            ey += vy * vy * wgt;
            exy += vx * vy * wgt;
          }
        }
        const vx = Math.max(0, ex - mx * mx), vy = Math.max(0, ey - my * my), cov = exy - mx * my;
        ssim += ((2 * mx * my + 6.5025) * (2 * cov + 58.5225)) / ((mx * mx + my * my + 6.5025) * (vx + vy + 58.5225));
      }
    }
  }
  mse /= w * h * 3;
  return {
    psnr: mse === 0 ? null : 10 * Math.log10((255 * 255) / mse),
    ssim: ssim / ((w - 10) * (h - 10) * 3),
    mae: mae / (w * h * 3),
  };
}

test("PSNR and SSIM match analytic constant-image values", () => {
  const image = (value: number) => {
    const a = new Uint8ClampedArray(20 * 20 * 4);
    for (let i = 0; i < 400; i++) {
      a[i * 4] = a[i * 4 + 1] = a[i * 4 + 2] = value;
      a[i * 4 + 3] = 255;
    }
    return a;
  };
  const same = quality(image(100), image(100), 20, 20);
  assert.equal(same.psnr, null);
  assert.ok(Math.abs(same.ssim - 1) < 1e-8);
  assert.equal(same.mae, 0);
  const q = quality(image(100), image(120), 20, 20);
  assert.ok(Math.abs(q.psnr! - 10 * Math.log10(255 ** 2 / 400)) < 1e-8);
  assert.ok(
    Math.abs(q.ssim - (2 * 100 * 120 + 6.5025) / (10000 + 14400 + 6.5025)) <
      1e-8,
  );
  assert.equal(q.mae, 20);
});

test("rolling window matches reference 11x11 SSIM across dimensions and repeated calls", () => {
  for (const [w, h] of [[11, 11], [37, 29], [11, 11], [64, 48]]) {
    const a = new Uint8ClampedArray(w * h * 4);
    const b = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < a.length; i++) {
      a[i] = (i * 41 + 7) & 255;
      b[i] = (i * 73 + 19) & 255;
    }
    const got = quality(a, b, w, h);
    const ref = naiveQuality(a, b, w, h);
    assert.ok(Math.abs(got.psnr! - ref.psnr!) < 1e-12);
    assert.ok(Math.abs(got.ssim - ref.ssim) < 1e-12);
    assert.ok(Math.abs(got.mae - ref.mae) < 1e-12);
  }
});

test("quantiles interpolate and GPU unsupported stays null", () => {
  assert.equal(quantile([3, 1, 2, 4], 0.5), 2.5);
  assert.throws(() => quantile([], 0.5));
  const s = summarize(
    [10, 20, 30].map((n) => ({
      cpuMs: n / 10,
      intervalMs: n,
      gpuMs: null,
      draws: 1,
      triangles: 2,
    })),
  );
  assert.equal(s.fps, 50);
  assert.equal(s.gpuMedian, null);
});
test("invalid image dimensions rejected", () =>
  assert.throws(() =>
    quality(new Uint8ClampedArray(4), new Uint8ClampedArray(4), 1, 1),
  ));
