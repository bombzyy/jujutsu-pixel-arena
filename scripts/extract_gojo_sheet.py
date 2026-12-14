"""Extract clean, background-removed Gojo sprite frames into a packed atlas and TS manifest."""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

SRC_PATH = Path(".ohmygame/local/attachments/6c1897c5-0143-496a-88cf-c8d0a5e86877/files/Satoru_Gojo_pixel_art_sprite_ea3b276b.png")
OUT_PNG = Path("public/assets/fighters/gojo_sheet.png")
OUT_TS = Path("src/game/sprites/gojoAtlas.ts")

ROWS = [
    ("idle", 42, 188, list(range(14))),
    ("move", 233, 379, list(range(14))),
    ("jump", 424, 570, list(range(14))),
    ("melee", 615, 761, list(range(14))),
    ("blue", 806, 952, list(range(14))),
    ("red", 997, 1143, [0, 1, 2, 3, 4, 5, 6, (7, 8), 9, 10, 11, 12, 13, 14]),
    ("purple", 1188, 1334, [0, 1, 2, 3, 4, 5, 6, 7, (8, 12), 13, 14]),
    ("domain", 1379, 1525, list(range(14))),
]

GRID_COLOR = np.array([80.0, 89.0, 104.0], dtype=np.float32)


def sample_bg_color(arr: np.ndarray, y0: int, y1: int) -> np.ndarray:
    patch = arr[y0 + 6 : y0 + 24, 2560:2700, :3].astype(np.float32)
    return np.median(patch.reshape(-1, 3), axis=0)


def inpaint_vertical_seams(rgb: np.ndarray, seam_xs: list[int], bg: np.ndarray) -> np.ndarray:
    out = rgb.copy()
    _, w, _ = out.shape
    for sx in seam_xs:
        if sx - 4 < 0 or sx + 3 >= w:
            continue
        left = out[:, sx - 4, :].astype(np.float32)
        right = out[:, sx + 3, :].astype(np.float32)
        avg_lr = 0.5 * (left + right)
        avg_lum = avg_lr.mean(axis=1)
        both_bg = (np.linalg.norm(left - bg, axis=1) < 14.0) & (np.linalg.norm(right - bg, axis=1) < 14.0)
        for dx in (-3, -2, -1, 0, 1, 2):
            x = sx + dx
            col = out[:, x, :].astype(np.float32)
            dist_grid = np.linalg.norm(col - GRID_COLOR, axis=1)
            col_lum = col.mean(axis=1)
            # Replace grid-grey seam, darkened seam pixels, or pure background seam bands
            is_seam = both_bg | (dist_grid < 55.0) | (col_lum < avg_lum - 7.0)
            t = (x - (sx - 4)) / 7.0
            blend = np.clip(left * (1.0 - t) + right * t, 0, 255).astype(np.uint8)
            out[is_seam, x, :] = blend[is_seam]
    return out


def remove_background_floodfill(rgb: np.ndarray, bg: np.ndarray) -> np.ndarray:
    """Flood-fill exterior dark slate background from cell edges so dark internal clothes stay opaque."""
    h, w, _ = rgb.shape
    f_rgb = rgb.astype(np.float32)
    dist_bg = np.linalg.norm(f_rgb - bg, axis=2)

    # Pure slate bg max distance is ~9.0, while dark ink outlines are >= 25.8.
    # Keeping threshold at 12.0 prevents leaking across dark outlines into Gojo's uniform.
    is_bg_cand = dist_bg < 12.0

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()

    for x in range(w):
        if is_bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)

    # Soft fringe cleanup ONLY on 1px outer boundary adjacent to exterior background
    # that is brighter/closer to bg than dark ink outlines.
    fg = ~visited
    lum = f_rgb.mean(axis=2)
    bg_lum = float(bg.mean())
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not fg[y, x]:
                continue
            adj_bg = visited[y - 1, x] or visited[y + 1, x] or visited[y, x - 1] or visited[y, x + 1]
            if not adj_bg:
                continue
            d = float(dist_bg[y, x])
            # Preserve dark ink outline (lum < bg_lum - 4); soften only slate fringe
            if d < 18.0 and lum[y, x] >= bg_lum - 4.0:
                t = max(0.0, min(1.0, (d - 11.0) / 7.0))
                alpha[y, x] = int(round(t * 255))

    return np.dstack([rgb, alpha])


def extract_frames() -> None:
    im = Image.open(SRC_PATH).convert("RGBA")
    arr = np.array(im)

    frames: list[dict] = []
    extracted_imgs: list[Image.Image] = []

    for row_name, y0, y1, spec_list in ROWS:
        bg = sample_bg_color(arr, y0, y1)
        for idx, item in enumerate(spec_list):
            if isinstance(item, tuple):
                c0, c1 = item
                x0 = c0 * 170 + 3
                x1 = (c1 + 1) * 170 - 3
                raw = arr[y0:y1, x0:x1, :3]
                seam_xs = [(c * 170) - x0 for c in range(c0 + 1, c1 + 1)]
                raw = inpaint_vertical_seams(raw, seam_xs, bg)
                frame_id = f"{row_name}_{c0}_{c1}"
                col_span = (c0, c1)
            else:
                c0 = item
                x0 = c0 * 170 + 3
                x1 = (c0 + 1) * 170 - 3
                raw = arr[y0:y1, x0:x1, :3]
                frame_id = f"{row_name}_{c0}"
                col_span = (c0, c0)

            rgba = remove_background_floodfill(raw, bg)
            # Soft radial circular feather on cosmic void sphere cells (domain 8, 9) so rotation never shows box edges
            if row_name == "domain" and c0 in (8, 9):
                rh, rw, _ = rgba.shape
                yy, xx = np.mgrid[0:rh, 0:rw]
                dist_r = np.hypot((xx - rw * 0.5) / (rw * 0.48), (yy - rh * 0.5) / (rh * 0.48))
                rad_alpha = np.clip((1.0 - dist_r) / 0.25, 0.0, 1.0)
                rgba[:, :, 3] = (rgba[:, :, 3].astype(np.float32) * rad_alpha).astype(np.uint8)
            alpha = rgba[:, :, 3]
            ys, xs = np.where(alpha > 16)
            if len(xs) == 0:
                continue

            bx0, bx1 = int(xs.min()), int(xs.max()) + 1
            by0, by1 = int(ys.min()), int(ys.max()) + 1
            cropped = rgba[by0:by1, bx0:bx1]

            # Anchor calculation relative to cropped frame:
            # Ground baseline inside cell is row-relative y = 143
            # Horizontal anchor: for single-cell frames, Gojo's standing center is ~82 inside the 164px cell;
            # for multi-cell beams (red 7_8, purple 8_12), Gojo stands inside the leftmost cell (~52..72).
            if col_span[1] > col_span[0]:
                # Multi-cell beam: anchor horizontally on Gojo's body inside the first cell
                if row_name == "red":
                    anchor_in_cell_x = 48.0
                else:
                    # purple cols 8..12: Gojo is in col 8 around x_rel ~ 52
                    anchor_in_cell_x = 52.0
            else:
                # Single-cell frame: use cell center (82) unless it's a forward-lunging beam/blast
                if row_name == "blue" and c0 in (9, 10, 11):
                    anchor_in_cell_x = 54.0
                elif row_name == "blue" and c0 in (6, 7, 8, 12):
                    # Standalone orb/vortex/explosion: center on bounding box
                    anchor_in_cell_x = 0.5 * (bx0 + bx1)
                elif row_name == "red" and c0 in (9, 10, 11, 12, 13):
                    # Standalone red rings/explosion: center on bounding box
                    anchor_in_cell_x = 0.5 * (bx0 + bx1)
                elif row_name == "purple" and c0 in (13, 14):
                    anchor_in_cell_x = 0.5 * (bx0 + bx1)
                elif row_name == "domain" and c0 in (7, 8, 9):
                    anchor_in_cell_x = 0.5 * (bx0 + bx1)
                else:
                    anchor_in_cell_x = 81.0

            # Ground baseline: for grounded poses use cell_y = 143; for centered VFX/air orbs use box center/bottom
            if (row_name == "blue" and c0 in (6, 7, 8, 12)) or \
               (row_name == "red" and c0 in (9, 10, 11, 12, 13)) or \
               (row_name == "purple" and c0 in (13, 14)) or \
               (row_name == "domain" and c0 in (7, 8, 9)):
                anchor_in_cell_y = 0.5 * (by0 + by1)
            else:
                anchor_in_cell_y = 143.0

            anchor_x = round(anchor_in_cell_x - bx0, 1)
            anchor_y = round(anchor_in_cell_y - by0, 1)

            frames.append({
                "id": frame_id,
                "row": row_name,
                "w": bx1 - bx0,
                "h": by1 - by0,
                "ax": anchor_x,
                "ay": anchor_y,
            })
            extracted_imgs.append(Image.fromarray(cropped, "RGBA"))

    # Shelf-pack into atlas with 2px padding
    pad = 2
    atlas_w = 2048
    cur_x = pad
    cur_y = pad
    shelf_h = 0

    for f, img in zip(frames, extracted_imgs):
        if cur_x + f["w"] + pad > atlas_w:
            cur_x = pad
            cur_y += shelf_h + pad
            shelf_h = 0
        f["x"] = cur_x
        f["y"] = cur_y
        cur_x += f["w"] + pad
        shelf_h = max(shelf_h, f["h"])

    atlas_h = cur_y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for f, img in zip(frames, extracted_imgs):
        atlas.paste(img, (f["x"], f["y"]))

    OUT_PNG.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT_PNG, optimize=True)

    OUT_TS.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "// Auto-generated from Satoru Gojo sprite sheet by scripts/extract_gojo_sheet.py",
        "export interface SpriteFrame {",
        "  x: number;",
        "  y: number;",
        "  w: number;",
        "  h: number;",
        "  ax: number;",
        "  ay: number;",
        "}",
        "",
        "export const GOJO_ATLAS_URL = './assets/fighters/gojo_sheet.png';",
        "",
        "export const GOJO_FRAMES = {",
    ]
    for f in frames:
        lines.append(
            f"  {f['id']}: {{ x: {f['x']}, y: {f['y']}, w: {f['w']}, h: {f['h']}, ax: {f['ax']}, ay: {f['ay']} }},"
        )
    lines.extend([
        "} as const satisfies Record<string, SpriteFrame>;",
        "",
        "export type GojoFrameId = keyof typeof GOJO_FRAMES;",
        "",
    ])
    OUT_TS.write_text("\n".join(lines), encoding="utf-8")
    print(f"Packed {len(frames)} frames into {OUT_PNG} ({atlas_w}x{atlas_h}) and {OUT_TS}")


if __name__ == "__main__":
    extract_frames()
