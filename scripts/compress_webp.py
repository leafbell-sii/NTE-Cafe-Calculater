# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10.0.0"]
# ///
"""WebP 이미지 용량 압축 스크립트.

사용 예시:
  uv run scripts/compress_webp.py src/assets/portraits/nitsa.webp
  uv run scripts/compress_webp.py src/assets/portraits/ --quality 82
  uv run scripts/compress_webp.py input.webp -o output.webp --target-kb 15
  uv run scripts/compress_webp.py input.webp --max-size 160x192 --quality 82
"""
from __future__ import annotations

import argparse
import io
import sys
from pathlib import Path
from PIL import Image


def parse_size(spec: str) -> tuple[int, int]:
    try:
        w_str, h_str = spec.lower().split("x", 1)
        w, h = int(w_str), int(h_str)
        if w <= 0 or h <= 0:
            raise ValueError
        return w, h
    except ValueError:
        raise argparse.ArgumentTypeError(f"크기는 WxH 형식의 양의 정수여야 합니다: {spec}")


def encode_webp(im: Image.Image, quality: int, method: int) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="WEBP", quality=quality, method=method)
    return buf.getvalue()


def encode_to_target_kb(im: Image.Image, target_kb: float, max_quality: int, min_quality: int, method: int) -> tuple[bytes, int]:
    target_bytes = int(target_kb * 1024)
    best = encode_webp(im, max_quality, method)
    if len(best) <= target_bytes:
        return best, max_quality

    lo, hi = min_quality, max_quality
    best_q = min_quality
    best_data = encode_webp(im, min_quality, method)

    while lo <= hi:
        mid = (lo + hi) // 2
        data = encode_webp(im, mid, method)
        if len(data) <= target_bytes:
            best_data, best_q = data, mid
            lo = mid + 1
        else:
            hi = mid - 1
    return best_data, best_q


def collect_targets(paths: list[Path]) -> list[Path]:
    files: list[Path] = []
    for p in paths:
        if p.is_dir():
            files.extend(sorted(p.glob("*.webp")))
        elif p.is_file():
            files.append(p)
        else:
            print(f"[건너뜀] 경로를 찾을 수 없음: {p}", file=sys.stderr)
    return files


def main() -> int:
    parser = argparse.ArgumentParser(description="WebP 이미지 압축 도구")
    parser.add_argument("paths", nargs="+", type=Path, help="압축할 WebP 파일 또는 디렉토리")
    parser.add_argument("-o", "--output", type=Path, help="출력 경로 (단일 파일 입력 시에만 사용)")
    parser.add_argument("-q", "--quality", type=int, default=82, help="WebP 품질 1~100 (기본: 82)")
    parser.add_argument("--min-quality", type=int, default=40, help="--target-kb 사용 시 최소 품질 (기본: 40)")
    parser.add_argument("--target-kb", type=float, help="목표 최대 용량(KB). 초과 시 품질을 자동 조절")
    parser.add_argument("--max-size", type=parse_size, help="최대 해상도 WxH (비율 유지 축소, 예: 160x192)")
    parser.add_argument("--method", type=int, default=6, choices=range(0, 7), help="WebP 압축 레벨 0~6 (기본: 6)")
    parser.add_argument("--dry-run", action="store_true", help="파일을 덮어쓰지 않고 예상 용량만 출력")
    args = parser.parse_args()

    files = collect_targets(args.paths)
    if not files:
        print("처리할 파일이 없습니다.", file=sys.stderr)
        return 1
    if args.output and len(files) > 1:
        print("--output 옵션은 단일 파일 입력 시에만 사용할 수 있습니다.", file=sys.stderr)
        return 1

    for src in files:
        before_bytes = src.stat().st_size
        with Image.open(src) as opened:
            im = opened.convert("RGBA") if "A" in opened.getbands() else opened.convert("RGB")
            orig_size = im.size
            if args.max_size:
                im.thumbnail(args.max_size, Image.LANCZOS)

            if args.target_kb is not None:
                data, used_q = encode_to_target_kb(im, args.target_kb, args.quality, args.min_quality, args.method)
            else:
                data, used_q = encode_webp(im, args.quality, args.method), args.quality
            new_size = im.size

        dst = args.output or src
        after_bytes = len(data)
        ratio = (1 - after_bytes / before_bytes) * 100 if before_bytes else 0.0
        tag = "[dry-run] " if args.dry_run else ""
        print(
            f"{tag}{src.name}: {orig_size[0]}x{orig_size[1]} -> {new_size[0]}x{new_size[1]} | "
            f"{before_bytes / 1024:.1f}KB -> {after_bytes / 1024:.1f}KB ({ratio:+.1f}%, q={used_q})"
        )
        if not args.dry_run:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
