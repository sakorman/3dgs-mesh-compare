const root = "/.qa/ply-shuffle/";
type Asset = {
  headerBytes: number; stride: number; vertices: number; rawBytes: number;
  rawSha256: string; controlGzipBytes: number; shuffleGzipBytes: Record<string, number>;
};
type Layout = "control" | "256" | "4096";
const layouts: Layout[] = ["control", "256", "4096"];

async function readBlob(scene: string, layout: Layout, asset: Asset, signal?: AbortSignal) {
  const response = await fetch(root + scene + "-" + layout + ".bin", { signal });
  if (!response.ok) throw new Error("无法读取实验模型 " + response.status);
  const blob = await response.blob();
  if (blob.size !== (layout === "control" ? asset.controlGzipBytes : asset.shuffleGzipBytes[layout]))
    throw new Error("压缩文件长度不符");
  return blob;
}

async function decode(blob: Blob, asset: Asset, layout: Layout) {
  const t0 = performance.now();
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  const raw = await new Response(stream).arrayBuffer();
  const inflated = performance.now();
  if (raw.byteLength !== asset.rawBytes) throw new Error("正文长度不符");
  if (layout !== "control") {
    const bytes = new Uint8Array(raw);
    if (bytes[0] !== 98 || bytes[1] !== 115 || bytes[2] !== 49 || bytes[3] !== 10)
      throw new Error("缺少重排标识");
    const { headerBytes, stride, vertices } = asset;
    if (headerBytes + stride * vertices !== raw.byteLength) throw new Error("顶点布局不符");
    bytes.set([112, 108, 121]); // Restore the original "ply" signature.
    const blockBytes = Number(layout) * stride;
    const scratch = new Uint8Array(blockBytes);
    for (let base = headerBytes; base < bytes.length; base += blockBytes) {
      const end = Math.min(base + blockBytes, bytes.length);
      scratch.set(bytes.subarray(base, end));
      let src = 0;
      for (let lane = 0; lane < stride; lane++)
        for (let dest = base + lane; dest < end; dest += stride)
          bytes[dest] = scratch[src++];
    }
  }
  const done = performance.now();
  return { raw, inflateMs: inflated - t0, finishMs: done - inflated, totalMs: done - t0 };
}

const manifest = await fetch(root + "manifest.json").then(r => {
  if (!r.ok) throw new Error("请先生成独立实验文件");
  return r.json();
});
const assets: Record<string, Asset> = manifest.scenes;
const viewer = new URLSearchParams(location.search).get("viewer");
if (viewer === "256" || viewer === "4096") {
  // Feed recovered PLY to the normal viewer. Both GLB and photos use their published paths.
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const match = /^\/scenes\/(pipes|office)\/gaussians\.ply\.gz$/.exec(url.pathname);
    if (url.origin !== location.origin || !match) return originalFetch(input, init);
    const scene = match[1];
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const blob = await readBlob(scene, viewer, assets[scene], signal);
    const { raw } = await decode(blob, assets[scene], viewer);
    signal?.throwIfAborted();
    return new Response(raw);
  };
  await import("../../src/main");
} else {
  const button = document.querySelector<HTMLButtonElement>("#run")!;
  const output = document.querySelector("#output")!;
  button.onclick = async () => {
    button.disabled = true;
    const samples = [];
    try {
      for (const [scene, asset] of Object.entries(assets)) {
        const blobs = new Map<Layout, Blob>();
        for (const layout of layouts) blobs.set(layout, await readBlob(scene, layout, asset));
        // One warmup each, then all six permutations in serial.
        const orders = ["012", "012", "120", "201", "210", "021", "102"];
        for (const [round, order] of orders.entries()) {
          for (const index of order) {
            const layout = layouts[Number(index)];
            output.textContent = scene + " · " + layout + " · " + round;
            const { raw, ...timing } = await decode(blobs.get(layout)!, asset, layout);
            const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", raw));
            const hex = Array.from(digest, n => n.toString(16).padStart(2, "0")).join("");
            if (hex !== asset.rawSha256) throw new Error(scene + " PLY 摘要不符");
            samples.push({ scene, layout, warmup: round === 0, ...timing });
          }
        }
      }
      output.textContent = JSON.stringify({ ...manifest, browser: navigator.userAgent, samples }, null, 2);
    } catch (error) {
      output.textContent = String(error);
    } finally {
      button.disabled = false;
    }
  };
}
export {};
