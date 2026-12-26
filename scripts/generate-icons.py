#!/usr/bin/env python3
"""Generate DayCue icon assets from vector-like drawing primitives.

Outputs:
  resources/icon.png            1024x1024 app icon
  resources/icon.ico            multi-size Windows icon
  resources/tray.png            32x32 colored tray icon (Windows)
  resources/trayTemplate.png    16x16 black-alpha template (macOS menu bar)
  resources/trayTemplate@2x.png 32x32 black-alpha template (macOS menu bar)
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RESOURCES = ROOT / "resources"

ACCENT = (235, 87, 55, 255)
ACCENT_DEEP = (200, 65, 34, 255)
PAPER = (251, 248, 241, 255)
PAPER_SOFT = (243, 238, 227, 255)


def draw_icon(size: int, *, template: bool = False, transparent: bool = False) -> Image.Image:
    scale = 4
    s = size * scale
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx = cy = s / 2

    def p(radius_frac: float) -> int:
        return int(round(radius_frac * s))

    if not template and not transparent:
        # Soft rounded-square orange tile with deeper orange lower edge.
        m = p(0.035)
        d.rounded_rectangle([m, m, s - m, s - m], radius=p(0.22), fill=ACCENT_DEEP)
        d.rounded_rectangle([m, m, s - m, s - p(0.055)], radius=p(0.22), fill=ACCENT)
        # Subtle warm highlight at the top.
        d.ellipse([p(0.12), p(0.08), p(0.88), p(0.62)], fill=(241, 102, 68, 255))
        d.rounded_rectangle([m, m, s - m, s - p(0.22)], radius=p(0.22), fill=ACCENT)
        d.rounded_rectangle([p(0.16), p(0.10), p(0.84), p(0.40)], radius=p(0.15), fill=(240, 98, 64, 255))

    ring_r = p(0.285)
    ring_w = p(0.075)
    bbox = [cx - ring_r, cy - ring_r, cx + ring_r, cy + ring_r]

    if template:
        color = (0, 0, 0, 255)
        # 300 degree timer arc (empty gap at upper right).
        d.arc(bbox, start=-48, end=252, fill=color, width=ring_w)
        # Round caps.
        for ang in (-48, 252):
            x = cx + ring_r * math.cos(math.radians(ang))
            y = cy + ring_r * math.sin(math.radians(ang))
            d.ellipse([x - ring_w / 2, y - ring_w / 2, x + ring_w / 2, y + ring_w / 2], fill=color)
        # Knob at arc end + center tick.
        kx = cx + ring_r * math.cos(math.radians(252))
        ky = cy + ring_r * math.sin(math.radians(252))
        kr = p(0.085)
        d.ellipse([kx - kr, ky - kr, kx + kr, ky + kr], fill=color)
        d.ellipse([cx - p(0.055), cy - p(0.055), cx + p(0.055), cy + p(0.055)], fill=color)
    else:
        # Paper-colored ring track (subtle full circle).
        track_col = (255, 247, 234, 70) if not transparent else (255, 247, 234, 255)
        d.ellipse(bbox, outline=track_col, width=ring_w)
        # 60 tick marks around the timer.
        tick_r1 = p(0.395)
        tick_r2 = p(0.430)
        tick_w = max(scale, int(p(0.010)))
        for i in range(60):
            ang = math.radians(-90 + i * 6)
            major = i % 5 == 0
            r1 = tick_r1 - (p(0.018) if major else 0)
            col = (255, 247, 236, 235 if major else 140) if not transparent else (255, 247, 236, 255)
            x1, y1 = cx + r1 * math.cos(ang), cy + r1 * math.sin(ang)
            x2, y2 = cx + tick_r2 * math.cos(ang), cy + tick_r2 * math.sin(ang)
            d.line([x1, y1, x2, y2], fill=col, width=tick_w + (scale if major else 0))
        # Main progress arc (300 degrees of paper) on accent tile.
        arc_col = PAPER
        d.arc(bbox, start=-90, end=210, fill=arc_col, width=ring_w)
        for ang in (-90, 210):
            x = cx + ring_r * math.cos(math.radians(ang))
            y = cy + ring_r * math.sin(math.radians(ang))
            d.ellipse([x - ring_w / 2, y - ring_w / 2, x + ring_w / 2, y + ring_w / 2], fill=arc_col)
        # Knob at the moving tip.
        kx = cx + ring_r * math.cos(math.radians(210))
        ky = cy + ring_r * math.sin(math.radians(210))
        kr = p(0.085)
        d.ellipse([kx - kr - scale * 2, ky - kr - scale * 2, kx + kr + scale * 2, ky + kr + scale * 2], fill=ACCENT_DEEP)
        d.ellipse([kx - kr, ky - kr, kx + kr, ky + kr], fill=PAPER)
        # Center dot.
        d.ellipse([cx - p(0.05), cy - p(0.05), cx + p(0.05), cy + p(0.05)], fill=PAPER_SOFT)

    return img.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    RESOURCES.mkdir(parents=True, exist_ok=True)
    icon = draw_icon(1024)
    icon.save(RESOURCES / "icon.png")

    ico_sizes = [16, 24, 32, 48, 64, 128, 256]
    frames = [draw_icon(sz).resize((sz, sz), Image.Resampling.LANCZOS) for sz in ico_sizes]
    frames[-1].save(RESOURCES / "icon.ico", format="ICO", sizes=[(sz, sz) for sz in ico_sizes], append_images=frames[:-1])

    draw_icon(32).save(RESOURCES / "tray.png")
    draw_icon(16, template=True).save(RESOURCES / "trayTemplate.png")
    draw_icon(32, template=True).save(RESOURCES / "trayTemplate@2x.png")


if __name__ == "__main__":
    main()
