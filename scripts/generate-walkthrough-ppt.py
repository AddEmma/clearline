"""
Generate the refined 6-slide executive walkthrough presentation for
Vitara — Request Tracker (tailored for Team Leads + Technical Reviewers).

Usage:
    python scripts/generate-walkthrough-ppt.py --verify
    python scripts/generate-walkthrough-ppt.py --assets <dir> --out <path.pptx> --verify
"""

from __future__ import annotations

import argparse
import io
import math
import sys
from pathlib import Path

from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ASSETS_DIR = Path(
    r"C:\Users\DELL\.gemini\antigravity\brain\6a5b9b33-9030-4a1b-98de-2b1afd43f5c8\scratch\slides"
)
DEFAULT_OUT_PATH = REPO_ROOT / "docs" / "Vitara-Request-Tracker-Walkthrough-v2.pptx"

SLIDE_W = 13.333
SLIDE_H = 7.5
FONT_SANS = "Segoe UI"
FONT_MONO = "Consolas"

# Vitara / Treesyt Palette (matching src/app/globals.css)
C_DARK_BG = RGBColor(0x0B, 0x0F, 0x19)          # #0B0F19 Midnight-Slate
C_DARK_PANEL = RGBColor(0x0F, 0x16, 0x24)       # #0F1624
C_DARK_CARD = RGBColor(0x13, 0x1B, 0x2E)        # #131B2E
C_DARK_BORDER = RGBColor(0x23, 0x30, 0x4A)      # #23304A
C_DARK_SUB = RGBColor(0xCB, 0xD5, 0xE1)         # #CBD5E1
C_DARK_MUTED = RGBColor(0x94, 0xA3, 0xB8)       # #94A3B8
C_EMERALD_DARK = RGBColor(0x1A, 0xB3, 0x73)     # #1AB373
C_EMERALD_LIGHT_TXT = RGBColor(0x6E, 0xE7, 0xB7)# #6EE7B7

C_CANVAS = RGBColor(0xF8, 0xFA, 0xFC)           # #F8FAFC
C_WHITE = RGBColor(0xFF, 0xFF, 0xFF)            # #FFFFFF
C_SUBTLE = RGBColor(0xF1, 0xF5, 0xF9)           # #F1F5F9
C_BORDER = RGBColor(0xE2, 0xE8, 0xF0)           # #E2E8F0
C_BORDER_STRONG = RGBColor(0xCB, 0xD5, 0xE1)    # #CBD5E1

C_INK = RGBColor(0x0F, 0x17, 0x2A)              # #0F172A
C_INK_SEC = RGBColor(0x47, 0x55, 0x69)          # #475569
C_INK_MUTED = RGBColor(0x64, 0x74, 0x8B)        # #64748B

C_ACCENT = RGBColor(0x15, 0x99, 0x62)           # #159962
C_ACCENT_SOFT = RGBColor(0xE8, 0xF8, 0xF0)      # #E8F8F0
C_ACCENT_BORDER = RGBColor(0x9F, 0xE2, 0xC4)    # #9FE2C4
C_ACCENT_TEXT = RGBColor(0x0C, 0x6B, 0x43)      # #0C6B43

C_COMMITTED_BG = RGBColor(0xEC, 0xFD, 0xF5)     # #ECFDF5
C_COMMITTED_BORDER = RGBColor(0x15, 0x99, 0x62)
C_COMMITTED_TEXT = RGBColor(0x04, 0x78, 0x57)   # #047857

C_EST_BG = RGBColor(0xF5, 0xF7, 0xFF)           # #F5F7FF
C_EST_BORDER = RGBColor(0x81, 0x8C, 0xF8)       # #818CF8
C_EST_TEXT = RGBColor(0x37, 0x30, 0xA3)         # #3730A3

C_AMBER_BG = RGBColor(0xFF, 0xFB, 0xEB)         # #FFFBEB
C_AMBER_BORDER = RGBColor(0xF5, 0x9E, 0x0B)     # #F59E0B
C_AMBER_TEXT = RGBColor(0xB4, 0x53, 0x09)       # #B45309

C_SKY = RGBColor(0x02, 0x84, 0xC7)              # #0284C7
C_SKY_BG = RGBColor(0xF0, 0xF9, 0xFF)           # #F0F9FF
C_SKY_BORDER = RGBColor(0xBA, 0xE6, 0xFD)       # #BAE6FD

C_VIOLET = RGBColor(0x7C, 0x3A, 0xED)           # #7C3AED
C_VIOLET_BG = RGBColor(0xF5, 0xF3, 0xFF)        # #F5F3FF
C_VIOLET_BORDER = RGBColor(0xDD, 0xD6, 0xFE)    # #DDD6FE

C_INDIGO = RGBColor(0x4F, 0x46, 0xE5)           # #4F46E5


# ---------------------------------------------------------------------------
# Asset Cropping Helper
# ---------------------------------------------------------------------------
def prepare_cropped_assets(assets_dir: Path) -> dict[str, Path]:
    """Create tight, readable crops for embedded UI screenshots."""
    out: dict[str, Path] = {
        "logo": assets_dir / "brand-logo.png",
        "board": assets_dir / "board-view.png",
    }

    detail_src = assets_dir / "detail-overview.png"
    detail_dst = assets_dir / "detail-modal-clean.png"
    if detail_src.exists():
        with Image.open(detail_src) as im:
            # Exact pixel bounds of the O9 modal window (excludes dimmed backdrop)
            crop = im.crop((144, 90, 2736, 1710))
            crop.save(detail_dst)
        out["detail"] = detail_dst

    dash_src = assets_dir / "insights-dashboard.png"
    dash_dst = assets_dir / "dashboard-clean.png"
    if dash_src.exists():
        with Image.open(dash_src) as im:
            # Trim sidebar, top header, and clipped bottom row for ultra-crisp Dashboard view
            crop = im.crop((525, 118, 2860, 1710))
            crop.save(dash_dst)
        out["dashboard"] = dash_dst

    return out


# ---------------------------------------------------------------------------
# XML / Shape Helpers
# ---------------------------------------------------------------------------
def set_slide_bg(slide, color: RGBColor) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def disable_shadow(shape) -> None:
    """Truly strip default PowerPoint drop shadows (style effectRef + spPr effectLst)."""
    shape.shadow.inherit = False
    el = shape._element

    # Zero out <p:style><a:effectRef idx="..."/> so theme shadows are not applied
    style = el.find(qn("p:style"))
    if style is not None:
        eff_ref = style.find(qn("a:effectRef"))
        if eff_ref is not None:
            eff_ref.set("idx", "0")

    # Add explicit empty <a:effectLst/> inside spPr
    sp_pr = el.find(qn("p:spPr"))
    if sp_pr is not None:
        for old in list(sp_pr.findall(qn("a:effectLst"))):
            sp_pr.remove(old)
        sp_pr.append(sp_pr.makeelement(qn("a:effectLst"), {}))


def set_dash_style(shape, dash: str = "dash") -> None:
    ln = shape._element.spPr.find(qn("a:ln"))
    if ln is None:
        return
    for old in list(ln.findall(qn("a:prstDash"))):
        ln.remove(old)
    ln.append(ln.makeelement(qn("a:prstDash"), {"val": dash}))


def set_corner_radius(shape, radius_ratio: float = 0.05) -> None:
    try:
        shape.adjustments[0] = radius_ratio
    except Exception:
        pass


def add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    fill_color: RGBColor | None = C_WHITE,
    border_color: RGBColor | None = None,
    border_pt: float = 0.75,
    rounded: bool = False,
    radius: float = 0.05,
    dash: str | None = None,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    if rounded:
        set_corner_radius(shp, radius)
    if fill_color is None:
        shp.fill.background()
    else:
        shp.fill.solid()
        shp.fill.fore_color.rgb = fill_color
    if border_color is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = border_color
        shp.line.width = Pt(border_pt)
        if dash:
            set_dash_style(shp, dash)
    disable_shadow(shp)
    return shp


def add_textbox(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str = "",
    font_size: float = 11,
    color: RGBColor = C_INK,
    bold: bool = False,
    italic: bool = False,
    font_name: str = FONT_SANS,
    align: PP_ALIGN = PP_ALIGN.LEFT,
    valign: MSO_ANCHOR = MSO_ANCHOR.TOP,
    line_spacing: float = 1.18,
    margin_lr: float = 0.0,
    margin_tb: float = 0.0,
):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(margin_lr)
    tf.margin_right = Inches(margin_lr)
    tf.margin_top = Inches(margin_tb)
    tf.margin_bottom = Inches(margin_tb)
    if text:
        p = tf.paragraphs[0]
        p.alignment = align
        p.line_spacing = line_spacing
        r = p.add_run()
        r.text = text
        r.font.name = font_name
        r.font.size = Pt(font_size)
        r.font.color.rgb = color
        r.font.bold = bold
        r.font.italic = italic
    return tb


def add_pill(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
    fill_color: RGBColor,
    text_color: RGBColor,
    border_color: RGBColor | None = None,
    border_pt: float = 0.85,
    font_size: float = 8.4,
    bold: bool = True,
    font_name: str = FONT_SANS,
    dash: str | None = None,
    radius: float = 0.48,
):
    shp = add_rect(
        slide, x, y, w, h,
        fill_color=fill_color, border_color=border_color,
        border_pt=border_pt, rounded=True, radius=radius, dash=dash,
    )
    tf = shp.text_frame
    tf.word_wrap = False
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = Inches(0.06)
    tf.margin_right = Inches(0.06)
    tf.margin_top = Inches(0.01)
    tf.margin_bottom = Inches(0.01)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = text
    r.font.name = font_name
    r.font.size = Pt(font_size)
    r.font.color.rgb = text_color
    r.font.bold = bold
    return shp


def add_bullet_list(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    bullets: list[tuple[str, str]],
    font_size: float = 9.5,
    bullet_color: RGBColor = C_ACCENT,
    lead_color: RGBColor = C_INK,
    body_color: RGBColor = C_INK_SEC,
    space_after: float = 7.0,
    line_spacing: float = 1.22,
    bullet_char: str = "▸ ",
):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0)
    tf.margin_right = Inches(0)
    tf.margin_top = Inches(0)
    tf.margin_bottom = Inches(0)
    for idx, (lead, body) in enumerate(bullets):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        p.line_spacing = line_spacing

        rb = p.add_run()
        rb.text = bullet_char
        rb.font.name = FONT_SANS
        rb.font.size = Pt(font_size)
        rb.font.color.rgb = bullet_color
        rb.font.bold = True

        if lead:
            rl = p.add_run()
            rl.text = lead + " "
            rl.font.name = FONT_SANS
            rl.font.size = Pt(font_size)
            rl.font.color.rgb = lead_color
            rl.font.bold = True

        rt = p.add_run()
        rt.text = body
        rt.font.name = FONT_SANS
        rt.font.size = Pt(font_size)
        rt.font.color.rgb = body_color
    return tb


def add_fitted_image(
    slide,
    img_path: Path,
    box_x: float,
    box_y: float,
    box_w: float,
    box_h: float,
    border_color: RGBColor | None = None,
    border_pt: float = 0.85,
    bg_color: RGBColor | None = None,
):
    with Image.open(img_path) as im:
        iw, ih = im.size
    img_ratio = iw / ih
    box_ratio = box_w / box_h

    if img_ratio >= box_ratio:
        draw_w = box_w
        draw_h = box_w / img_ratio
    else:
        draw_h = box_h
        draw_w = box_h * img_ratio

    draw_x = box_x + (box_w - draw_w) / 2
    draw_y = box_y + (box_h - draw_h) / 2

    if bg_color is not None:
        add_rect(slide, box_x, box_y, box_w, box_h, fill_color=bg_color, border_color=None)

    pic = slide.shapes.add_picture(
        str(img_path), Inches(draw_x), Inches(draw_y),
        width=Inches(draw_w), height=Inches(draw_h),
    )
    if border_color is not None:
        pic.line.color.rgb = border_color
        pic.line.width = Pt(border_pt)
    disable_shadow(pic)
    return pic


def set_notes(slide, notes_text: str) -> None:
    slide.notes_slide.notes_text_frame.text = notes_text.strip()


def add_content_chrome(
    slide,
    slide_num: int,
    kicker: str,
    title: str,
    subtitle: str,
    total_slides: int = 6,
) -> None:
    set_slide_bg(slide, C_CANVAS)
    add_rect(slide, 0, 0, SLIDE_W, 0.06, fill_color=C_ACCENT)
    add_textbox(
        slide, 0.55, 0.21, 9.5, 0.22, kicker.upper(),
        font_size=8.5, color=C_ACCENT, bold=True,
    )
    add_textbox(
        slide, 0.55, 0.41, 11.8, 0.40, title,
        font_size=22, color=C_INK, bold=True, line_spacing=1.05,
    )
    add_textbox(
        slide, 0.55, 0.83, 12.1, 0.26, subtitle,
        font_size=10.8, color=C_INK_SEC, line_spacing=1.05,
    )
    add_rect(slide, 0.55, 1.16, 12.23, 0.015, fill_color=C_BORDER)

    # Footer
    add_rect(slide, 0.55, 7.06, 12.23, 0.012, fill_color=C_BORDER)
    add_textbox(
        slide, 0.55, 7.13, 8.5, 0.24,
        "Vitara — Request Tracker   |   Team Lead & Reviewer Walkthrough",
        font_size=8.3, color=C_INK_MUTED,
    )
    add_pill(
        slide, 12.02, 7.12, 0.76, 0.24, f"{slide_num} / {total_slides}",
        fill_color=C_ACCENT_SOFT, text_color=C_ACCENT_TEXT,
        border_color=C_ACCENT_BORDER, border_pt=0.6, font_size=8.0,
    )


# ---------------------------------------------------------------------------
# Slide 1 — Executive Cover
# ---------------------------------------------------------------------------
def build_slide_1(prs: Presentation, assets: dict[str, Path]) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide, C_DARK_BG)

    add_rect(slide, 0, 0, 0.14, SLIDE_H, fill_color=C_EMERALD_DARK)
    add_rect(slide, 0.14, 0, SLIDE_W - 0.14, 0.05, fill_color=C_EMERALD_DARK)
    add_rect(
        slide, 7.42, 0.62, 5.36, 5.56,
        fill_color=C_DARK_PANEL, border_color=C_DARK_BORDER,
        border_pt=0.85, rounded=True, radius=0.04,
    )

    if assets["logo"].exists():
        add_fitted_image(slide, assets["logo"], 0.78, 1.12, 0.78, 0.78)
    add_pill(
        slide, 1.74, 1.33, 2.38, 0.34,
        "PROJECT WALKTHROUGH",
        fill_color=RGBColor(0x10, 0x2E, 0x24),
        text_color=C_EMERALD_LIGHT_TXT,
        border_color=C_EMERALD_DARK, border_pt=0.8, font_size=8.2,
    )

    add_textbox(
        slide, 0.78, 2.18, 6.25, 1.32,
        "Vitara —\nRequest Tracker",
        font_size=42, color=C_WHITE, bold=True, line_spacing=1.05,
    )
    add_textbox(
        slide, 0.78, 3.66, 6.15, 0.80,
        "Clear status, honest timelines, and zero\nmanual chasing across departments.",
        font_size=17.5, color=C_DARK_SUB, line_spacing=1.22,
    )
    add_textbox(
        slide, 0.78, 4.62, 6.00, 0.72,
        "One shared place where every team submits requests, follows real progress, "
        "and sees what is actually planned versus still under review.",
        font_size=11.5, color=C_DARK_MUTED, line_spacing=1.32,
    )

    add_rect(slide, 0.78, 5.52, 2.25, 0.045, fill_color=C_EMERALD_DARK)
    add_textbox(
        slide, 0.78, 5.70, 5.9, 0.30,
        "Product & Engineering Team   ·   Team Lead & Reviewer Walkthrough",
        font_size=9.8, color=C_EMERALD_LIGHT_TXT, bold=True,
    )

    # Right panel: 3 core questions
    add_textbox(
        slide, 7.80, 0.96, 4.60, 0.26,
        "EVERY REQUESTER ANSWERS 3 QUESTIONS",
        font_size=9.0, color=C_EMERALD_LIGHT_TXT, bold=True,
    )
    add_textbox(
        slide, 7.80, 1.22, 4.60, 0.24,
        "Without messaging Product for a status check",
        font_size=10.2, color=C_DARK_MUTED,
    )

    questions = [
        ("01", "Was my request logged?",
         "Every submission gets a unique ID and a permanent, searchable home."),
        ("02", "What is happening with it?",
         "Clear status updates with a short explanation whenever anything changes."),
        ("03", "When should I expect it?",
         "Provisional estimates look clearly different from real delivery commitments."),
    ]
    qy = 1.68
    for num, qtitle, qdesc in questions:
        add_rect(
            slide, 7.78, qy, 4.64, 1.28,
            fill_color=C_DARK_CARD, border_color=C_DARK_BORDER,
            border_pt=0.9, rounded=True, radius=0.07,
        )
        add_rect(slide, 7.78, qy + 0.22, 0.06, 0.84, fill_color=C_EMERALD_DARK)
        add_pill(
            slide, 8.00, qy + 0.23, 0.46, 0.30, num,
            fill_color=RGBColor(0x10, 0x2E, 0x24),
            text_color=C_EMERALD_LIGHT_TXT,
            border_color=C_EMERALD_DARK, border_pt=0.75,
            font_size=9.4, font_name=FONT_MONO, radius=0.25,
        )
        add_textbox(
            slide, 8.60, qy + 0.22, 3.62, 0.32, qtitle,
            font_size=12.4, color=C_WHITE, bold=True,
        )
        add_textbox(
            slide, 8.60, qy + 0.60, 3.60, 0.54, qdesc,
            font_size=9.6, color=C_DARK_MUTED, line_spacing=1.24,
        )
        qy += 1.46

    # Bottom clean readiness pills (plain English)
    add_rect(slide, 0.78, 6.44, 11.99, 0.012, fill_color=C_DARK_BORDER)
    pills = [
        (0.78, 3.65, "All PRD Requirements Covered"),
        (4.65, 3.85, "Safe Live Demo Sandbox Ready"),
        (8.72, 4.05, "Tested End-to-End  ·  Ready for Pilot"),
    ]
    for px, pw, label in pills:
        add_pill(
            slide, px, 6.62, pw, 0.38, label,
            fill_color=C_DARK_CARD, text_color=C_DARK_SUB,
            border_color=C_DARK_BORDER, border_pt=0.75,
            font_size=9.1, radius=0.35,
        )

    set_notes(
        slide,
        "Opening (30 seconds):\n"
        "- Welcome team leads and reviewers. Right now, when a request doesn't make this quarter's sprint, "
        "teams have to chase Product on Slack or email just to know where it stands.\n"
        "- Today's 10-minute walkthrough shows how Vitara Request Tracker solves that — we'll spend 5 minutes "
        "on the slides, 4 minutes in a live Demo Mode walkthrough, and 1 minute aligning on next steps.\n"
        "- The whole product revolves around the 3 questions on the right."
    )


# ---------------------------------------------------------------------------
# Slide 2 — Why We Built It & Who Sees What
# ---------------------------------------------------------------------------
def build_slide_2(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 2,
        "02 · Problem & Visibility",
        "Why We Built It & Who Sees What",
        "Ends blind spots for deferred requests while keeping every department's data private and safe."
    )

    # Left card: The Problem Today
    lx, ly, lw, lh = 0.55, 1.34, 3.92, 5.52
    add_rect(slide, lx, ly, lw, lh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_rect(slide, lx, ly, lw, 0.44, fill_color=C_INK)
    add_textbox(
        slide, lx + 0.20, ly + 0.10, lw - 0.40, 0.24,
        "THE PROBLEM TODAY",
        font_size=8.6, color=C_EMERALD_LIGHT_TXT, bold=True,
    )

    pains = [
        ("01", "Requests vanish after the quarter",
         "Items deferred past this sprint drop out of sight, causing repeated status pings."),
        ("02", "Estimates feel like promises",
         "Spreadsheets blur rough guesses with real commitments — and hide when dates shift."),
        ("03", "No record of why work stopped",
         "Declined or cancelled requests disappear, so teams accidentally ask again."),
    ]
    py = ly + 0.68
    for num, ptitle, pdesc in pains:
        add_rect(slide, lx + 0.18, py, lw - 0.36, 1.06, fill_color=C_SUBTLE, border_color=C_BORDER, border_pt=0.65, rounded=True, radius=0.06)
        add_pill(
            slide, lx + 0.30, py + 0.16, 0.38, 0.24, num,
            fill_color=C_WHITE, text_color=C_INK, border_color=C_BORDER_STRONG,
            border_pt=0.65, font_size=7.8, font_name=FONT_MONO, radius=0.25,
        )
        add_textbox(
            slide, lx + 0.78, py + 0.14, lw - 1.04, 0.26, ptitle,
            font_size=10.0, color=C_INK, bold=True,
        )
        add_textbox(
            slide, lx + 0.30, py + 0.48, lw - 0.60, 0.48, pdesc,
            font_size=9.0, color=C_INK_SEC, line_spacing=1.22,
        )
        py += 1.21

    cy = ly + 4.36
    add_rect(slide, lx + 0.18, cy, lw - 0.36, 0.96, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.9, rounded=True, radius=0.06)
    add_textbox(slide, lx + 0.32, cy + 0.13, lw - 0.64, 0.22, "OUR GOAL", font_size=8.0, color=C_ACCENT_TEXT, bold=True)
    add_textbox(
        slide, lx + 0.32, cy + 0.36, lw - 0.64, 0.50,
        "Anyone can submit, track, understand timing shifts, and withdraw a request — without asking for a manual update.",
        font_size=9.1, color=C_ACCENT_TEXT, line_spacing=1.22,
    )

    # Right: 3 clean Role Cards
    roles = [
        {
            "title": "Department\nTeams",
            "accent": C_ACCENT,
            "badge_bg": C_ACCENT_SOFT,
            "badge_border": C_ACCENT_BORDER,
            "badge_text": C_ACCENT_TEXT,
            "scope": "OWN TEAM ONLY",
            "teams": "Ops · Logistics · Finance · BD · HR",
            "bullets": [
                ("Easy intake:", "Submit feature or data-export requests with files."),
                ("AI helper:", "Turn rough ideas into clear, complete briefs."),
                ("Live updates:", "Track progress, chat & manage email alerts."),
                ("Clean exit:", "Withdraw requests you no longer need."),
            ],
            "footer": "Private to each department",
        },
        {
            "title": "Team Leads &\nStakeholders",
            "accent": C_SKY,
            "badge_bg": C_SKY_BG,
            "badge_border": C_SKY_BORDER,
            "badge_text": C_SKY,
            "scope": "ALL TEAMS · VIEW ONLY",
            "teams": "Cross-Team Leadership Visibility",
            "bullets": [
                ("Full picture:", "See every team's requests in one place."),
                ("Clear status:", "Spot what is Planned vs. Under review."),
                ("Big-picture views:", "Dashboard, timeline shifts & Weekly Digest."),
                ("Safe access:", "Cannot accidentally edit or delete anything."),
            ],
            "footer": "View-only access enforced automatically",
        },
        {
            "title": "Product\nTeam",
            "accent": C_VIOLET,
            "badge_bg": C_VIOLET_BG,
            "badge_border": C_VIOLET_BORDER,
            "badge_text": C_VIOLET,
            "scope": "ALL TEAMS · MANAGE",
            "teams": "Authorized Product Owners",
            "bullets": [
                ("Prioritize:", "Set status, priority, stage & compliance check."),
                ("Honest timing:", "Set next review dates or real commitments."),
                ("Explain changes:", "Short reason required on every update."),
                ("Admin & digests:", "Manage users, targets & weekly summaries."),
            ],
            "footer": "Cannot submit on a team's behalf",
        },
    ]

    rx_start = 4.68
    card_w = 2.57
    gap = 0.19
    for idx, role in enumerate(roles):
        rx = rx_start + idx * (card_w + gap)
        ry = 1.34
        rh = 5.52
        add_rect(slide, rx, ry, card_w, rh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
        add_rect(slide, rx, ry, card_w, 0.08, fill_color=role["accent"])

        add_textbox(
            slide, rx + 0.20, ry + 0.24, card_w - 0.40, 0.62,
            role["title"], font_size=14.5, color=C_INK, bold=True, line_spacing=1.08,
        )
        add_pill(
            slide, rx + 0.20, ry + 0.94, card_w - 0.40, 0.28, role["scope"],
            fill_color=role["badge_bg"], text_color=role["badge_text"],
            border_color=role["badge_border"], border_pt=0.75, font_size=7.4,
        )
        add_textbox(
            slide, rx + 0.20, ry + 1.31, card_w - 0.40, 0.24,
            role["teams"], font_size=8.5, color=C_INK_MUTED, italic=True,
        )
        add_rect(slide, rx + 0.20, ry + 1.60, card_w - 0.40, 0.012, fill_color=C_BORDER)

        add_bullet_list(
            slide, rx + 0.20, ry + 1.78, card_w - 0.40, 2.95,
            role["bullets"], font_size=9.5, bullet_color=role["accent"],
            space_after=10.0, line_spacing=1.22,
        )

        add_rect(slide, rx + 0.16, ry + rh - 0.56, card_w - 0.32, 0.42, fill_color=C_SUBTLE, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.14)
        add_textbox(
            slide, rx + 0.20, ry + rh - 0.50, card_w - 0.40, 0.30,
            role["footer"], font_size=8.0, color=C_INK_SEC, bold=True,
            align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
        )

    set_notes(
        slide,
        "Talking points (1 minute):\n"
        "- The real problem wasn't collecting ideas — it was what happens to good requests that don't make "
        "this quarter's roadmap.\n"
        "- Reassure Team Leads immediately on boundaries:\n"
        "  1. Each department only sees its own requests.\n"
        "  2. Leads & Stakeholders get view-only visibility across all teams so they can distinguish "
        "Planned work from Under review without any risk of accidentally editing anything.\n"
        "  3. Product owns prioritization and timing — and intentionally cannot submit fake requests on a team's behalf."
    )


# ---------------------------------------------------------------------------
# Slide 3 — How a Request Moves & Honest Timing
# ---------------------------------------------------------------------------
def build_slide_3(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 3,
        "03 · Lifecycle & Honest Timing",
        "How a Request Moves & Honest Timing",
        "Provisional estimates look visibly different from real commitments — and overdue items flag themselves."
    )

    add_textbox(
        slide, 0.55, 1.30, 8.0, 0.22,
        "4-STEP REQUEST LIFECYCLE",
        font_size=8.4, color=C_INK_MUTED, bold=True,
    )

    stages = [
        ("1. Submit", "Form or AI Helper", C_ACCENT,
         "Team submits a Feature or Data Export request and gets a unique ID right away.",
         "New request logged"),
        ("2. Review & Comply", "Clear Status", C_SKY,
         "Product assigns 1 of 8 clear statuses and checks compliance before building.",
         "Declines keep reason"),
        ("3. Set Honest Timing", "No Guessed Dates", C_INDIGO,
         "Shows a next review date, rough estimate, or firm commitment — never fake dates.",
         "Shifts link to cause"),
        ("4. Track & Notify", "Stay in the Loop", C_COMMITTED_TEXT,
         "Requesters get notified on real updates. Withdrawn items stay searchable.",
         "Full history retained"),
    ]
    sx = 0.55
    sw = 2.86
    sgap = 0.26
    sy = 1.56
    sh = 1.50
    for idx, (stitle, skind, scolor, sdesc, stag) in enumerate(stages):
        add_rect(slide, sx, sy, sw, sh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.06)
        add_rect(slide, sx, sy, sw, 0.07, fill_color=scolor)
        add_textbox(slide, sx + 0.18, sy + 0.15, sw - 0.36, 0.26, stitle, font_size=11.4, color=C_INK, bold=True)
        add_textbox(slide, sx + 0.18, sy + 0.41, sw - 0.36, 0.20, skind, font_size=8.4, color=scolor, bold=True)
        add_textbox(slide, sx + 0.18, sy + 0.64, sw - 0.36, 0.48, sdesc, font_size=8.5, color=C_INK_SEC, line_spacing=1.18)
        add_pill(
            slide, sx + 0.18, sy + 1.16, 1.52, 0.23, stag,
            fill_color=C_SUBTLE, text_color=C_INK_SEC, border_color=C_BORDER,
            border_pt=0.55, font_size=7.2, radius=0.35,
        )
        if idx < len(stages) - 1:
            arr = slide.shapes.add_shape(
                MSO_SHAPE.RIGHT_ARROW,
                Inches(sx + sw + 0.05), Inches(sy + sh / 2 - 0.11),
                Inches(0.16), Inches(0.22),
            )
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_BORDER_STRONG
            arr.line.fill.background()
            disable_shadow(arr)
        sx += sw + sgap

    # Bottom Left: 4 Honest Timing States
    blx, bly, blw, blh = 0.55, 3.30, 6.45, 3.56
    add_rect(slide, blx, bly, blw, blh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_textbox(slide, blx + 0.24, bly + 0.18, blw - 0.48, 0.28, "Four Honest Timing States", font_size=13.0, color=C_INK, bold=True)
    add_textbox(slide, blx + 0.24, bly + 0.44, blw - 0.48, 0.22, "Visual badges make it impossible to mistake a guess for a promise.", font_size=8.9, color=C_INK_MUTED)

    timing_rows = [
        ("Not estimated", C_SUBTLE, C_INK_SEC, C_BORDER_STRONG, None,
         "Too early to promise a date",
         "Always shows when Product will review it next (e.g. January cycle)."),
        ("Estimate  Q1 2027", C_EST_BG, C_EST_TEXT, C_EST_BORDER, "dash",
         "Rough window  (dashed border)",
         "Clearly tentative — may shift if more urgent business work arrives."),
        ("✓  Committed  18 Jan", C_COMMITTED_BG, C_COMMITTED_TEXT, C_COMMITTED_BORDER, None,
         "Firm delivery date  (solid green)",
         "Only allowed once a request is Planned or In progress — never on Backlog."),
        ("Delivered", C_ACCENT_SOFT, C_ACCENT_TEXT, C_ACCENT_BORDER, None,
         "Complete & live for teams",
         "Clean finished state with no more reminders or follow-ups needed."),
    ]
    ty = bly + 0.74
    for pill_txt, pfill, ptxt, pbrd, pdash, rtitle, rdesc in timing_rows:
        add_rect(slide, blx + 0.20, ty, blw - 0.40, 0.62, fill_color=C_CANVAS, border_color=C_BORDER, border_pt=0.55, rounded=True, radius=0.10)
        add_pill(
            slide, blx + 0.30, ty + 0.14, 1.88, 0.34, pill_txt,
            fill_color=pfill, text_color=ptxt, border_color=pbrd,
            border_pt=1.3 if pdash else 1.0, font_size=8.2, dash=pdash, radius=0.45,
        )
        add_textbox(slide, blx + 2.34, ty + 0.10, blw - 2.66, 0.22, rtitle, font_size=9.5, color=C_INK, bold=True)
        add_textbox(slide, blx + 2.34, ty + 0.32, blw - 2.66, 0.24, rdesc, font_size=8.2, color=C_INK_SEC)
        ty += 0.69

    # Bottom Right: Three Automatic Safeguards (ZERO code/table jargon)
    brx, bry, brw, brh = 7.20, 3.30, 5.58, 3.56
    add_rect(slide, brx, bry, brw, brh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_textbox(slide, brx + 0.24, bry + 0.18, brw - 0.48, 0.28, "Three Automatic Safeguards", font_size=13.0, color=C_INK, bold=True)
    add_textbox(slide, brx + 0.24, bry + 0.44, brw - 0.48, 0.22, "Built-in rules keep the tracker trustworthy without manual policing.", font_size=8.9, color=C_INK_MUTED)

    guardrails = [
        (C_AMBER_BG, C_AMBER_BORDER, C_AMBER_TEXT,
         "NEEDS UPDATE ALERTS",
         "If an open request has no review date — or its target date passes — the app automatically raises an amber flag so nothing goes stale."),
        (C_EST_BG, C_INDIGO, C_EST_TEXT,
         "VISUAL TIMING JOURNEY",
         "Shows every date change over time and links to what pushed it back — e.g. O9 moved so urgent delivery alert O6 could ship first."),
        (C_ACCENT_SOFT, C_ACCENT, C_ACCENT_TEXT,
         "PERMANENT CHANGE HISTORY",
         "Every status or timing update records who changed it, when, what changed, and a required plain-English reason."),
    ]
    gy = bry + 0.74
    for gbg, gbar, gtxt, gtitle, gdesc in guardrails:
        add_rect(slide, brx + 0.20, gy, brw - 0.40, 0.84, fill_color=gbg, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.07)
        add_rect(slide, brx + 0.20, gy, 0.08, 0.84, fill_color=gbar)
        add_textbox(slide, brx + 0.40, gy + 0.12, brw - 0.72, 0.22, gtitle, font_size=8.6, color=gtxt, bold=True)
        add_textbox(slide, brx + 0.40, gy + 0.35, brw - 0.72, 0.42, gdesc, font_size=8.6, color=C_INK_SEC, line_spacing=1.20)
        gy += 0.92

    set_notes(
        slide,
        "Talking points (1.5 minutes):\n"
        "- This is the single biggest difference from a spreadsheet.\n"
        "- Walk through the 4 states on the left: Notice the dashed indigo border on Estimate versus the "
        "solid green border on Committed. The system literally blocks Committed dates on Backlog items.\n"
        "- Call out the 3 automatic safeguards on the right — especially the O9 displaced by O6 example, "
        "which reviewers will see live on the next slide."
    )


# ---------------------------------------------------------------------------
# Slide 4 — Inside the Product (2 BIG crisp screenshots + 3 capability cards)
# ---------------------------------------------------------------------------
def build_slide_4(prs: Presentation, assets: dict[str, Path]) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 4,
        "04 · Live Product Walkthrough",
        "Inside the Product: Clear Views & Timing History",
        "What teams and leads use every week — followed by a quick live walkthrough in Demo Mode."
    )

    # Top: 2 LARGE framed screenshots side by side
    cards = [
        (
            0.55, "01", "BOARD, LIST & TIMELINE",
            "Every team's requests at a glance — with clear status columns, honest timing pills & Needs update filters.",
            assets["board"],
        ),
        (
            6.83, "02", "REQUEST DETAIL & TIMING JOURNEY",
            "Full context in one window: progress stepper, compliance check, O9 → O6 displacement link & change history.",
            assets.get("detail", assets["board"]),
        ),
    ]
    cw = 5.95
    ch = 4.20
    cy = 1.32
    for cx, num, tag, caption, img_path in cards:
        add_rect(slide, cx, cy, cw, ch, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
        add_fitted_image(
            slide, img_path,
            cx + 0.14, cy + 0.14, cw - 0.28, 3.38,
            border_color=C_BORDER_STRONG, border_pt=0.75, bg_color=C_CANVAS,
        )
        add_pill(
            slide, cx + 0.18, cy + 3.63, 0.42, 0.25, num,
            fill_color=C_ACCENT, text_color=C_WHITE,
            font_size=8.0, font_name=FONT_MONO, radius=0.30,
        )
        add_textbox(
            slide, cx + 0.68, cy + 3.64, cw - 0.86, 0.22, tag,
            font_size=8.0, color=C_ACCENT_TEXT, bold=True,
        )
        add_textbox(
            slide, cx + 0.18, cy + 3.90, cw - 0.36, 0.26, caption,
            font_size=8.3, color=C_INK_SEC, line_spacing=1.08,
        )

    # Bottom: 3 clean capability callout cards
    extras = [
        ("AI Request Helper", C_INDIGO, C_EST_BG, C_EST_BORDER,
         "Turns short ideas into clear structured briefs and checks for similar existing requests automatically."),
        ("@VitaraAI Group Chat", C_ACCENT, C_ACCENT_SOFT, C_ACCENT_BORDER,
         "Requester, Product & AI discuss next steps inside the request — strictly quoting real timing, never guessing dates."),
        ("Guided Quick Tour", C_SKY, C_SKY_BG, C_SKY_BORDER,
         "Built-in role-specific walkthrough with voiceover so new teammates learn the tracker in under 2 minutes."),
    ]
    ew = 3.92
    egap = 0.235
    ey = 5.68
    eh = 1.18
    for idx, (etitle, ecol, ebg, ebrd, edesc) in enumerate(extras):
        ex = 0.55 + idx * (ew + egap)
        add_rect(slide, ex, ey, ew, eh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
        add_rect(slide, ex, ey + 0.18, 0.07, eh - 0.36, fill_color=ecol)
        add_textbox(slide, ex + 0.22, ey + 0.16, ew - 0.38, 0.26, etitle, font_size=10.6, color=C_INK, bold=True)
        add_textbox(slide, ex + 0.22, ey + 0.45, ew - 0.38, 0.60, edesc, font_size=8.7, color=C_INK_SEC, line_spacing=1.20)

    set_notes(
        slide,
        "Talking points — transition to LIVE DEMO here (3–4 minutes):\n"
        "- Briefly point out the 2 screenshots, then switch into the live app in Demo Mode:\n"
        "  1. Show the Board view: point out dashed Estimate vs. Not estimated vs. Needs update.\n"
        "  2. Open request O9: show the Timing Journey Strip (shifted after urgent O6) and the permanent history.\n"
        "  3. Open the Group Chat tab & mention @VitaraAI, then open the Dashboard and Weekly Digest.\n"
        "- Mention that the built-in Quick Tour lets every department onboard itself."
    )


# ---------------------------------------------------------------------------
# Slide 5 — How It's Built: Simple, Secure & Reliable
# ---------------------------------------------------------------------------
def build_slide_5(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 5,
        "05 · Security & Architecture",
        "How It's Built: Simple, Secure & Reliable",
        "Clear day-to-day trust for Team Leads, backed by a clean, resilient setup for Technical Reviewers."
    )

    # Left: 4 simple architecture layers
    ax, aw = 0.55, 6.45
    add_textbox(slide, ax, 1.30, aw, 0.22, "CLEAN 4-LAYER SETUP  (HIGH-LEVEL VIEW)", font_size=8.4, color=C_INK_MUTED, bold=True)

    layers = [
        ("1. WEB WORKSPACE", "Next.js · React · TypeScript", C_ACCENT, C_ACCENT_SOFT, C_ACCENT_BORDER,
         "Fast browser app with Board, List, Timeline, Dashboard, light/dark themes, and the guided Quick Tour."),
        ("2. PROTECTED APP RULES", "Validated API · Role Checks", C_SKY, C_SKY_BG, C_SKY_BORDER,
         "Every action checks who you are, enforces department privacy, keeps leads view-only, and blocks false committed dates."),
        ("3. SEPARATED DATA", "Cloud PostgreSQL · Isolated Demo", C_VIOLET, C_VIOLET_BG, C_VIOLET_BORDER,
         "Live records and file attachments are stored in managed Neon PostgreSQL. Demo Mode runs in its own separate sandbox."),
        ("4. BUILT-IN BACKUPS", "Multi-Provider AI & Email", C_INDIGO, C_EST_BG, C_EST_BORDER,
         "Both AI (Gemini + backups + offline summary) and Email (Brevo, Resend, or SMTP) fail over smoothly if a service hiccups."),
    ]
    ly = 1.56
    lh = 1.15
    lgap = 0.23
    for idx, (ltag, ltech, lcol, lbg, lbrd, ldesc) in enumerate(layers):
        add_rect(slide, ax, ly, aw, lh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
        add_rect(slide, ax, ly, 0.09, lh, fill_color=lcol)
        add_pill(
            slide, ax + 0.24, ly + 0.16, 1.72, 0.25, ltag,
            fill_color=lbg, text_color=lcol, border_color=lbrd,
            border_pt=0.65, font_size=7.2, font_name=FONT_MONO, radius=0.32,
        )
        add_textbox(
            slide, ax + 2.10, ly + 0.17, aw - 2.32, 0.24, ltech,
            font_size=9.1, color=C_INK, bold=True, align=PP_ALIGN.RIGHT,
        )
        add_textbox(
            slide, ax + 0.24, ly + 0.50, aw - 0.48, 0.52, ldesc,
            font_size=9.1, color=C_INK_SEC, line_spacing=1.22,
        )
        if idx < len(layers) - 1:
            arr = slide.shapes.add_shape(
                MSO_SHAPE.DOWN_ARROW,
                Inches(ax + aw / 2 - 0.11), Inches(ly + lh + 0.04),
                Inches(0.22), Inches(0.15),
            )
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_BORDER_STRONG
            arr.line.fill.background()
            disable_shadow(arr)
        ly += lh + lgap

    # Right: 4 Plain-English Security & Privacy Promises
    sx, sy, sw, sh = 7.25, 1.32, 5.53, 5.54
    add_rect(slide, sx, sy, sw, sh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_rect(slide, sx, sy, sw, 0.46, fill_color=C_INK)
    add_textbox(
        slide, sx + 0.22, sy + 0.12, sw - 0.44, 0.24,
        "PRIVACY & SECURITY GUARANTEES",
        font_size=8.6, color=C_EMERALD_LIGHT_TXT, bold=True,
    )

    guarantees = [
        ("Company-Only Google Sign-In",
         "Locked strictly to @vitara.ag work accounts. No extra passwords to remember, and each user's role stays saved automatically."),
        ("One-Click Links From Email",
         "Clicking 'View request' in an email signs you in securely and opens that exact request — zero searching required."),
        ("Zero Spam for Team Leads",
         "Only the requester receives email updates (with an On/Off toggle). Leads & Product stay clean with in-app alerts and the Weekly Digest."),
        ("Safe Demo Sandbox",
         "Anyone can click, test, and train in Demo Mode with zero risk of altering live requests, sending real emails, or notifying teams."),
    ]
    gy = sy + 0.68
    for gi, (gtitle, gdesc) in enumerate(guarantees):
        add_pill(
            slide, sx + 0.22, gy + 0.04, 0.34, 0.30, str(gi + 1),
            fill_color=C_ACCENT_SOFT, text_color=C_ACCENT_TEXT,
            border_color=C_ACCENT_BORDER, border_pt=0.7,
            font_size=9.0, font_name=FONT_MONO, radius=0.35,
        )
        add_textbox(slide, sx + 0.70, gy, sw - 0.92, 0.26, gtitle, font_size=11.0, color=C_INK, bold=True)
        add_textbox(slide, sx + 0.70, gy + 0.30, sw - 0.92, 0.62, gdesc, font_size=9.1, color=C_INK_SEC, line_spacing=1.22)
        if gi < len(guarantees) - 1:
            add_rect(slide, sx + 0.22, gy + 1.00, sw - 0.44, 0.010, fill_color=C_BORDER)
        gy += 1.18

    set_notes(
        slide,
        "Talking points (1 minute — bridges Leads and Technical Reviewers):\n"
        "- For Leads: Only @vitara.ag Google accounts can sign in, you won't get spammed by emails, "
        "and Demo Mode is completely separated from real data.\n"
        "- For Technical Reviewers: Clean 4-layer architecture (Next.js/React/TS, validated API with server-side "
        "permission checks, managed Neon PostgreSQL + isolated SQLite demo sandbox, and automatic failover "
        "across AI and email providers so there's no single point of failure). Happy to dive deeper into any layer in Q&A."
    )


# ---------------------------------------------------------------------------
# Slide 6 — Measuring Success & Decisions for Launch
# ---------------------------------------------------------------------------
def build_slide_6(prs: Presentation, assets: dict[str, Path]) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 6,
        "06 · Success & Next Steps",
        "Measuring Success & Decisions for Launch",
        "Live health targets are tracked in the Dashboard — four quick decisions kick off our pilot rollout."
    )

    # Top 4 KPI tiles
    kpis = [
        ("95%", "Timing Coverage Target", "Open requests with estimate or review date", C_ACCENT),
        ("100%", "Changes Explained", "Every shift records a clear reason", C_INDIGO),
        ("≤ 5 days", "First-Review Goal", "Submission to initial Product review", C_SKY),
        ("40 / 40", "Checks Passing", "Unit, API, security & browser tests", C_COMMITTED_TEXT),
    ]
    kx = 0.55
    kw = 2.88
    kgap = 0.236
    ky = 1.32
    kh = 1.24
    for val, label, sub, col in kpis:
        add_rect(slide, kx, ky, kw, kh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
        add_rect(slide, kx, ky, kw, 0.06, fill_color=col)
        add_textbox(slide, kx + 0.20, ky + 0.16, kw - 0.40, 0.44, val, font_size=26, color=col, bold=True, line_spacing=1.0)
        add_textbox(slide, kx + 0.20, ky + 0.65, kw - 0.40, 0.24, label, font_size=9.6, color=C_INK, bold=True)
        add_textbox(slide, kx + 0.20, ky + 0.89, kw - 0.40, 0.26, sub, font_size=8.0, color=C_INK_MUTED)
        kx += kw + kgap

    # Bottom Left: Live Leadership Dashboard Preview + Ready-for-Pilot strip
    blx, bly, blw, blh = 0.55, 2.78, 6.20, 4.10
    add_rect(slide, blx, bly, blw, blh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_textbox(slide, blx + 0.20, bly + 0.14, 3.6, 0.24, "LIVE LEADERSHIP DASHBOARD", font_size=8.3, color=C_ACCENT_TEXT, bold=True)
    add_textbox(slide, blx + 3.4, bly + 0.14, 2.6, 0.24, "Includes 1-click Weekly Digest", font_size=8.0, color=C_INK_MUTED, align=PP_ALIGN.RIGHT)

    dash_img = assets.get("dashboard")
    if dash_img and dash_img.exists():
        add_fitted_image(
            slide, dash_img,
            blx + 0.16, bly + 0.44, blw - 0.32, 3.04,
            border_color=C_BORDER_STRONG, border_pt=0.75, bg_color=C_CANVAS,
        )

    add_rect(slide, blx + 0.16, bly + 3.56, blw - 0.32, 0.40, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.7, rounded=True, radius=0.14)
    add_textbox(
        slide, blx + 0.26, bly + 3.63, blw - 0.52, 0.26,
        "Ready for Pilot:   End-to-end tested   ·   Cloud-hosted   ·   Zero-risk Demo Mode",
        font_size=8.5, color=C_ACCENT_TEXT, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
    )

    # Bottom Right: 4 Decisions Needed Today
    brx, bry, brw, brh = 6.98, 2.78, 5.80, 4.10
    add_rect(slide, brx, bry, brw, brh, fill_color=C_WHITE, border_color=C_ACCENT_BORDER, border_pt=1.0, rounded=True, radius=0.04)
    add_rect(slide, brx, bry, brw, 0.46, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.5)
    add_textbox(
        slide, brx + 0.22, bry + 0.12, brw - 0.44, 0.24,
        "4 DECISIONS TO KICK OFF THE PILOT",
        font_size=8.8, color=C_ACCENT_TEXT, bold=True,
    )

    decisions = [
        ("1", "Review Cadence",
         "Agree on a weekly or bi-weekly Product rhythm to clear Needs update alerts."),
        ("2", "Compliance Sign-Off",
         "Confirm who approves sensitive Data Export requests before fulfillment."),
        ("3", "Starting Baseline",
         "Log today's weekly 'Where is my request?' follow-up count in the Dashboard."),
        ("4", "First Pilot Teams",
         "Pick 1–2 departments to onboard first using the built-in Quick Tour."),
    ]
    dy = bry + 0.64
    for num, dtitle, ddesc in decisions:
        add_rect(slide, brx + 0.20, dy, brw - 0.40, 0.72, fill_color=C_CANVAS, border_color=C_BORDER, border_pt=0.65, rounded=True, radius=0.08)
        add_pill(
            slide, brx + 0.34, dy + 0.20, 0.32, 0.32, num,
            fill_color=C_ACCENT, text_color=C_WHITE,
            font_size=9.5, font_name=FONT_MONO, radius=0.45,
        )
        add_textbox(slide, brx + 0.80, dy + 0.11, brw - 1.16, 0.24, dtitle, font_size=10.2, color=C_INK, bold=True)
        add_textbox(slide, brx + 0.80, dy + 0.35, brw - 1.16, 0.30, ddesc, font_size=8.5, color=C_INK_SEC, line_spacing=1.15)
        dy += 0.82

    set_notes(
        slide,
        "Closing & Discussion (2 minutes):\n"
        "- Everything on the left is live inside the Dashboard today — including the 1-click Weekly Digest "
        "so leads don't have to ask for status rollups.\n"
        "- For technical reviewers: 40/40 automated unit, API, security, and end-to-end browser checks pass.\n"
        "- Turn the floor to the room on the 4 decisions on the right:\n"
        "  1. What review cadence works for your teams?\n"
        "  2. Who owns compliance sign-off on Data Export requests?\n"
        "  3. Roughly how many 'where is my request?' pings do you get per week today?\n"
        "  4. Which 1–2 teams should pilot this first?"
    )


# ---------------------------------------------------------------------------
# Automated Verification
# ---------------------------------------------------------------------------
def verify_pptx(pptx_path: Path, expected_slides: int = 6) -> list[str]:
    issues: list[str] = []
    prs = Presentation(str(pptx_path))

    w_in = prs.slide_width.inches
    h_in = prs.slide_height.inches
    if abs(w_in - SLIDE_W) > 0.02 or abs(h_in - SLIDE_H) > 0.02:
        issues.append(f"Slide size {w_in:.3f}x{h_in:.3f} != expected {SLIDE_W}x{SLIDE_H}")
    if len(prs.slides) != expected_slides:
        issues.append(f"Expected {expected_slides} slides, found {len(prs.slides)}")

    pic_count = 0
    for s_idx, slide in enumerate(prs.slides, start=1):
        notes = slide.notes_slide.notes_text_frame.text.strip() if slide.has_notes_slide else ""
        if len(notes) < 60:
            issues.append(f"Slide {s_idx}: speaker notes too short ({len(notes)} chars)")

        for sh_idx, shape in enumerate(slide.shapes, start=1):
            l = shape.left.inches
            t = shape.top.inches
            w = shape.width.inches
            h = shape.height.inches
            if l < -0.02 or t < -0.02 or l + w > SLIDE_W + 0.03 or t + h > SLIDE_H + 0.03:
                issues.append(
                    f"Slide {s_idx} shape {sh_idx} ({shape.name}) out of bounds: "
                    f"l={l:.2f}, t={t:.2f}, r={l+w:.2f}, b={t+h:.2f}"
                )

            if shape.shape_type == 13:  # PICTURE
                pic_count += 1
                img_w, img_h = shape.image.size
                native_ratio = img_w / img_h
                placed_ratio = w / h if h > 0 else 0
                if native_ratio > 0 and abs(placed_ratio - native_ratio) / native_ratio > 0.025:
                    issues.append(
                        f"Slide {s_idx} picture {sh_idx} distorted: "
                        f"native={native_ratio:.3f}, placed={placed_ratio:.3f}"
                    )

            if shape.has_text_frame:
                tf = shape.text_frame
                txt = tf.text or ""
                if not txt.strip():
                    continue
                eff_w = max(w - (tf.margin_left.inches + tf.margin_right.inches), 0.25)
                est_h = 0.0
                for p in tf.paragraphs:
                    p_txt = "".join(r.text for r in p.runs)
                    max_pt = max((r.font.size.pt for r in p.runs if r.font.size), default=10.0)
                    avg_char_in = (max_pt * 0.50) / 72.0
                    chars_per_line = max(int(eff_w / avg_char_in), 1)
                    lines = sum(max(1, math.ceil(len(seg) / chars_per_line)) for seg in p_txt.split("\n"))
                    est_h += lines * ((max_pt * 1.25) / 72.0)
                if est_h > h + 0.30 and h > 0.30:
                    snippet = txt.replace("\n", " ")[:48]
                    issues.append(
                        f"Slide {s_idx} shape {sh_idx} potential overflow: "
                        f"est_h={est_h:.2f}in vs box_h={h:.2f}in ('{snippet}...')"
                    )

    print(f"Verified {len(prs.slides)} slides, {w_in:.3f}\"x{h_in:.3f}\", {pic_count} embedded image(s).")
    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate refined Vitara Request Tracker 6-slide walkthrough PPTX.")
    parser.add_argument("--assets", type=Path, default=DEFAULT_ASSETS_DIR)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_PATH)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()

    print("[1/4] Cropping assets...", flush=True)
    assets = prepare_cropped_assets(args.assets)

    print("[2/4] Building slides...", flush=True)
    prs = Presentation()
    prs.slide_width = Inches(SLIDE_W)
    prs.slide_height = Inches(SLIDE_H)

    build_slide_1(prs, assets)
    build_slide_2(prs)
    build_slide_3(prs)
    build_slide_4(prs, assets)
    build_slide_5(prs)
    build_slide_6(prs, assets)

    print("[3/4] Writing file...", flush=True)
    buf = io.BytesIO()
    prs.save(buf)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_bytes(buf.getvalue())
    print(f"Saved presentation to: {args.out} ({len(buf.getvalue())} bytes)", flush=True)

    if args.verify:
        print("[4/4] Verifying...", flush=True)
        issues = verify_pptx(args.out, expected_slides=6)
        if issues:
            print("VERIFICATION ISSUES FOUND:", flush=True)
            for issue in issues:
                print("  -", issue, flush=True)
            return 1
        print("VERIFICATION PASSED: Zero issues detected.", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
