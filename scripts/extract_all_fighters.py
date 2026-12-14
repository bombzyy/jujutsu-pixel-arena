"""Extract clean transparent sprite atlases and TypeScript manifests for the 7 new fighters."""
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ATT_DIR = Path(".ohmygame/local/attachments/d34738a5-0e6f-4bbb-a4d4-a8d07794eff9/files")
OUT_PNG_DIR = Path("public/assets/fighters")
OUT_TS_DIR = Path("src/game/sprites/atlases")

# Style A row Y intervals (x starts at 544, 136px col width) - trimmed 2px inside dividers
STYLE_A_ROWS = [
    ("idle", 139, 247),
    ("move", 253, 362),
    ("dash", 367, 476),
    ("jump", 481, 590),
    ("light", 596, 705),
    ("heavy", 710, 819),
    ("air", 824, 933),
    ("special", 939, 1048),
    ("awaken", 1053, 1162),
    ("block", 1168, 1276),
    ("hurt", 1282, 1391),
    ("victory", 1396, 1500),
]

# Toge Inumaki has 11 rows where 'megaphone' spans double height (823..1048)
TOGE_ROWS = [
    ("idle", 139, 247),
    ("move", 253, 362),
    ("dash", 367, 476),
    ("jump", 481, 590),
    ("light", 596, 705),
    ("command", 710, 819),
    ("megaphone", 826, 1048),
    ("air", 1052, 1162),
    ("block", 1168, 1276),
    ("hurt", 1282, 1391),
    ("victory", 1396, 1500),
]

MAKI_ROWS = [
    ("idle", 174, 295),
    ("move", 306, 427),
    ("run", 438, 559),
    ("jump", 571, 692),
    ("light", 703, 824),
    ("heavy", 835, 956),
    ("special", 968, 1089),
    ("block", 1100, 1221),
    ("hurt", 1233, 1354),
    ("victory", 1365, 1487),
]

MEGUMI_ROWS = [
    ("idle", 40, 142),
    ("move", 160, 262),
    ("melee", 282, 385),
    ("jump", 400, 505),
    ("hurt", 525, 624),
    ("shadow_step", 644, 747),
    ("dog", 763, 867),
    ("nue", 880, 988),
    ("toad_elephant", 1004, 1113),
    ("rabbits", 1123, 1234),
    ("domain", 1236, 1350),
    ("mahoraga", 1358, 1505),
]

NOBARA_ROWS = [
    ("idle", 40, 137),
    ("move", 161, 258),
    ("jump", 284, 381),
    ("dash", 401, 506),
    ("block", 533, 619),
    ("crouch", 635, 716),
    ("hammer", 728, 815),
    ("nails", 830, 913),
    ("doll", 927, 1011),
    ("hairpin", 1026, 1109),
    ("resonance", 1111, 1208),
    ("black_flash", 1219, 1313),
    ("hurt", 1324, 1406),
    ("victory", 1419, 1503),
]


def flood_bg_ref2d(rgb: np.ndarray, ref_bg: np.ndarray, thresh: float, feather: float) -> np.ndarray:
    """Flood-fill exterior background from cell edges against a 2D per-pixel background reference (handles grid/gradient bg)."""
    h, w, _ = rgb.shape
    f_rgb = rgb.astype(np.float32)
    dist_bg = np.linalg.norm(f_rgb - ref_bg, axis=2)
    is_bg = dist_bg < thresh

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_bg[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)
    fg = ~visited
    lum = f_rgb.mean(axis=2)
    bg_lum = ref_bg.mean(axis=2)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not fg[y, x]:
                continue
            if visited[y - 1, x] or visited[y + 1, x] or visited[y, x - 1] or visited[y, x + 1]:
                d = float(dist_bg[y, x])
                if d < thresh + feather and lum[y, x] >= bg_lum[y, x] - 6.0:
                    t = max(0.0, min(1.0, (d - (thresh - 1.0)) / (feather + 1.0)))
                    alpha[y, x] = int(round(t * 255))
    return np.dstack([rgb, alpha])


def flood_bg_per_row(rgb: np.ndarray, row_bg: np.ndarray, thresh: float, feather: float) -> np.ndarray:
    """Flood-fill exterior background from cell edges against per-row background reference."""
    h, w, _ = rgb.shape
    f_rgb = rgb.astype(np.float32)
    dist_bg = np.linalg.norm(f_rgb - row_bg[:, None, :], axis=2)
    is_bg = dist_bg < thresh

    visited = np.zeros((h, w), dtype=bool)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if is_bg[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    alpha = np.where(visited, 0, 255).astype(np.uint8)
    fg = ~visited
    lum = f_rgb.mean(axis=2)
    bg_lum = row_bg.mean(axis=1)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if not fg[y, x]:
                continue
            if visited[y - 1, x] or visited[y + 1, x] or visited[y, x - 1] or visited[y, x + 1]:
                d = float(dist_bg[y, x])
                if d < thresh + feather and lum[y, x] >= bg_lum[y] - 6.0:
                    t = max(0.0, min(1.0, (d - (thresh - 1.0)) / (feather + 1.0)))
                    alpha[y, x] = int(round(t * 255))
    return np.dstack([rgb, alpha])


def strip_corner_label(rgba: np.ndarray, corner_w: int = 36, corner_h: int = 24) -> np.ndarray:
    """Remove disconnected small digit labels ('01', 'F01', etc.) in the bottom-right corner of grid cells."""
    out = rgba.copy()
    h, w, _ = out.shape
    fg = out[:, :, 3] > 20
    visited = np.zeros((h, w), dtype=bool)
    min_x = max(0, w - corner_w)
    min_y = max(0, h - corner_h)

    for y in range(min_y, h):
        for x in range(min_x, w):
            if not fg[y, x] or visited[y, x]:
                continue
            # BFS component (8-connected so multi-pixel strokes group together)
            comp: list[tuple[int, int]] = []
            q: deque[tuple[int, int]] = deque([(y, x)])
            visited[y, x] = True
            bx0, bx1, by0, by1 = x, x, y, y
            while q:
                cy, cx = q.popleft()
                comp.append((cy, cx))
                bx0 = min(bx0, cx)
                bx1 = max(bx1, cx)
                by0 = min(by0, cy)
                by1 = max(by1, cy)
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if dy == 0 and dx == 0:
                            continue
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and fg[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
            # If the entire connected component sits inside the bottom-right corner and is small, erase it
            if bx0 >= min_x - 6 and by0 >= min_y - 6 and len(comp) < 420:
                for cy, cx in comp:
                    out[cy, cx, 3] = 0
    return out


def extract_grid_sheet(
    fighter_id: str,
    fname: str,
    rows: list[tuple[str, int, int]],
    start_x: int,
    col_w: int,
    max_cols: int,
    thresh: float,
    dark_outer_bg: np.ndarray,
    is_maki: bool = False,
) -> list[tuple[str, Image.Image, float, float]]:
    arr = np.array(Image.open(ATT_DIR / fname).convert("RGBA"))
    results: list[tuple[str, Image.Image, float, float]] = []

    for row_name, y0, y1 in rows:
        rh = y1 - y0
        pad_x = 6 if is_maki else 4
        # Estimate per-row or 2D cell background
        if is_maki:
            # Maki empty cell at x=2040..2176 shares exact 136px sub-grid phase with x=952 + c*136
            ref_bg = arr[y0:y1, 2040 + pad_x : 2176 - pad_x, :3].astype(np.float32)
            row_bg = None
        else:
            # Style A: cell interior bg is ~[54, 71, 87] uniformly inside each active cell
            ref_bg = None
            left_m = arr[y0:y1, start_x + 5 : start_x + 19, :3].astype(np.float32)
            row_bg = np.median(left_m, axis=1)
            cell_bg_med = np.median(arr[y0 + 8 : y0 + 28, start_x + 5 : start_x + 19, :3].astype(np.float32), axis=(0, 1))
            for ry in range(rh):
                if np.linalg.norm(row_bg[ry] - cell_bg_med) > 12:
                    row_bg[ry] = cell_bg_med

        for c in range(max_cols):
            x0 = start_x + c * col_w + pad_x
            x1 = start_x + (c + 1) * col_w - pad_x
            if x1 > 2716:
                break
            raw = arr[y0:y1, x0:x1, :3]
            # Check if this cell is an active cell (must match cell bg rather than outer dark grid/star)
            if not is_maki:
                if row_name == "hurt" and c >= 14:
                    continue
                top_strip = raw[4:18, 4:24, :3].astype(np.float32)
                if np.linalg.norm(np.median(top_strip, axis=(0, 1)) - dark_outer_bg) < 22.0:
                    continue

            rgba = (
                flood_bg_ref2d(raw, ref_bg, thresh=thresh, feather=5.0)
                if is_maki
                else flood_bg_per_row(raw, row_bg, thresh=thresh, feather=6.0)
            )
            rgba = strip_corner_label(rgba, corner_w=46 if is_maki else 42, corner_h=30 if is_maki else 24)

            alpha = rgba[:, :, 3]
            ys, xs = np.where(alpha > 20)
            if len(xs) < 25:
                continue

            bx0, bx1 = int(xs.min()), int(xs.max()) + 1
            by0, by1 = int(ys.min()), int(ys.max()) + 1
            cropped = rgba[by0:by1, bx0:bx1]

            # Foot baseline & horizontal anchor
            # Close-ups / kanji callouts center on box; normal poses anchor at foot baseline
            is_closeup = (
                (not is_maki and row_name in ("awaken", "special", "command") and c in (2, 3, 4, 5, 10) and (by1 - by0) > 95)
            )
            if is_closeup:
                ax = 0.5 * (bx1 - bx0)
                ay = 0.5 * (by1 - by0)
            else:
                cell_w = x1 - x0
                anchor_cell_x = 0.5 * cell_w
                # In Toge's double-height megaphone row, Toge's feet still sit near bottom of cell
                anchor_cell_y = float(by1 - 2) if row_name in ("jump", "air") else float(rh - (6 if not is_maki else 4))
                if by1 > anchor_cell_y + 4 or (fighter_id == "toge" and row_name == "megaphone"):
                    anchor_cell_y = float(by1 - 2)
                ax = round(anchor_cell_x - bx0, 1)
                ay = round(anchor_cell_y - by0, 1)

            results.append((f"{row_name}_{c}", Image.fromarray(cropped, "RGBA"), ax, ay))
    return results


def split_wide_run(fg_band: np.ndarray, a: int, b: int, pitch: int = 110) -> list[tuple[int, int]]:
    """Split merged adjacent frames (e.g. Nobara Black Flash swirls) at density valleys near ~110px pitch."""
    w = b - a + 1
    if w <= 175:
        return [(a, b)]
    n_slots = max(2, round(w / pitch))
    cuts = [a]
    col_sum = fg_band.sum(axis=0)
    for i in range(1, n_slots):
        guess = a + round((w * i) / n_slots)
        lo = max(cuts[-1] + 45, guess - 26)
        hi = min(b - 45, guess + 26)
        if lo >= hi:
            continue
        best_x = int(lo + np.argmin(col_sum[lo : hi + 1]))
        cuts.append(best_x)
    cuts.append(b)
    return [(cuts[i], cuts[i + 1]) for i in range(len(cuts) - 1)]


def extract_free_sheet(
    fighter_id: str,
    fname: str,
    rows: list[tuple[str, int, int]],
    force_split_rows: set[str],
    wide_rows: set[str],
) -> list[tuple[str, Image.Image, float, float]]:
    """Extract Megumi & Nobara light-background free-spaced rows."""
    arr = np.array(Image.open(ATT_DIR / fname).convert("RGBA"))
    bg = np.median(arr[20:40, 2000:2600, :3], axis=(0, 1))
    results: list[tuple[str, Image.Image, float, float]] = []

    for row_name, y0, y1 in rows:
        rh = y1 - y0 + 1
        row_bg = np.repeat(bg[None, :], rh, axis=0)
        # Scan x=465..2520 (exclude left text labels and bottom-right sparkle logo)
        if fighter_id == "nobara" and row_name in ("resonance", "black_flash", "hurt"):
            max_x = 2350
        elif fighter_id == "megumi" and row_name == "domain":
            max_x = 2380
        else:
            max_x = 2520
        band = arr[y0 : y1 + 1, :max_x, :3].astype(np.float32)
        fg = np.linalg.norm(band - bg, axis=2) > 22.0
        col_cnt = fg[:, 465:].sum(axis=0)
        xs_active = np.where(col_cnt >= 2)[0] + 465

        runs: list[tuple[int, int]] = []
        for x in xs_active:
            if not runs or x > runs[-1][1] + 5:
                runs.append((int(x), int(x)))
            else:
                runs[-1] = (runs[-1][0], int(x))
        runs = [(a, b) for a, b in runs if (b - a) >= 12]

        final_runs: list[tuple[int, int]] = []
        for a, b in runs:
            if row_name in force_split_rows and (b - a) > 175:
                final_runs.extend(split_wide_run(fg, a, b, pitch=110))
            elif row_name not in wide_rows and (b - a) > 210:
                final_runs.extend(split_wide_run(fg, a, b, pitch=110))
            else:
                final_runs.append((a, b))

        for idx, (a, b) in enumerate(final_runs):
            pad_x = 3
            cx0 = max(460, a - pad_x)
            cx1 = min(max_x, b + pad_x + 1)
            raw = arr[y0 : y1 + 1, cx0:cx1, :3]
            rgba = flood_bg_per_row(raw, row_bg, thresh=17.0, feather=7.0)
            # Clear enclosed interior light-grey background pockets (e.g. triangles between legs/weapons)
            h_c, w_c, _ = rgba.shape
            f_raw = raw.astype(np.float32)
            bg_dist = np.linalg.norm(f_raw - bg[None, None, :], axis=2)
            cand = (rgba[:, :, 3] > 20) & (bg_dist < 24.0)
            seen = np.zeros((h_c, w_c), dtype=bool)
            for sy in range(h_c):
                for sx in range(w_c):
                    if not cand[sy, sx] or seen[sy, sx]:
                        continue
                    comp: list[tuple[int, int]] = []
                    stack = [(sy, sx)]
                    seen[sy, sx] = True
                    while stack:
                        cy, cx = stack.pop()
                        comp.append((cy, cx))
                        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                            if 0 <= ny < h_c and 0 <= nx < w_c and not seen[ny, nx] and cand[ny, nx]:
                                seen[ny, nx] = True
                                stack.append((ny, nx))
                    if len(comp) >= 24:
                        for cy, cx in comp:
                            rgba[cy, cx, 3] = 0
            alpha = rgba[:, :, 3]
            ys, xs = np.where(alpha > 20)
            if len(xs) < 25:
                continue
            bx0, bx1 = int(xs.min()), int(xs.max()) + 1
            by0, by1 = int(ys.min()), int(ys.max()) + 1
            cropped = rgba[by0:by1, bx0:bx1]

            # Anchor centered horizontally on sprite box, and vertically on foot line (near bottom of sprite)
            ax = round(0.5 * (bx1 - bx0), 1)
            ay = round(float(by1 - by0 - 3), 1)
            if row_name in ("nue", "rabbits", "dog") and idx >= 4:
                ay = round(0.5 * (by1 - by0), 1)
            results.append((f"{row_name}_{idx}", Image.fromarray(cropped, "RGBA"), ax, ay))

    return results


def pack_and_save(
    fighter_id: str,
    const_prefix: str,
    frames: list[tuple[str, Image.Image, float, float]],
) -> None:
    pad = 2
    atlas_w = 2048
    cur_x = pad
    cur_y = pad
    shelf_h = 0
    placed: list[dict] = []

    for fid, img, ax, ay in frames:
        w, h = img.size
        if cur_x + w + pad > atlas_w:
            cur_x = pad
            cur_y += shelf_h + pad
            shelf_h = 0
        placed.append({"id": fid, "x": cur_x, "y": cur_y, "w": w, "h": h, "ax": ax, "ay": ay, "img": img})
        cur_x += w + pad
        shelf_h = max(shelf_h, h)

    atlas_h = cur_y + shelf_h + pad
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    for p in placed:
        atlas.paste(p["img"], (p["x"], p["y"]))

    OUT_PNG_DIR.mkdir(parents=True, exist_ok=True)
    out_png = OUT_PNG_DIR / f"{fighter_id}_sheet.png"
    atlas.save(out_png, optimize=True)

    OUT_TS_DIR.mkdir(parents=True, exist_ok=True)
    out_ts = OUT_TS_DIR / f"{fighter_id}Atlas.ts"
    lines = [
        f"// Auto-generated sprite atlas manifest for {fighter_id}",
        "import type { SpriteFrame } from '../gojoAtlas';",
        "",
        f"export const {const_prefix}_ATLAS_URL = './assets/fighters/{fighter_id}_sheet.png';",
        "",
        f"export const {const_prefix}_FRAMES = {{",
    ]
    for p in placed:
        lines.append(
            f"  {p['id']}: {{ x: {p['x']}, y: {p['y']}, w: {p['w']}, h: {p['h']}, ax: {p['ax']}, ay: {p['ay']} }},"
        )
    lines.extend([
        "} as const satisfies Record<string, SpriteFrame>;",
        "",
        f"export type {const_prefix.title()}FrameId = keyof typeof {const_prefix}_FRAMES;",
        "",
    ])
    out_ts.write_text("\n".join(lines), encoding="utf-8")
    print(f"[{fighter_id}] packed {len(placed)} frames -> {out_png} ({atlas_w}x{atlas_h})")


def main() -> None:
    dark_outer = np.array([21.0, 24.0, 34.0], dtype=np.float32)

    for fid, fname, rows, max_cols in [
        ("yuji", "Pixel_art_sprite_sheet_78691db9.png", STYLE_A_ROWS, 15),
        ("yuta", "Pixel_art_sprite_sheet_42156b84.png", STYLE_A_ROWS, 15),
        ("toge", "Pixel_art_sprite_sheet_8609940a.png", TOGE_ROWS, 15),
        ("nanami", "Nanami_pixel_art_sprite_sheet_bfe0c065.png", STYLE_A_ROWS, 15),
    ]:
        frames = extract_grid_sheet(fid, fname, rows, start_x=544, col_w=136, max_cols=max_cols, thresh=16.0, dark_outer_bg=dark_outer, is_maki=False)
        pack_and_save(fid, fid.upper(), frames)

    maki_frames = extract_grid_sheet("maki", "Maki_Zenin_pixel_art_sprite_a9ad5364.png", MAKI_ROWS, start_x=952, col_w=136, max_cols=8, thresh=14.5, dark_outer_bg=dark_outer, is_maki=True)
    pack_and_save("maki", "MAKI", maki_frames)

    megumi_frames = extract_free_sheet("megumi", "Pixel_art_sprite_sheet_d002cef3.png", MEGUMI_ROWS, force_split_rows={"rabbits"}, wide_rows={"toad_elephant", "nue", "domain"})
    pack_and_save("megumi", "MEGUMI", megumi_frames)

    nobara_frames = extract_free_sheet("nobara", "Pixel_art_sprite_sheet_bf521932.png", NOBARA_ROWS, force_split_rows={"black_flash"}, wide_rows=set())
    pack_and_save("nobara", "NOBARA", nobara_frames)


if __name__ == "__main__":
    main()
