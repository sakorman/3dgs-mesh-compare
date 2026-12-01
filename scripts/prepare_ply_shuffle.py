"""Build isolated byte-shuffle samples from the two published Brush PLY files."""
import gzip
import hashlib
import json
import platform
import subprocess
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".qa" / "ply-shuffle"
BLOCK_SIZES = (256, 4096)


def shuffle(raw, header_end, stride, block_vertices):
    # Each experimental block groups equal byte offsets across vertex records.
    shuffled = bytearray(raw[:header_end])
    shuffled[:4] = b"bs1\n"
    for pos in range(header_end, len(raw), block_vertices * stride):
        block = raw[pos:pos + block_vertices * stride]
        for lane in range(stride):
            shuffled.extend(block[lane::stride])
    return shuffled


def prepare(scene):
    base = ROOT / "public" / "scenes" / scene
    meta = json.loads((base / "scene.json").read_text())["gaussian"]
    original = (base / meta["url"]).read_bytes()
    if hashlib.sha256(original).hexdigest() != meta["sha256"]:
        raise ValueError(f"{scene}: source gzip differs from manifest")
    raw = gzip.decompress(original)
    header_end = raw.index(b"end_header\n") + len(b"end_header\n")
    lines = raw[:header_end].decode("ascii").splitlines()
    elements = [line for line in lines if line.startswith("element ")]
    properties = [line.split() for line in lines if line.startswith("property ")]
    count = meta["count"]
    if (lines[:2] != ["ply", "format binary_little_endian 1.0"]
            or elements != [f"element vertex {count}"]
            or not properties or not all(p[:2] == ["property", "float"] for p in properties)):
        raise ValueError(f"{scene}: expected one fixed-width float vertex element")
    stride = len(properties) * 4
    if len(raw) != meta["decodedBytes"] or len(raw) != header_end + count * stride:
        raise ValueError(f"{scene}: unexpected PLY body size")

    control = gzip.compress(raw, compresslevel=6, mtime=0)
    (OUT / f"{scene}-control.bin").write_bytes(control)
    candidates = {}
    for block_vertices in BLOCK_SIZES:
        packed = gzip.compress(shuffle(raw, header_end, stride, block_vertices), compresslevel=6, mtime=0)
        (OUT / f"{scene}-{block_vertices}.bin").write_bytes(packed)
        candidates[block_vertices] = len(packed)
    return {
        "headerBytes": header_end, "stride": stride, "vertices": count,
        "sourceGzipBytes": len(original), "controlGzipBytes": len(control),
        "controlMatchesPublished": control == original, "shuffleGzipBytes": candidates,
        "rawBytes": len(raw), "rawSha256": hashlib.sha256(raw).hexdigest(),
        "sourceGzipSha256": meta["sha256"],
    }


if __name__ == "__main__":
    git_root = subprocess.check_output(["git", "rev-parse", "--show-toplevel"], cwd=ROOT, text=True)
    if Path(git_root.strip()) != ROOT:
        raise RuntimeError("Expected the comparison repository")
    OUT.mkdir(parents=True, exist_ok=True)
    report = {"python": platform.python_version(),
              "zlib": zlib.ZLIB_RUNTIME_VERSION,
              "scenes": {scene: prepare(scene) for scene in ("pipes", "office")}}
    (OUT / "manifest.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))
