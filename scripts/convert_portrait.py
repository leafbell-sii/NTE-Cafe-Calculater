# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10.0.0"]
# ///
"""소형 캐릭터 초상화(기본 160x192, 5:6, WebP) 변환 스크립트.

원본 이미지(PNG/JPG/WebP 등)에서 포커스(얼굴 중심)와 확대 배율을 기준으로
5:6 초상화 비율로 크롭·리사이즈하고 WebP로 압축한다.

사용 예시:
  # 기본 변환 (알파 영역 기준 자동 포커스, 160x192, q=82)
  uv run scripts/convert_portrait.py raw_nitsa.png -o src/assets/portraits/nitsa.webp

  # 캐릭터 id로 저장 경로 자동 지정 (src/assets/portraits/{id}.webp)
  uv run scripts/convert_portrait.py raw_nitsa.png --id nitsa

  # 얼굴 중심 좌표(비율 0~1)와 확대 배율 미세 조정
  uv run scripts/convert_portrait.py src/assets/portraits/nitsa.webp --in-place --focus 0.50,0.48 --zoom 1.05
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT_DIR = ROOT / "src/assets/portraits"


def parse_size(spec: str) -> tuple[int, int]:
    try:
        w_str, h_str = spec.lower().split("x", 1)
        w, h = int(w_str), int(h_str)
        if w <= 0 or h <= 0:
            raise ValueError
        return w, h
    except ValueError:
        raise argparse.ArgumentTypeError(f"크기는 WxH 형식의 양의 정수여야 합니다: {spec}")


def parse_focus(spec: str) -> tuple[float, float]:
    try:
        x_str, y_str = spec.split(",", 1)
        x, y = float(x_str), float(y_str)
        if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
            raise ValueError
        return x, y
    except ValueError:
        raise argparse.ArgumentTypeError(f"포커스는 0~1 사이의 X,Y 형식이어야 합니다 (예: 0.5,0.45): {spec}")


def estimate_focus(im: Image.Image) -> tuple[float, float]:
    """투명 배경이 있으면 불투명 영역의 상반신 중심을, 없으면 중앙 상단을 포커스로 추정한다."""
    w, h = im.size
    alpha = im.getchannel("A")
    bbox = alpha.getbbox()
    if not bbox:
        return 0.5, 0.45

    left, top, right, bottom = bbox
    cx = (left + right) / 2 / w
    # 세로로 긴 전신/반신 이미지는 상단 쪽(얼굴)에 포커스를 두고, 정사각형 크롭은 중앙 부근 유지
    bbox_h = bottom - top
    bbox_w = right - left
    aspect = bbox_h / max(bbox_w, 1)
    y_ratio = 0.25 if aspect > 1.4 else 0.45
    cy = (top + bbox_h * y_ratio) / h
    return cx, cy


def crop_portrait(
    im: Image.Image,
    out_size: tuple[int, int],
    focus: tuple[float, float],
    zoom: float,
    target_y: float,
    pad_transparent: bool,
) -> Image.Image:
    src_w, src_h = im.size
    out_w, out_h = out_size
    out_aspect = out_w / out_h

    # zoom=1.0일 때 원본 안에 들어가는 최대 5:6 크롭 영역
    if src_w / src_h >= out_aspect:
        base_h = float(src_h)
        base_w = base_h * out_aspect
    else:
        base_w = float(src_w)
        base_h = base_w / out_aspect

    crop_w = base_w / zoom
    crop_h = base_h / zoom

    fx = focus[0] * src_w
    fy = focus[1] * src_h
    left = fx - crop_w / 2
    top = fy - crop_h * target_y

    if not pad_transparent:
        # 크롭 영역이 원본 밖으로 나가지 않도록 클램프
        left = max(0.0, min(left, src_w - crop_w))
        top = max(0.0, min(top, src_h - crop_h))
        box = (round(left), round(top), round(left + crop_w), round(top + crop_h))
        cropped = im.crop(box)
    else:
        # 투명 패딩을 허용하면 머리 위 여백이 부족한 이미지도 안전하게 5:6 비율 유지
        l_i, t_i = round(left), round(top)
        r_i, b_i = round(left + crop_w), round(top + crop_h)
        cw, ch = max(1, r_i - l_i), max(1, b_i - t_i)
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        src_l, src_t = max(0, l_i), max(0, t_i)
        src_r, src_b = min(src_w, r_i), min(src_h, b_i)
        if src_r > src_l and src_b > src_t:
            region = im.crop((src_l, src_t, src_r, src_b))
            canvas.paste(region, (src_l - l_i, src_t - t_i))
        cropped = canvas

    return cropped.resize((out_w, out_h), Image.LANCZOS)


def main() -> int:
    parser = argparse.ArgumentParser(description="소형 캐릭터 초상화 WebP 변환기 (포커스·비율 조정)")
    parser.add_argument("input", type=Path, help="원본 이미지 경로 (PNG, JPG, WebP 등)")
    out_group = parser.add_mutually_exclusive_group()
    out_group.add_argument("-o", "--output", type=Path, help="출력 WebP 경로")
    out_group.add_argument("--id", dest="char_id", help="캐릭터 id (src/assets/portraits/{id}.webp 로 저장)")
    out_group.add_argument("--in-place", action="store_true", help="입력 파일을 덮어씀")
    parser.add_argument("--size", type=parse_size, default=(160, 192), help="출력 해상도 WxH (기본: 160x192)")
    parser.add_argument("--focus", type=parse_focus, help="포커스 중심 비율 X,Y (0~1, 생략 시 자동 추정)")
    parser.add_argument("--zoom", type=float, default=1.0, help="확대 배율 (>1 확대, <1 여백 확보, 기본: 1.0)")
    parser.add_argument("--target-y", type=float, default=0.45, help="출력 이미지 내 포커스 세로 위치 비율 (기본: 0.45)")
    parser.add_argument("--pad-transparent", action="store_true", help="크롭 범위가 원본을 벗어나면 투명 여백으로 채움")
    parser.add_argument("-q", "--quality", type=int, default=82, help="WebP 품질 1~100 (기본: 82)")
    parser.add_argument("--method", type=int, default=6, choices=range(0, 7), help="WebP 압축 레벨 0~6 (기본: 6)")
    args = parser.parse_args()

    if not args.input.is_file():
        print(f"입력 파일을 찾을 수 없습니다: {args.input}", file=sys.stderr)
        return 1
    if args.zoom <= 0:
        print("--zoom은 0보다 커야 합니다.", file=sys.stderr)
        return 1

    if args.in_place:
        dst = args.input
    elif args.output:
        dst = args.output
    elif args.char_id:
        dst = DEFAULT_OUT_DIR / f"{args.char_id}.webp"
    else:
        dst = args.input.with_suffix(".webp")

    before_bytes = args.input.stat().st_size
    with Image.open(args.input) as opened:
        im = opened.convert("RGBA")
        orig_size = im.size
        focus = args.focus if args.focus is not None else estimate_focus(im)
        result = crop_portrait(
            im,
            out_size=args.size,
            focus=focus,
            zoom=args.zoom,
            target_y=args.target_y,
            pad_transparent=args.pad_transparent,
        )

    dst.parent.mkdir(parents=True, exist_ok=True)
    result.save(dst, format="WEBP", quality=args.quality, method=args.method)
    after_bytes = dst.stat().st_size
    ratio = (1 - after_bytes / before_bytes) * 100 if before_bytes else 0.0

    print(
        f"{args.input.name} -> {dst} | "
        f"{orig_size[0]}x{orig_size[1]} -> {args.size[0]}x{args.size[1]} | "
        f"focus=({focus[0]:.2f},{focus[1]:.2f}), zoom={args.zoom} | "
        f"{before_bytes / 1024:.1f}KB -> {after_bytes / 1024:.1f}KB ({ratio:+.1f}%, q={args.quality})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
