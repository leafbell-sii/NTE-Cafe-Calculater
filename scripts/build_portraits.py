# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10.0.0"]
# ///
"""캐릭터 초상화 일괄·단건 빌드 파이프라인.

src/assets/portraits/original_images/{id}.(webp|png|jpg|jpeg) 원본에서
scripts/portraits.json 의 좌표(폭 1000px 기준)로 얼굴~어깨를 5:6 크롭하고,
160x192 WebP로 압축해 src/assets/portraits/{id}.webp 에 저장한다.

사용 예시:
  uv run scripts/build_portraits.py                # 전체 일괄 변환
  uv run scripts/build_portraits.py nitsa iroi     # 지정 캐릭터만 재변환
  uv run scripts/build_portraits.py --preview      # 전체 변환 + 검수 시트 생성(temp/portraits_preview.png)
  uv run scripts/build_portraits.py --target-kb 15 # 목표 용량 이하로 품질 자동 조절
"""
from __future__ import annotations

import argparse
import io
import json
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src/assets/portraits/original_images"
OUT_DIR = ROOT / "src/assets/portraits"
CONFIG_PATH = ROOT / "scripts/portraits.json"
CHARS_PATH = ROOT / "src/data/characters.json"
DEFAULT_PREVIEW = ROOT / "temp/portraits_preview.png"

OUT_W, OUT_H = 160, 192  # 5:6, 표시 크기의 2배 이상
FACE_Y = 0.40  # 크롭 상단에서 얼굴 중심이 차지하는 비율
REF_WIDTH = 1000.0
SUPPORTED_EXTS = (".webp", ".png", ".jpg", ".jpeg")


def find_originals() -> dict[str, Path]:
    files: dict[str, Path] = {}
    if not SRC_DIR.is_dir():
        return files
    for p in sorted(SRC_DIR.iterdir()):
        if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS:
            files[p.stem] = p
    return files


def estimate_crop(im: Image.Image) -> tuple[float, float, float]:
    """portraits.json에 없는 신규 캐릭터의 얼굴 중심·크롭 폭을 알파 영역으로 자동 추정한다."""
    w, h = im.size
    scale = REF_WIDTH / w
    bbox = im.getchannel("A").getbbox()
    if not bbox:
        return 500.0, 200.0, 380.0
    left, top, right, bottom = bbox
    cx = ((left + right) / 2) * scale
    bbox_h = (bottom - top) * scale
    bbox_w = (right - left) * scale
    aspect = bbox_h / max(bbox_w, 1.0)
    y_ratio = 0.20 if aspect > 1.3 else 0.40
    cy = (top * scale) + bbox_h * y_ratio
    crop_w = 380.0 if aspect > 1.3 else min(900.0, bbox_w * 0.9)
    return cx, cy, crop_w


def crop_with_padding(im: Image.Image, x: float, y: float, crop_w: float) -> Image.Image:
    """폭 1000px 기준 좌표(x, y, crop_w)로 5:6 크롭한다. 경계를 벗어나면 투명 패딩으로 채운다."""
    src_w, src_h = im.size
    scale = src_w / REF_WIDTH
    fx = x * scale
    fy = y * scale
    cw = crop_w * scale
    ch = cw * OUT_H / OUT_W

    left = round(fx - cw / 2)
    top = round(fy - ch * FACE_Y)
    right = round(left + cw)
    bottom = round(top + ch)

    box_w, box_h = max(1, right - left), max(1, bottom - top)
    canvas = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
    src_l, src_t = max(0, left), max(0, top)
    src_r, src_b = min(src_w, right), min(src_h, bottom)
    if src_r > src_l and src_b > src_t:
        region = im.crop((src_l, src_t, src_r, src_b))
        canvas.paste(region, (src_l - left, src_t - top))

    return canvas.resize((OUT_W, OUT_H), Image.LANCZOS)


def encode_webp(im: Image.Image, quality: int, method: int) -> bytes:
    buf = io.BytesIO()
    im.save(buf, format="WEBP", quality=quality, method=method)
    return buf.getvalue()


def encode_to_target_kb(
    im: Image.Image, target_kb: float, max_quality: int, min_quality: int, method: int
) -> tuple[bytes, int]:
    target_bytes = int(target_kb * 1024)
    data = encode_webp(im, max_quality, method)
    if len(data) <= target_bytes:
        return data, max_quality

    lo, hi = min_quality, max_quality
    best_q = min_quality
    best_data = encode_webp(im, min_quality, method)
    while lo <= hi:
        mid = (lo + hi) // 2
        cand = encode_webp(im, mid, method)
        if len(cand) <= target_bytes:
            best_data, best_q = cand, mid
            lo = mid + 1
        else:
            hi = mid - 1
    return best_data, best_q


def build_preview(ids: list[str], out_path: Path) -> None:
    cols = 6
    rows = math.ceil(len(ids) / cols)
    pad = 12
    label_h = 22
    cell_w = OUT_W + pad
    cell_h = OUT_H + label_h + pad

    sheet = Image.new("RGBA", (cols * cell_w + pad, rows * cell_h + pad), (22, 18, 38, 255))
    draw = ImageDraw.Draw(sheet)

    for idx, cid in enumerate(ids):
        portrait_path = OUT_DIR / f"{cid}.webp"
        if not portrait_path.exists():
            continue
        r, c = divmod(idx, cols)
        x0 = pad + c * cell_w
        y0 = pad + r * cell_h
        # 타일 배경 (다크 테마 카드 톤)
        draw.rectangle([x0, y0, x0 + OUT_W, y0 + OUT_H], fill=(32, 26, 53, 255), outline=(74, 64, 104, 255))
        with Image.open(portrait_path) as im:
            rgba = im.convert("RGBA")
            sheet.alpha_composite(rgba, (x0, y0))
        kb = portrait_path.stat().st_size / 1024
        draw.text((x0 + 2, y0 + OUT_H + 4), f"{cid} ({kb:.1f}K)", fill=(243, 238, 255, 255))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, format="PNG")
    print(f"미리보기 시트 저장: {out_path.relative_to(ROOT)} ({len(ids)}명)")


def main() -> int:
    parser = argparse.ArgumentParser(description="캐릭터 초상화 빌드 파이프라인 (original_images -> portraits)")
    parser.add_argument("ids", nargs="*", help="변환할 캐릭터 id (생략 시 original_images 전체)")
    parser.add_argument("-q", "--quality", type=int, default=82, help="WebP 품질 1~100 (기본: 82)")
    parser.add_argument("--target-kb", type=float, help="목표 최대 용량(KB). 초과 시 품질 자동 조절")
    parser.add_argument("--min-quality", type=int, default=50, help="--target-kb 사용 시 최소 품질 (기본: 50)")
    parser.add_argument("--method", type=int, default=6, choices=range(0, 7), help="WebP 압축 레벨 0~6 (기본: 6)")
    parser.add_argument("--preview", action="store_true", help="검수용 격자 시트 생성 (temp/portraits_preview.png)")
    parser.add_argument("--preview-path", type=Path, default=DEFAULT_PREVIEW, help="미리보기 시트 저장 경로")
    args = parser.parse_args()

    originals = find_originals()
    if not originals:
        print(f"원본 이미지를 찾을 수 없습니다: {SRC_DIR}", file=sys.stderr)
        return 1

    config: dict[str, dict[str, float]] = json.loads(CONFIG_PATH.read_text(encoding="utf-8")) if CONFIG_PATH.exists() else {}
    char_ids = [c["id"] for c in json.loads(CHARS_PATH.read_text(encoding="utf-8"))] if CHARS_PATH.exists() else []

    targets = args.ids if args.ids else sorted(originals.keys())
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    total_before = 0
    total_after = 0
    missing_targets = []

    for cid in targets:
        src = originals.get(cid)
        if not src:
            missing_targets.append(cid)
            continue

        before = src.stat().st_size
        total_before += before
        with Image.open(src) as opened:
            im = opened.convert("RGBA")
            if cid in config:
                cfg = config[cid]
                x, y, w = float(cfg["x"]), float(cfg["y"]), float(cfg["w"])
                auto_tag = ""
            else:
                x, y, w = estimate_crop(im)
                auto_tag = f" [자동추정 x={x:.0f},y={y:.0f},w={w:.0f}]"

            cropped = crop_with_padding(im, x, y, w)

        if args.target_kb is not None:
            data, used_q = encode_to_target_kb(cropped, args.target_kb, args.quality, args.min_quality, args.method)
        else:
            data, used_q = encode_webp(cropped, args.quality, args.method), args.quality

        dst = OUT_DIR / f"{cid}.webp"
        dst.write_bytes(data)
        after = len(data)
        total_after += after
        print(f"{cid:12s}: {before / 1024:6.1f}KB -> {after / 1024:5.1f}KB (q={used_q}){auto_tag}")

    if missing_targets:
        print(f"[경고] 원본이 없는 id: {', '.join(missing_targets)}", file=sys.stderr)

    if total_before:
        ratio = (1 - total_after / total_before) * 100
        print(f"합계: {total_before / 1024:.1f}KB -> {total_after / 1024:.1f}KB ({ratio:.1f}% 절감)")

    # characters.json 대비 누락/미사용 체크
    if char_ids and not args.ids:
        missing_orig = [cid for cid in char_ids if cid not in originals]
        unused_orig = [cid for cid in originals if cid not in char_ids]
        if missing_orig:
            print(f"[경고] characters.json에 있지만 원본 없음: {', '.join(missing_orig)}", file=sys.stderr)
        if unused_orig:
            print(f"[참고] characters.json에 없는 원본: {', '.join(unused_orig)}")

    if args.preview:
        preview_ids = [cid for cid in sorted(originals.keys()) if (OUT_DIR / f"{cid}.webp").exists()]
        build_preview(preview_ids, args.preview_path)

    return 1 if missing_targets else 0


if __name__ == "__main__":
    raise SystemExit(main())
