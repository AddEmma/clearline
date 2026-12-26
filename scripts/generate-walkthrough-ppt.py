"""
Generate the 6-slide executive walkthrough presentation for Vitara — Request Tracker.

Usage:
    python scripts/generate-walkthrough-ppt.py
    python scripts/generate-walkthrough-ppt.py --assets <dir> --out <path.pptx> --verify
"""

from __future__ import annotations

import argparse
import math
import os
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
DEFAULT_OUT_PATH = REPO_ROOT / "docs" / "Vitara-Request-Tracker-Walkthrough.pptx"

SLIDE_W = 13.333
SLIDE_H = 7.5
FONT_SANS = "Segoe UI"
FONT_MONO = "Consolas"

# Vitara / Treesyt Palette (from src/app/globals.css)
C_DARK_BG = RGBColor(0x0B, 0x0F, 0x19)        # #0B0F19 Midnight-Slate
C_DARK_CARD = RGBColor(0x13, 0x1B, 0x2E)      # #131B2E Elevated Dark Card
C_DARK_CARD_ALT = RGBColor(0x18, 0x22, 0x38)  # #182238
C_DARK_BORDER = RGBColor(0x23, 0x30, 0x4A)    # #23304A
C_DARK_TEXT = RGBColor(0xF1, 0xF5, 0xF9)      # #F1F5F9
C_DARK_SUB = RGBColor(0xCB, 0xD5, 0xE1)       # #CBD5E1
C_DARK_MUTED = RGBColor(0x94, 0xA3, 0xB8)     # #94A3B8
C_EMERALD_DARK = RGBColor(0x1A, 0xB3, 0x73)   # #1AB373 Treesyt Dark Accent
C_EMERALD_LIGHT_TXT = RGBColor(0x6E, 0xE7, 0xB7)  # #6EE7B7

C_CANVAS = RGBColor(0xF8, 0xFA, 0xFC)         # #F8FAFC Light Canvas
C_WHITE = RGBColor(0xFF, 0xFF, 0xFF)          # #FFFFFF Surface Card
C_SUBTLE = RGBColor(0xF1, 0xF5, 0xF9)         # #F1F5F9 Subtle Tint
C_BORDER = RGBColor(0xE2, 0xE8, 0xF0)         # #E2E8F0 Hairline Border
C_BORDER_STRONG = RGBColor(0xCB, 0xD5, 0xE1)  # #CBD5E1 Strong Border

C_INK = RGBColor(0x0F, 0x17, 0x2A)            # #0F172A Primary Ink
C_INK_SEC = RGBColor(0x47, 0x55, 0x69)        # #475569 Secondary Ink
C_INK_MUTED = RGBColor(0x64, 0x74, 0x8B)      # #64748B Muted Ink

C_ACCENT = RGBColor(0x15, 0x99, 0x62)         # #159962 Treesyt Light Accent
C_ACCENT_SOFT = RGBColor(0xE8, 0xF8, 0xF0)    # #E8F8F0
C_ACCENT_BORDER = RGBColor(0x9F, 0xE2, 0xC4)  # #9FE2C4
C_ACCENT_TEXT = RGBColor(0x0C, 0x6B, 0x43)    # #0C6B43

C_COMMITTED_BG = RGBColor(0xEC, 0xFD, 0xF5)   # #ECFDF5
C_COMMITTED_BORDER = RGBColor(0x15, 0x99, 0x62)
C_COMMITTED_TEXT = RGBColor(0x04, 0x78, 0x57) # #047857

C_EST_BG = RGBColor(0xF5, 0xF7, 0xFF)         # #F5F7FF
C_EST_BORDER = RGBColor(0x81, 0x8C, 0xF8)     # #818CF8
C_EST_TEXT = RGBColor(0x37, 0x30, 0xA3)       # #3730A3

C_AMBER_BG = RGBColor(0xFF, 0xFB, 0xEB)       # #FFFBEB
C_AMBER_BORDER = RGBColor(0xF5, 0x9E, 0x0B)   # #F59E0B
C_AMBER_TEXT = RGBColor(0xB4, 0x53, 0x09)     # #B45309

C_SKY = RGBColor(0x02, 0x84, 0xC7)            # #0284C7
C_SKY_BG = RGBColor(0xF0, 0xF9, 0xFF)         # #F0F9FF
C_SKY_BORDER = RGBColor(0xBA, 0xE6, 0xFD)     # #BAE6FD

C_VIOLET = RGBColor(0x7C, 0x3A, 0xED)         # #7C3AED
C_VIOLET_BG = RGBColor(0xF5, 0xF3, 0xFF)      # #F5F3FF
C_VIOLET_BORDER = RGBColor(0xDD, 0xD6, 0xFE)  # #DDD6FE

C_INDIGO = RGBColor(0x4F, 0x46, 0xE5)         # #4F46E5
C_ROSE_BG = RGBColor(0xFF, 0xF1, 0xF2)        # #FFF1F2
C_ROSE_BORDER = RGBColor(0xFB, 0x71, 0x85)    # #FB7185
C_ROSE_TEXT = RGBColor(0xBE, 0x12, 0x3C)      # #BE123C


# ---------------------------------------------------------------------------
# XML / Shape Helpers
# ---------------------------------------------------------------------------
def set_slide_bg(slide, color: RGBColor) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def set_dash_style(shape, dash: str = "dash") -> None:
    """Apply dashed line style (e.g. 'dash', 'sysDash') to a shape outline."""
    ln = shape._element.spPr.find(qn("a:ln"))
    if ln is None:
        return
    for old in list(ln.findall(qn("a:prstDash"))):
        ln.remove(old)
    el = ln.makeelement(qn("a:prstDash"), {"val": dash})
    ln.append(el)


def set_corner_radius(shape, radius_ratio: float = 0.06) -> None:
    """Set rounded rectangle corner radius safely (0..0.5)."""
    try:
        shape.adjustments[0] = radius_ratio
    except Exception:
        pass


def disable_shadow(shape) -> None:
    shape.shadow.inherit = False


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
    radius: float = 0.06,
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


def add_rich_paragraphs(
    tb,
    items: list[tuple[list[tuple[str, float, RGBColor, bool, str]], float, float, PP_ALIGN]],
    valign: MSO_ANCHOR = MSO_ANCHOR.TOP,
) -> None:
    """
    Populate a textbox with rich multi-run paragraphs.
    Each item: (runs, space_after_pt, line_spacing, alignment)
    Each run: (text, font_size, color, bold, font_name)
    """
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    for idx, (runs, space_after, line_sp, align) in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = align
        p.space_after = Pt(space_after)
        p.line_spacing = line_sp
        for text, fsize, fcolor, fbold, fname in runs:
            r = p.add_run()
            r.text = text
            r.font.name = fname
            r.font.size = Pt(fsize)
            r.font.color.rgb = fcolor
            r.font.bold = fbold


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
    font_size: float = 8.5,
    bold: bool = True,
    font_name: str = FONT_SANS,
    dash: str | None = None,
    radius: float = 0.48,
):
    shp = add_rect(
        slide,
        x,
        y,
        w,
        h,
        fill_color=fill_color,
        border_color=border_color,
        border_pt=border_pt,
        rounded=True,
        radius=radius,
        dash=dash,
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
    space_after: float = 5.5,
    line_spacing: float = 1.18,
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
    """Embed image preserving exact native aspect ratio, centered inside box."""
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
        str(img_path), Inches(draw_x), Inches(draw_y), width=Inches(draw_w), height=Inches(draw_h)
    )
    if border_color is not None:
        pic.line.color.rgb = border_color
        pic.line.width = Pt(border_pt)
    disable_shadow(pic)
    return pic


def set_notes(slide, notes_text: str) -> None:
    ns = slide.notes_slide
    tf = ns.notes_text_frame
    tf.text = notes_text.strip()


def add_content_chrome(
    slide,
    slide_num: int,
    kicker: str,
    title: str,
    subtitle: str,
    total_slides: int = 6,
) -> None:
    set_slide_bg(slide, C_CANVAS)
    # Top emerald accent strip
    add_rect(slide, 0, 0, SLIDE_W, 0.06, fill_color=C_ACCENT)
    # Section kicker
    add_textbox(
        slide, 0.55, 0.20, 9.5, 0.22, kicker.upper(),
        font_size=8.5, color=C_ACCENT, bold=True
    )
    # Slide title
    add_textbox(
        slide, 0.55, 0.40, 11.8, 0.40, title,
        font_size=21, color=C_INK, bold=True, line_spacing=1.05
    )
    # Subtitle
    add_textbox(
        slide, 0.55, 0.81, 12.1, 0.26, subtitle,
        font_size=10.5, color=C_INK_SEC, line_spacing=1.05
    )
    # Header divider
    add_rect(slide, 0.55, 1.14, 12.23, 0.014, fill_color=C_BORDER)

    # Footer divider
    add_rect(slide, 0.55, 7.06, 12.23, 0.012, fill_color=C_BORDER)
    add_textbox(
        slide, 0.55, 7.13, 8.5, 0.24,
        "Vitara — Request Tracker   |   Team Lead & Project Reviewer Walkthrough",
        font_size=8.2, color=C_INK_MUTED
    )
    add_pill(
        slide, 12.02, 7.12, 0.76, 0.24, f"{slide_num} / {total_slides}",
        fill_color=C_ACCENT_SOFT, text_color=C_ACCENT_TEXT,
        border_color=C_ACCENT_BORDER, border_pt=0.6, font_size=8.0
    )


# ---------------------------------------------------------------------------
# Slide Builders
# ---------------------------------------------------------------------------
def build_slide_1(prs: Presentation, assets_dir: Path) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide, C_DARK_BG)

    # Left vertical Treesyt emerald bar + subtle background card accents
    add_rect(slide, 0, 0, 0.14, SLIDE_H, fill_color=C_EMERALD_DARK)
    add_rect(slide, 0.14, 0, SLIDE_W - 0.14, 0.05, fill_color=C_EMERALD_DARK)
    add_rect(slide, 7.45, 0.55, 5.45, 5.65, fill_color=RGBColor(0x0F, 0x16, 0x24), border_color=C_DARK_BORDER, border_pt=0.75, rounded=True, radius=0.04)

    # Logo + Pill badge
    logo_path = assets_dir / "brand-logo.png"
    if logo_path.exists():
        add_fitted_image(slide, logo_path, 0.75, 1.05, 0.76, 0.76)
    add_pill(
        slide, 1.68, 1.24, 3.65, 0.34,
        "PROJECT WALKTHROUGH  ·  TEAM LEADS & REVIEWERS",
        fill_color=RGBColor(0x10, 0x2E, 0x24),
        text_color=C_EMERALD_LIGHT_TXT,
        border_color=RGBColor(0x1A, 0xB3, 0x73),
        border_pt=0.75, font_size=7.6
    )

    # Title & Subtitle
    add_textbox(
        slide, 0.75, 2.08, 6.35, 1.25,
        "Vitara —\nRequest Tracker",
        font_size=40, color=C_WHITE, bold=True, line_spacing=1.06
    )
    add_textbox(
        slide, 0.75, 3.55, 6.25, 0.75,
        "Honest Request Tracking & Timing Accountability\nAcross Every Department",
        font_size=16, color=C_DARK_SUB, line_spacing=1.22
    )
    add_textbox(
        slide, 0.75, 4.42, 6.15, 0.85,
        "Built with Next.js 15, React 19, Neon PostgreSQL, and Gemini AI to end manual "
        "status chasing — visibly separating provisional estimates from real delivery commitments.",
        font_size=11.0, color=C_DARK_MUTED, line_spacing=1.32
    )

    # Divider & presenter metadata
    add_rect(slide, 0.75, 5.45, 2.4, 0.04, fill_color=C_EMERALD_DARK)
    add_textbox(
        slide, 0.75, 5.62, 5.8, 0.32,
        "Product & Engineering Team   ·   PRD §1–§9 Review   ·   Schema v18",
        font_size=9.5, color=C_EMERALD_LIGHT_TXT, bold=True
    )

    # Right column: 3 Core PRD Questions
    add_textbox(
        slide, 7.80, 0.90, 4.75, 0.28,
        "EVERY REQUESTER ANSWERS 3 QUESTIONS",
        font_size=9.0, color=C_EMERALD_LIGHT_TXT, bold=True
    )
    add_textbox(
        slide, 7.80, 1.15, 4.75, 0.26,
        "Without chasing the Product Team for manual updates",
        font_size=10.0, color=C_DARK_MUTED
    )

    questions = [
        ("01", "Was my request logged?",
         "Instant unique team-prefixed ID (O1, L4, F2) with a permanent, searchable record and file attachments."),
        ("02", "What is happening with it?",
         "One of 8 clear lifecycle statuses, owner updates, and mandatory audit explanations on every change."),
        ("03", "When should I expect it — or the next decision?",
         "Honest timing states separate provisional estimates from commitments, with automatic review alerts."),
    ]
    qy = 1.62
    for num, qtitle, qdesc in questions:
        add_rect(
            slide, 7.78, qy, 4.78, 1.32,
            fill_color=C_DARK_CARD, border_color=C_DARK_BORDER, border_pt=0.9,
            rounded=True, radius=0.07
        )
        add_rect(slide, 7.78, qy + 0.20, 0.06, 0.92, fill_color=C_EMERALD_DARK)
        add_pill(
            slide, 8.00, qy + 0.22, 0.48, 0.30, num,
            fill_color=RGBColor(0x10, 0x2E, 0x24), text_color=C_EMERALD_LIGHT_TXT,
            border_color=C_EMERALD_DARK, border_pt=0.75, font_size=9.5,
            font_name=FONT_MONO, radius=0.25
        )
        add_textbox(
            slide, 8.60, qy + 0.20, 3.78, 0.34, qtitle,
            font_size=12.0, color=C_WHITE, bold=True
        )
        add_textbox(
            slide, 8.60, qy + 0.57, 3.75, 0.62, qdesc,
            font_size=9.3, color=C_DARK_MUTED, line_spacing=1.24
        )
        qy += 1.50

    # Bottom readiness strip
    add_rect(slide, 0.75, 6.42, 11.83, 0.012, fill_color=C_DARK_BORDER)
    readiness = [
        (0.75, 2.55, "PRD §1–§8 Covered"),
        (3.48, 3.85, "40/40 Unit & API Tests  +  Playwright E2E"),
        (7.51, 5.07, "Production Neon Postgres  +  Isolated Demo Sandbox"),
    ]
    for rx, rw, rlabel in readiness:
        add_pill(
            slide, rx, 6.60, rw, 0.38, rlabel,
            fill_color=C_DARK_CARD, text_color=C_DARK_SUB,
            border_color=C_DARK_BORDER, border_pt=0.75, font_size=8.8,
            bold=True, radius=0.35
        )

    set_notes(
        slide,
        "Welcome team leads and project reviewers! Today we're walking through Vitara — Request Tracker "
        "in about 10 minutes.\n"
        "- Purpose: Solve the status-chasing problem for cross-department requests, especially items "
        "not selected for the current quarter.\n"
        "- Core North Star (PRD §2): Every requester can answer three questions without pinging Product: "
        "Was it logged? What is happening? And when should I expect it — or the next decision?\n"
        "- Current State: Built end-to-end (Schema v18), passing 40/40 automated unit & API tests plus "
        "Playwright E2E, with production Neon Postgres and a zero-risk Demo Sandbox."
    )


def build_slide_2(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 2,
        "02 · Problem & Governance",
        "The Problem & 3-Role Access Governance",
        "Solves deferred-request blind spots while enforcing strict department boundaries and read-only safety for leads (PRD §1–§3)."
    )

    # Left column: The Problem Solved (PRD §1)
    lx, ly, lw, lh = 0.55, 1.32, 3.92, 5.56
    add_rect(slide, lx, ly, lw, lh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_rect(slide, lx, ly, lw, 0.44, fill_color=C_INK, border_color=None)
    add_textbox(
        slide, lx + 0.18, ly + 0.10, lw - 0.36, 0.25,
        "WHY WE BUILT IT  ·  PRD §1 PROBLEM",
        font_size=8.6, color=C_EMERALD_LIGHT_TXT, bold=True
    )

    pains = [
        ("01", "Outside-Quarter Blind Spots",
         "Requests deferred past the current quarter vanish from visibility, triggering repeated Slack & email follow-ups."),
        ("02", "Blurred Estimates vs. Commitments",
         "Static spreadsheets invent false delivery dates or hide shifts when urgent business priorities displace backlog work."),
        ("03", "Silent Drops & Audit Gaps",
         "Declined or withdrawn requests disappear without recorded reasons, causing teams to re-submit the same work."),
    ]
    py = ly + 0.68
    for num, ptitle, pdesc in pains:
        add_rect(slide, lx + 0.18, py, lw - 0.36, 1.06, fill_color=C_SUBTLE, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.06)
        add_pill(
            slide, lx + 0.30, py + 0.16, 0.36, 0.24, num,
            fill_color=C_WHITE, text_color=C_INK, border_color=C_BORDER_STRONG,
            border_pt=0.6, font_size=7.6, font_name=FONT_MONO, radius=0.25
        )
        add_textbox(
            slide, lx + 0.74, py + 0.14, lw - 0.98, 0.26, ptitle,
            font_size=10.2, color=C_INK, bold=True
        )
        add_textbox(
            slide, lx + 0.30, py + 0.46, lw - 0.60, 0.52, pdesc,
            font_size=8.7, color=C_INK_SEC, line_spacing=1.20
        )
        py += 1.22

    # Release Criterion callout at bottom of left column
    cy = ly + 4.38
    add_rect(slide, lx + 0.18, cy, lw - 0.36, 0.98, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.9, rounded=True, radius=0.06)
    add_textbox(
        slide, lx + 0.32, cy + 0.12, lw - 0.64, 0.22,
        "PRD RELEASE CRITERION",
        font_size=7.8, color=C_ACCENT_TEXT, bold=True
    )
    add_textbox(
        slide, lx + 0.32, cy + 0.35, lw - 0.64, 0.54,
        "Submit a request, find it later, understand its status & timing shifts, and withdraw it — without asking for a manual update.",
        font_size=8.8, color=C_ACCENT_TEXT, line_spacing=1.20
    )

    # Right area: 3 Role Governance Cards
    roles = [
        {
            "title": "Department\nRequesters",
            "accent": C_ACCENT,
            "badge_bg": C_ACCENT_SOFT,
            "badge_border": C_ACCENT_BORDER,
            "badge_text": C_ACCENT_TEXT,
            "scope_label": "OWN DEPARTMENT ONLY",
            "teams": "Ops · Logistics · Finance · BD · HR",
            "bullets": [
                ("Guided Intake:", "Submit Feature or 3-step Data Export requests with file attachments."),
                ("AI Assistant:", "Draft structured briefs via conversational Gemini intake."),
                ("Collaboration:", "Chat in @VitaraAI thread & toggle personal email alerts."),
                ("Self-Service Exit:", "Withdraw own open requests with retained audit history."),
            ],
            "footer": "Cannot see or edit other departments",
        },
        {
            "title": "Stakeholders /\nTeam Leads",
            "accent": C_SKY,
            "badge_bg": C_SKY_BG,
            "badge_border": C_SKY_BORDER,
            "badge_text": C_SKY,
            "scope_label": "ALL DEPARTMENTS · READ-ONLY",
            "teams": "Cross-Team Leadership Visibility",
            "bullets": [
                ("Full Visibility:", "Inspect all 8 request statuses across every department."),
                ("Clear Distinction:", "Separate Under review requests from Planned commitments."),
                ("Executive Insights:", "Review Timing Journey shifts, Dashboard & Weekly Digest."),
                ("Zero Write Risk:", "No mutate, admin, triage, or email-override controls."),
            ],
            "footer": "Read-only enforced server-side (HTTP 403)",
        },
        {
            "title": "Product Team\n(PMs & Admins)",
            "accent": C_VIOLET,
            "badge_bg": C_VIOLET_BG,
            "badge_border": C_VIOLET_BORDER,
            "badge_text": C_VIOLET,
            "scope_label": "ALL DEPARTMENTS · FULL TRIAGE",
            "teams": "PRODUCT_ADMIN_EMAILS Allowlist",
            "bullets": [
                ("Full Triage:", "Manage status, priority, dev stage & compliance screening."),
                ("Honest Timing:", "Enforce Next review dates & Committed-only rules."),
                ("Audit Discipline:", "Mandatory explanation reason on every material edit."),
                ("Governance:", "Manage users/roles, PRD §8 targets & Weekly Digests."),
            ],
            "footer": "Cannot submit requests on others' behalf",
        },
    ]

    rx_start = 4.68
    card_w = 2.57
    gap = 0.19
    for idx, role in enumerate(roles):
        rx = rx_start + idx * (card_w + gap)
        ry = 1.32
        rh = 5.56
        add_rect(slide, rx, ry, card_w, rh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
        add_rect(slide, rx, ry, card_w, 0.08, fill_color=role["accent"])

        add_textbox(
            slide, rx + 0.18, ry + 0.22, card_w - 0.36, 0.62,
            role["title"], font_size=14.0, color=C_INK, bold=True, line_spacing=1.08
        )
        add_pill(
            slide, rx + 0.18, ry + 0.90, card_w - 0.36, 0.28,
            role["scope_label"],
            fill_color=role["badge_bg"], text_color=role["badge_text"],
            border_color=role["badge_border"], border_pt=0.7, font_size=6.8
        )
        add_textbox(
            slide, rx + 0.18, ry + 1.26, card_w - 0.36, 0.24,
            role["teams"], font_size=8.2, color=C_INK_MUTED, italic=True
        )
        add_rect(slide, rx + 0.18, ry + 1.54, card_w - 0.36, 0.012, fill_color=C_BORDER)

        add_bullet_list(
            slide, rx + 0.18, ry + 1.68, card_w - 0.36, 3.15,
            role["bullets"],
            font_size=9.1, bullet_color=role["accent"],
            space_after=8.0, line_spacing=1.20
        )

        # Guardrail footer inside card
        add_rect(slide, rx + 0.14, ry + rh - 0.56, card_w - 0.28, 0.42, fill_color=C_SUBTLE, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.14)
        add_textbox(
            slide, rx + 0.20, ry + rh - 0.50, card_w - 0.40, 0.30,
            role["footer"], font_size=7.7, color=C_INK_SEC, bold=True,
            align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE, line_spacing=1.08
        )

    set_notes(
        slide,
        "Slide 2 explains the problem we set out to solve and who uses the tracker.\n"
        "- The biggest pain point in PRD §1 wasn't logging ideas — it was what happens when a request "
        "doesn't fit this quarter. Requesters lose visibility and end up chasing Product.\n"
        "- Notice our strict 3-role boundary enforced at the API layer:\n"
        "  1. Requesters see ONLY their own department — no accidental cross-team data exposure.\n"
        "  2. Team Leads / Stakeholders get full read-only cross-team visibility with zero write risk.\n"
        "  3. Product Managers triage and govern timing, and intentionally cannot submit fake requests "
        "on someone else's behalf."
    )


def build_slide_3(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 3,
        "03 · Lifecycle & Honest Timing",
        "Request Lifecycle & Honest Timing System",
        "Every PRD use case (UC1–UC4) is backed by server-enforced timing states, automatic staleness alerts, and immutable audit history."
    )

    # Top Band: 4-stage lifecycle flow
    add_textbox(
        slide, 0.55, 1.28, 8.0, 0.22,
        "END-TO-END REQUEST LIFECYCLE  (PRD §4 UC1–UC4 & §5.2)",
        font_size=8.3, color=C_INK_MUTED, bold=True
    )

    stages = [
        ("1. Submit & Log", "Feature / Data Export", C_ACCENT,
         "Guided modal or AI Assistant creates a unique ID (O1, L4) with timestamp & files.",
         "All departments"),
        ("2. Triage & Comply", "8 Clear Statuses", C_SKY,
         "PM sets status, priority, dev stage & compliance check. Declines record a reason.",
         "UC4 · Declined"),
        ("3. Honest Timing", "Review / Est. / Commit", C_INDIGO,
         "Sets next review cycle or timing window. Shifts link to displacing requests.",
         "UC1 & UC2 · Shifts"),
        ("4. Track & Close", "Notify & Audit", C_COMMITTED_TEXT,
         "In-app bell + requester-only email deep-links. Withdrawals keep full history.",
         "UC3 · Withdrawn"),
    ]
    sx = 0.55
    sw = 2.86
    sgap = 0.26
    sy = 1.54
    sh = 1.52
    for idx, (stitle, skind, scolor, sdesc, suc) in enumerate(stages):
        add_rect(slide, sx, sy, sw, sh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.06)
        add_rect(slide, sx, sy, sw, 0.07, fill_color=scolor)
        add_textbox(slide, sx + 0.16, sy + 0.15, sw - 0.32, 0.26, stitle, font_size=11.0, color=C_INK, bold=True)
        add_textbox(slide, sx + 0.16, sy + 0.40, sw - 0.32, 0.20, skind, font_size=8.2, color=scolor, bold=True)
        add_textbox(slide, sx + 0.16, sy + 0.63, sw - 0.32, 0.50, sdesc, font_size=8.3, color=C_INK_SEC, line_spacing=1.18)
        add_pill(
            slide, sx + 0.16, sy + 1.18, 1.32, 0.23, suc,
            fill_color=C_SUBTLE, text_color=C_INK_SEC, border_color=C_BORDER,
            border_pt=0.5, font_size=7.0, radius=0.35
        )
        if idx < len(stages) - 1:
            arr = slide.shapes.add_shape(
                MSO_SHAPE.RIGHT_ARROW,
                Inches(sx + sw + 0.05), Inches(sy + sh / 2 - 0.11),
                Inches(0.16), Inches(0.22)
            )
            arr.fill.solid()
            arr.fill.fore_color.rgb = C_BORDER_STRONG
            arr.line.fill.background()
            disable_shadow(arr)
        sx += sw + sgap

    # Bottom Left: 4 Honest Timing States card
    blx, bly, blw, blh = 0.55, 3.28, 6.45, 3.60
    add_rect(slide, blx, bly, blw, blh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_textbox(slide, blx + 0.22, bly + 0.16, blw - 0.44, 0.26, "Four Honest Timing States (PRD §5.3)", font_size=12.5, color=C_INK, bold=True)
    add_textbox(slide, blx + 0.22, bly + 0.41, blw - 0.44, 0.22, "Visual styling intentionally separates provisional windows from firm commitments.", font_size=8.7, color=C_INK_MUTED)

    timing_rows = [
        (
            "Not estimated", C_SUBTLE, C_INK_SEC, C_BORDER_STRONG, None,
            "Too early to estimate delivery",
            "Requires an explicit Next review date or cycle (e.g. January planning cycle) on every open request."
        ),
        (
            "Estimate  Q1 2027", C_EST_BG, C_EST_TEXT, C_EST_BORDER, "dash",
            "Provisional delivery window (dashed border)",
            "Visibly tentative — communicates that priorities may shift the window as urgent work arrives."
        ),
        (
            "✓  Committed  18 Jan", C_COMMITTED_BG, C_COMMITTED_TEXT, C_COMMITTED_BORDER, None,
            "Firm delivery commitment (solid emerald)",
            "Enforced server-side strictly for Planned or In progress requests — never allowed on Backlog."
        ),
        (
            "Delivered", C_ACCENT_SOFT, C_ACCENT_TEXT, C_ACCENT_BORDER, None,
            "Completed & live in production",
            "Calm terminal state for Done / Live requests; no further staleness alerts or chasing required."
        ),
    ]
    ty = bly + 0.72
    for pill_txt, pfill, ptxt, pbrd, pdash, rtitle, rdesc in timing_rows:
        add_rect(slide, blx + 0.18, ty, blw - 0.36, 0.64, fill_color=C_CANVAS, border_color=C_BORDER, border_pt=0.55, rounded=True, radius=0.10)
        add_pill(
            slide, blx + 0.28, ty + 0.15, 1.88, 0.33, pill_txt,
            fill_color=pfill, text_color=ptxt, border_color=pbrd,
            border_pt=1.25 if pdash else 1.0, font_size=8.1, dash=pdash, radius=0.45
        )
        add_textbox(slide, blx + 2.30, ty + 0.08, blw - 2.60, 0.22, rtitle, font_size=9.2, color=C_INK, bold=True)
        add_textbox(slide, blx + 2.30, ty + 0.29, blw - 2.60, 0.30, rdesc, font_size=7.9, color=C_INK_SEC, line_spacing=1.14)
        ty += 0.70

    # Bottom Right: Accountability Guardrails card
    brx, bry, brw, brh = 7.20, 3.28, 5.58, 3.60
    add_rect(slide, brx, bry, brw, brh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_textbox(slide, brx + 0.22, bry + 0.16, brw - 0.44, 0.26, "Built-In Accountability Guardrails", font_size=12.5, color=C_INK, bold=True)
    add_textbox(slide, brx + 0.22, bry + 0.41, brw - 0.44, 0.22, "Automated safeguards prevent silent slippage or invented timelines.", font_size=8.7, color=C_INK_MUTED)

    guardrails = [
        (
            C_AMBER_BG, C_AMBER_BORDER, C_AMBER_TEXT,
            "AUTOMATIC  ·  NEEDS UPDATE FLAGGING",
            "rules.ts · computeNeedsUpdate()",
            "Open requests missing a review date, or whose review / estimate / committed date has passed, automatically surface an amber Needs update badge & filter."
        ),
        (
            C_EST_BG, C_INDIGO, C_EST_TEXT,
            "UC2  ·  TIMING JOURNEY & DISPLACEMENT",
            "timingJourney.ts · displacedById",
            "Visual timeline tracks every estimate shift, commitment upgrade, and explicit displacement link — e.g. showing O9 shifted because O6 took sprint priority."
        ),
        (
            C_ACCENT_SOFT, C_ACCENT, C_ACCENT_TEXT,
            "PRD §5.4  ·  IMMUTABLE AUDIT HISTORY",
            "request_updates · Mandatory Reason",
            "Every material edit records timestamp, editor name, role, before → after diff, and a required explanation — shown default-open in Request Detail."
        ),
    ]
    gy = bry + 0.72
    for gbg, gbar, gtxt, gtitle, gcode, gdesc in guardrails:
        add_rect(slide, brx + 0.18, gy, brw - 0.36, 0.86, fill_color=gbg, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.07)
        add_rect(slide, brx + 0.18, gy, 0.08, 0.86, fill_color=gbar)
        add_textbox(slide, brx + 0.36, gy + 0.10, 3.25, 0.20, gtitle, font_size=7.9, color=gtxt, bold=True)
        add_textbox(slide, brx + 3.45, gy + 0.11, 1.85, 0.18, gcode, font_size=6.8, color=C_INK_MUTED, font_name=FONT_MONO, align=PP_ALIGN.RIGHT)
        add_textbox(slide, brx + 0.36, gy + 0.33, brw - 0.66, 0.45, gdesc, font_size=8.2, color=C_INK_SEC, line_spacing=1.18)
        gy += 0.94

    set_notes(
        slide,
        "Slide 3 covers the signature differentiator of Vitara Request Tracker: Honest Timing.\n"
        "- Top flow maps directly to PRD UC1–UC4: deferred backlog (UC1), priority shift with displacement "
        "link (UC2), requester withdrawal retaining history (UC3), and compliance decline with reason (UC4).\n"
        "- Bottom-left shows the exact 4 badge styles users see in the app. Notice Estimate uses a dashed "
        "indigo border so it can NEVER be confused with a solid emerald Committed date — and the server "
        "rejects Committed timing unless status is Planned or In progress.\n"
        "- Bottom-right highlights the three automated guardrails that keep the board trustworthy without "
        "manual policing: amber Needs update flags, the Timing Journey Strip, and immutable audit history."
    )


def build_slide_4(prs: Presentation, assets_dir: Path) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 4,
        "04 · Live Product Walkthrough",
        "Workspace Views, AI Intake & @VitaraAI Group Chat",
        "Real screenshots captured directly from the isolated Demo Mode workspace in crisp Treesyt light theme."
    )

    panels = [
        {
            "num": "01",
            "title": "Board, List & Timeline Views",
            "tag": "DEFAULT WORKSPACE",
            "img": assets_dir / "board-view.png",
            "bullets": [
                ("6-Column Board:", "Opens straight to chronological columns with List & Timeline tabs."),
                ("Zero Ambiguity:", "Explicit Under review / Planned pills & Honest Timing badges on every card."),
                ("Fast Discovery:", "Instant search, dept & Needs update filters + Voiceover Quick Tour."),
            ],
        },
        {
            "num": "02",
            "title": "Request Detail & @VitaraAI Chat",
            "tag": "TRIPARTITE COLLABORATION",
            "img": assets_dir / "detail-chat.png",
            "bullets": [
                ("3-Way Thread:", "Requester + Product/Engineering + grounded @VitaraAI participant."),
                ("Structured Context:", "@ mention picker, file attachments & open follow-up tracking."),
                ("Timing Guardrail:", "AI quotes exact status & timing — never invents or promises ETAs."),
            ],
        },
        {
            "num": "03",
            "title": "Insights Dashboard & AI Intake",
            "tag": "METRICS & DIGEST",
            "img": assets_dir / "insights-dashboard.png",
            "bullets": [
                ("Role-Scoped KPIs:", "Timing Coverage, Reason Coverage, shifts & upcoming reviews."),
                ("AI Feature Intake:", "Gemini 3.5 Flash-Lite checks duplicates & drafts Problem / Goal briefs."),
                ("Weekly Digest:", "1-click copy, Markdown export, or Slack/Teams webhook post."),
            ],
        },
    ]

    pw = 3.92
    pgap = 0.235
    py = 1.32
    ph = 5.56
    for idx, p in enumerate(panels):
        px = 0.55 + idx * (pw + pgap)
        add_rect(slide, px, py, pw, ph, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)

        # Screenshot frame (exact 16:10 box inside card)
        img_box_x = px + 0.12
        img_box_y = py + 0.12
        img_box_w = pw - 0.24
        img_box_h = 2.30
        if p["img"].exists():
            add_fitted_image(
                slide, p["img"],
                img_box_x, img_box_y, img_box_w, img_box_h,
                border_color=C_BORDER_STRONG, border_pt=0.85, bg_color=C_SUBTLE
            )
        else:
            add_rect(slide, img_box_x, img_box_y, img_box_w, img_box_h, fill_color=C_SUBTLE, border_color=C_BORDER_STRONG)
            add_textbox(slide, img_box_x, img_box_y + 0.95, img_box_w, 0.35, "Screenshot missing", font_size=10, color=C_INK_MUTED, align=PP_ALIGN.CENTER)

        # Badge + tag row
        add_pill(
            slide, px + 0.18, py + 2.58, 0.42, 0.25, p["num"],
            fill_color=C_ACCENT, text_color=C_WHITE, font_size=8.2,
            font_name=FONT_MONO, radius=0.30
        )
        add_textbox(
            slide, px + 0.68, py + 2.61, pw - 0.86, 0.22, p["tag"],
            font_size=7.4, color=C_ACCENT_TEXT, bold=True
        )

        # Panel title
        add_textbox(
            slide, px + 0.18, py + 2.91, pw - 0.36, 0.32, p["title"],
            font_size=12.2, color=C_INK, bold=True
        )
        add_rect(slide, px + 0.18, py + 3.26, pw - 0.36, 0.012, fill_color=C_BORDER)

        # Bullets
        add_bullet_list(
            slide, px + 0.18, py + 3.40, pw - 0.36, 1.98,
            p["bullets"],
            font_size=9.1, bullet_color=C_ACCENT,
            space_after=8.0, line_spacing=1.22
        )

    set_notes(
        slide,
        "Slide 4 shows real live captures straight from the Demo Mode workspace (zero mockups).\n"
        "- Left: The default Board view makes status crystal clear at a glance. Requesters see 6 "
        "chronological columns, while Product sees full triage lanes plus closed requests.\n"
        "- Center: Opening any request (here O9, which was displaced by O6) shows the Group Chat tab "
        "where Requesters, Product/Engineering, and @VitaraAI collaborate. AI responses are strictly "
        "grounded in the database record and NEVER invent dates.\n"
        "- Right: The Insights Dashboard tracks PRD §8 targets, schedule shifts, and upcoming reviews, "
        "paired with the Gemini-powered AI Feature Intake and 1-click Weekly Update Digest."
    )


def build_slide_5(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 5,
        "05 · Architecture & Security",
        "Technical Architecture, Security & Failover Resilience",
        "Zero single-point-of-failure design across database isolation, SSO access control, AI inference, and email delivery."
    )

    # Left area: 4-Layer System Architecture Diagram
    ax, aw = 0.55, 7.72
    add_textbox(slide, ax, 1.28, aw, 0.22, "4-LAYER SYSTEM ARCHITECTURE", font_size=8.3, color=C_INK_MUTED, bold=True)

    layers = [
        (
            "LAYER 1", "Web UI & Interactive Experience", C_ACCENT, C_ACCENT_SOFT, C_ACCENT_BORDER,
            [
                ("Next.js 15 + React 19", "App Router, RSC shell, light/dark Treesyt theme"),
                ("TypeScript + Tailwind 4", "Strict typing, responsive Board / List / Timeline / Dashboard"),
                ("Interactive Quick Tour", "Role-specific walkthrough with AI voiceover narration"),
            ],
            1.14
        ),
        (
            "LAYER 2", "Validated API Surface  (24 Route Handlers · src/app/api/*)", C_SKY, C_SKY_BG, C_SKY_BORDER,
            [
                ("Zod Input Schemas", "Strict payload validation on every write endpoint"),
                ("Server Policy Checks", "Role, dept scope & Committed-only timing rules"),
                ("Hardening Layer", "Rate limiting, security headers & audit logging"),
            ],
            1.14
        ),
        (
            "LAYER 3", "Hybrid Data Layer  (Schema v18 · dbClient.ts)", C_VIOLET, C_VIOLET_BG, C_VIOLET_BORDER,
            [
                ("Neon PostgreSQL (pg)", "Production DB with DB-backed attachments"),
                ("SQLite Demo Sandbox", "Isolated node:sqlite DB per demo environment"),
                ("One-Shot Migration", "Automated SQLite → Postgres cutover script"),
            ],
            1.14
        ),
    ]

    ly = 1.54
    for ltag, ltitle, lcol, lbg, lbrd, boxes, lh in layers:
        add_rect(slide, ax, ly, aw, lh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
        add_rect(slide, ax, ly, 0.10, lh, fill_color=lcol)
        add_pill(
            slide, ax + 0.22, ly + 0.11, 0.78, 0.22, ltag,
            fill_color=lbg, text_color=lcol, border_color=lbrd,
            border_pt=0.6, font_size=6.8, font_name=FONT_MONO, radius=0.30
        )
        add_textbox(slide, ax + 1.10, ly + 0.10, aw - 1.30, 0.24, ltitle, font_size=9.5, color=C_INK, bold=True)

        bw = 2.32
        bgap = 0.16
        bx0 = ax + 0.22
        for bi, (bt, bd) in enumerate(boxes):
            bx = bx0 + bi * (bw + bgap)
            add_rect(slide, bx, ly + 0.41, bw, 0.61, fill_color=C_CANVAS, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.08)
            add_textbox(slide, bx + 0.11, ly + 0.48, bw - 0.22, 0.22, bt, font_size=8.6, color=C_INK, bold=True)
            add_textbox(slide, bx + 0.11, ly + 0.69, bw - 0.22, 0.28, bd, font_size=7.4, color=C_INK_SEC, line_spacing=1.12)

        # Down connector arrow
        arr = slide.shapes.add_shape(
            MSO_SHAPE.DOWN_ARROW,
            Inches(ax + aw / 2 - 0.11), Inches(ly + lh + 0.03),
            Inches(0.22), Inches(0.14)
        )
        arr.fill.solid()
        arr.fill.fore_color.rgb = C_BORDER_STRONG
        arr.line.fill.background()
        disable_shadow(arr)
        ly += lh + 0.20

    # Layer 4: Multi-Provider Failover Pipelines
    l4h = 1.30
    add_rect(slide, ax, ly, aw, l4h, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
    add_rect(slide, ax, ly, 0.10, l4h, fill_color=C_INDIGO)
    add_pill(
        slide, ax + 0.22, ly + 0.11, 0.78, 0.22, "LAYER 4",
        fill_color=C_EST_BG, text_color=C_INDIGO, border_color=C_EST_BORDER,
        border_pt=0.6, font_size=6.8, font_name=FONT_MONO, radius=0.30
    )
    add_textbox(slide, ax + 1.10, ly + 0.10, aw - 1.30, 0.24, "Multi-Provider Integrations  (Automatic Failover)", font_size=9.5, color=C_INK, bold=True)

    # AI Pipeline bar
    add_rect(slide, ax + 0.22, ly + 0.42, aw - 0.40, 0.36, fill_color=C_EST_BG, border_color=C_EST_BORDER, border_pt=0.7, rounded=True, radius=0.14)
    add_textbox(
        slide, ax + 0.34, ly + 0.48, 1.45, 0.24, "AI ENGINE (llm.ts)",
        font_size=7.4, color=C_EST_TEXT, bold=True, font_name=FONT_MONO, valign=MSO_ANCHOR.MIDDLE
    )
    add_textbox(
        slide, ax + 1.78, ly + 0.48, aw - 2.08, 0.24,
        "Gemini 3.5 Flash-Lite  →  Neon AI Gateway  →  OpenRouter  →  OpenAI  →  Offline Fallback",
        font_size=7.9, color=C_INK, bold=True, valign=MSO_ANCHOR.MIDDLE
    )

    # Email & Webhook Pipeline bar
    add_rect(slide, ax + 0.22, ly + 0.85, aw - 0.40, 0.36, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.7, rounded=True, radius=0.14)
    add_textbox(
        slide, ax + 0.34, ly + 0.91, 1.45, 0.24, "ALERTS & EMAIL",
        font_size=7.4, color=C_ACCENT_TEXT, bold=True, font_name=FONT_MONO, valign=MSO_ANCHOR.MIDDLE
    )
    add_textbox(
        slide, ax + 1.78, ly + 0.91, aw - 2.08, 0.24,
        "In-App Bell  +  Brevo  →  Resend  →  Gmail SMTP  (Requesters Only)  +  Slack/Teams Webhook",
        font_size=7.9, color=C_INK, bold=True, valign=MSO_ANCHOR.MIDDLE
    )

    # Right Column: Security & Operational Guarantees
    sx, sy, sw, sh = 8.50, 1.32, 4.28, 5.56
    add_rect(slide, sx, sy, sw, sh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_rect(slide, sx, sy, sw, 0.46, fill_color=C_INK)
    add_textbox(
        slide, sx + 0.20, sy + 0.12, sw - 0.40, 0.24,
        "SECURITY & OPERATIONAL GUARANTEES",
        font_size=8.4, color=C_EMERALD_LIGHT_TXT, bold=True
    )

    guarantees = [
        ("Domain-Locked Google SSO",
         "Strictly restricted to @vitara.ag via ALLOWED_EMAIL_DOMAIN. Saved roles & departments persist across logins."),
        ("Safe Deep-Link Preservation",
         "Clicking 'View request <ID>' in email survives OAuth via httpOnly cl_oauth_next cookie (open-redirect validated)."),
        ("Zero-Risk Demo Isolation",
         "Separate SQLite database & uploads-demo/ folder. Demo sessions cannot mutate prod, send emails, or trigger webhooks."),
        ("Requester-Only Email Policy",
         "Requesters control a persistent On/Off toggle + 1-click test email. Product & Stakeholders are never emailed."),
        ("Cloud Deployment Ready",
         "Railpack Node 22 on Railway with Neon Postgres or persistent /data volume — zero native SQLite addon setup."),
    ]
    gy = sy + 0.64
    for gi, (gtitle, gdesc) in enumerate(guarantees):
        add_pill(
            slide, sx + 0.20, gy + 0.04, 0.28, 0.24, str(gi + 1),
            fill_color=C_ACCENT_SOFT, text_color=C_ACCENT_TEXT,
            border_color=C_ACCENT_BORDER, border_pt=0.6,
            font_size=7.8, font_name=FONT_MONO, radius=0.30
        )
        add_textbox(slide, sx + 0.58, gy, sw - 0.78, 0.24, gtitle, font_size=9.7, color=C_INK, bold=True)
        add_textbox(slide, sx + 0.58, gy + 0.24, sw - 0.78, 0.52, gdesc, font_size=8.2, color=C_INK_SEC, line_spacing=1.18)
        if gi < len(guarantees) - 1:
            add_rect(slide, sx + 0.20, gy + 0.84, sw - 0.40, 0.010, fill_color=C_BORDER)
        gy += 0.96

    set_notes(
        slide,
        "Slide 5 addresses engineering quality, security, and operational resilience for reviewers.\n"
        "- Architecture: Clean 4-layer Next.js 15 app with 24 Zod-validated API routes and server-side "
        "enforcement of role, department, and timing rules.\n"
        "- Data Layer: Hybrid Neon PostgreSQL in production with an isolated SQLite Demo Sandbox (Schema v18) "
        "so anyone can test workflows safely without touching real data.\n"
        "- Resilience: Both AI (Gemini 3.5 Flash-Lite -> Neon AI Gateway -> OpenRouter -> OpenAI -> offline) "
        "and Email (Brevo -> Resend -> Gmail SMTP) fail over automatically if a provider is unavailable.\n"
        "- Security: Domain-locked @vitara.ag Google SSO, open-redirect-safe deep-links, and requester-only emails."
    )


def build_slide_6(prs: Presentation) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_content_chrome(
        slide, 6,
        "06 · Metrics, QA & Sign-Off",
        "Success Metrics, Quality Proof & Reviewer Sign-Off",
        "Live PRD §8 targets are persisted inside the Insights Dashboard; four PRD §9 decisions remain to kick off pilot rollout."
    )

    # Top KPI Strip (4 tiles)
    kpis = [
        ("95%", "Timing Coverage Target", "Open requests with estimate or review date", C_ACCENT),
        ("100%", "Audit Reason Coverage", "Every material change carries explanation", C_INDIGO),
        ("≤ 5 days", "Median Triage Target", "Submission to first PM review decision", C_SKY),
        ("40 / 40", "Automated Tests Passing", "8 unit/API suites + Playwright E2E + TS", C_COMMITTED_TEXT),
    ]
    kx = 0.55
    kw = 2.88
    kgap = 0.236
    ky = 1.32
    kh = 1.28
    for val, label, sub, col in kpis:
        add_rect(slide, kx, ky, kw, kh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.05)
        add_rect(slide, kx, ky, kw, 0.06, fill_color=col)
        add_textbox(slide, kx + 0.20, ky + 0.18, kw - 0.40, 0.46, val, font_size=26, color=col, bold=True, line_spacing=1.0)
        add_textbox(slide, kx + 0.20, ky + 0.68, kw - 0.40, 0.24, label, font_size=9.5, color=C_INK, bold=True)
        add_textbox(slide, kx + 0.20, ky + 0.92, kw - 0.40, 0.28, sub, font_size=7.9, color=C_INK_MUTED, line_spacing=1.12)
        kx += kw + kgap

    # Bottom Left: Verification & Launch Readiness
    blx, bly, blw, blh = 0.55, 2.84, 5.95, 4.04
    add_rect(slide, blx, bly, blw, blh, fill_color=C_WHITE, border_color=C_BORDER, border_pt=0.9, rounded=True, radius=0.04)
    add_rect(slide, blx, bly, blw, 0.46, fill_color=C_SUBTLE, border_color=C_BORDER, border_pt=0.5)
    add_textbox(
        slide, blx + 0.22, bly + 0.12, blw - 0.44, 0.24,
        "VERIFICATION & LAUNCH READINESS",
        font_size=8.6, color=C_INK, bold=True
    )

    checks = [
        ("PASS", "npm run typecheck",
         "Strict TypeScript check (tsc --noEmit) cleanly passes across UI, API, and DB layers."),
        ("40/40", "npm test  (8 Suites · ~1.5s)",
         "Covers honest timing rules, timing journey shifts, role permissions, markdown, digest/analytics, auth/DB isolation & HTTP API routes."),
        ("E2E", "npm run test:e2e  (Playwright)",
         "Verifies full Demo Mode flows: submission, Data Export, triage, withdrawal, audit trail & role boundaries."),
        ("LIVE", "PRD §8 Targets & Weekly Digest",
         "Editable launch baselines persisted via /api/analytics/targets + 1-click copy / Markdown / webhook digest."),
    ]
    cy = bly + 0.66
    for badge, title, desc in checks:
        add_pill(
            slide, blx + 0.22, cy + 0.04, 0.68, 0.26, badge,
            fill_color=C_COMMITTED_BG, text_color=C_COMMITTED_TEXT,
            border_color=C_ACCENT_BORDER, border_pt=0.65,
            font_size=7.4, font_name=FONT_MONO, radius=0.30
        )
        add_textbox(slide, blx + 1.02, cy, blw - 1.24, 0.24, title, font_size=9.5, color=C_INK, bold=True, font_name=FONT_MONO)
        add_textbox(slide, blx + 1.02, cy + 0.25, blw - 1.24, 0.44, desc, font_size=8.2, color=C_INK_SEC, line_spacing=1.16)
        if badge != "LIVE":
            add_rect(slide, blx + 0.22, cy + 0.72, blw - 0.44, 0.010, fill_color=C_BORDER)
        cy += 0.82

    # Bottom Right: PRD §9 Reviewer Sign-Off Checklist
    brx, bry, brw, brh = 6.75, 2.84, 6.03, 4.04
    add_rect(slide, brx, bry, brw, brh, fill_color=C_WHITE, border_color=C_ACCENT_BORDER, border_pt=1.0, rounded=True, radius=0.04)
    add_rect(slide, brx, bry, brw, 0.46, fill_color=C_ACCENT_SOFT, border_color=C_ACCENT_BORDER, border_pt=0.5)
    add_textbox(
        slide, brx + 0.22, bry + 0.12, brw - 0.44, 0.24,
        "PRD §9  ·  DECISIONS FOR REVIEWER SIGN-OFF",
        font_size=8.6, color=C_ACCENT_TEXT, bold=True
    )

    decisions = [
        ("1", "Review & Update Cadence",
         "Confirm sustainable weekly or bi-weekly Product Team cadence to resolve amber Needs update items."),
        ("2", "Compliance Screening Handoff",
         "Finalize approval owners and turnaround rules for 3-step Data Export requests."),
        ("3", "Pre-Launch Follow-Up Baseline",
         "Record current weekly 'Where is my request?' ping count inside the Insights Dashboard."),
        ("4", "Department Pilot Rollout",
         "Confirm initial @vitara.ag leads for pilot onboarding and share the Voiceover Quick Tour."),
    ]
    dy = bry + 0.66
    for num, dtitle, ddesc in decisions:
        add_rect(slide, brx + 0.20, dy, brw - 0.40, 0.68, fill_color=C_CANVAS, border_color=C_BORDER, border_pt=0.6, rounded=True, radius=0.08)
        add_pill(
            slide, brx + 0.34, dy + 0.19, 0.30, 0.30, num,
            fill_color=C_ACCENT, text_color=C_WHITE,
            font_size=9.0, font_name=FONT_MONO, radius=0.45
        )
        add_textbox(slide, brx + 0.78, dy + 0.09, brw - 1.14, 0.22, dtitle, font_size=9.8, color=C_INK, bold=True)
        add_textbox(slide, brx + 0.78, dy + 0.32, brw - 1.14, 0.30, ddesc, font_size=8.2, color=C_INK_SEC, line_spacing=1.14)
        dy += 0.79

    set_notes(
        slide,
        "Slide 6 closes with launch readiness proof and the concrete decisions we need from reviewers today.\n"
        "- The top strip reflects the live PRD §8 targets editable in the Insights Dashboard — 95% timing "
        "coverage, 100% reason coverage, ≤5 day median triage — plus our 40/40 automated test pass.\n"
        "- On the left: QA & deployment readiness (strict TS, 8 test suites in ~1.5s, Playwright E2E, "
        "and Railway + Neon Postgres ready).\n"
        "- On the right: Let's align on the 4 PRD §9 sign-off items: update cadence, compliance handoff, "
        "recording the baseline follow-up count, and selecting pilot department leads. Thank you — questions?"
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
        notes = ""
        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame.text.strip()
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
                # Estimate required height conservatively (only flag large overflows)
                eff_w = max(w - (tf.margin_left.inches + tf.margin_right.inches), 0.25)
                est_h = 0.0
                for p in tf.paragraphs:
                    p_txt = "".join(r.text for r in p.runs)
                    max_pt = max((r.font.size.pt for r in p.runs if r.font.size), default=10.0)
                    avg_char_in = (max_pt * 0.50) / 72.0
                    chars_per_line = max(int(eff_w / avg_char_in), 1)
                    lines = 0
                    for seg in p_txt.split("\n"):
                        lines += max(1, math.ceil(len(seg) / chars_per_line))
                    line_h = (max_pt * 1.25) / 72.0
                    est_h += lines * line_h
                if est_h > h + 0.35 and h > 0.35:
                    snippet = txt.replace("\n", " ")[:48]
                    issues.append(
                        f"Slide {s_idx} shape {sh_idx} potential overflow: "
                        f"est_h={est_h:.2f}in vs box_h={h:.2f}in ('{snippet}...')"
                    )

    print(f"Verified {len(prs.slides)} slides, {w_in:.3f}\"x{h_in:.3f}\", {pic_count} embedded image(s).")
    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Vitara Request Tracker 6-slide walkthrough PPTX.")
    parser.add_argument("--assets", type=Path, default=DEFAULT_ASSETS_DIR)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT_PATH)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()

    prs = Presentation()
    prs.slide_width = Inches(SLIDE_W)
    prs.slide_height = Inches(SLIDE_H)

    build_slide_1(prs, args.assets)
    build_slide_2(prs)
    build_slide_3(prs)
    build_slide_4(prs, args.assets)
    build_slide_5(prs)
    build_slide_6(prs)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(args.out))
    print(f"Saved presentation to: {args.out}")

    if args.verify:
        issues = verify_pptx(args.out, expected_slides=6)
        if issues:
            print("VERIFICATION ISSUES FOUND:")
            for issue in issues:
                print("  -", issue)
            return 1
        print("VERIFICATION PASSED: Zero issues detected.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
