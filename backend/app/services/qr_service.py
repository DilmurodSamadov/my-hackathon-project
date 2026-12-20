from __future__ import annotations

import io
import uuid
from dataclasses import dataclass
from pathlib import Path

import qrcode
from PIL import Image, ImageDraw, ImageFont
from qrcode.constants import ERROR_CORRECT_M
from reportlab.lib.pagesizes import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

from ..constants import DEMO_ORG_NAME
from ..database import FONTS_DIR

_FONTS_REGISTERED = False


def register_pdf_fonts() -> tuple[str, str]:
    global _FONTS_REGISTERED
    regular_name = "NotoSans"
    bold_name = "NotoSans-Bold"
    if not _FONTS_REGISTERED:
        reg_path = FONTS_DIR / "NotoSans-Regular.ttf"
        bold_path = FONTS_DIR / "NotoSans-Bold.ttf"
        if reg_path.exists() and bold_path.exists():
            pdfmetrics.registerFont(TTFont(regular_name, str(reg_path)))
            pdfmetrics.registerFont(TTFont(bold_name, str(bold_path)))
            _FONTS_REGISTERED = True
        else:
            return "Helvetica", "Helvetica-Bold"
    return regular_name, bold_name


def _load_pil_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    filename = "NotoSans-Bold.ttf" if bold else "NotoSans-Regular.ttf"
    path = FONTS_DIR / filename
    if path.exists():
        return ImageFont.truetype(str(path), size=size)
    return ImageFont.load_default()


def build_qr_payload(asset_id: str) -> str:
    return f"AG:{asset_id}"


def short_id(asset_id: str) -> str:
    return asset_id.split("-")[0].upper()


@dataclass
class ParsedCode:
    kind: str  # "qr_valid" | "qr_invalid_format" | "inventory_no" | "empty"
    normalized: str
    asset_uuid: str | None = None


def parse_raw_code(raw_code: str | None) -> ParsedCode:
    if raw_code is None:
        return ParsedCode(kind="empty", normalized="")
    cleaned = raw_code.strip()
    if not cleaned:
        return ParsedCode(kind="empty", normalized="")
    if cleaned.upper().startswith("AG:"):
        candidate = cleaned[3:].strip()
        try:
            parsed_uuid = str(uuid.UUID(candidate))
            return ParsedCode(
                kind="qr_valid",
                normalized=f"AG:{parsed_uuid}",
                asset_uuid=parsed_uuid,
            )
        except ValueError:
            return ParsedCode(kind="qr_invalid_format", normalized=cleaned.upper())
    return ParsedCode(kind="inventory_no", normalized=cleaned.upper())


def generate_qr_matrix_image(payload: str, box_size: int = 10, border: int = 4) -> Image.Image:
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_CORRECT_M,
        box_size=box_size,
        border=max(4, border),
    )
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    return img


def generate_qr_png_bytes(asset_id: str) -> bytes:
    """Faqat sof QR tasviri (oq fonda qora, kamida 4 modul oq chegara)."""
    payload = build_qr_payload(asset_id)
    img = generate_qr_matrix_image(payload, box_size=12, border=4)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def _truncate_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> str:
    if draw.textlength(text, font=font) <= max_width:
        return text
    ellipsis = "…"
    out = text
    while out and draw.textlength(out + ellipsis, font=font) > max_width:
        out = out[:-1]
    return (out + ellipsis) if out else ellipsis


def generate_label_png_bytes(
    asset_id: str,
    inventory_no: str,
    name: str,
    organization: str = DEMO_ORG_NAME,
) -> bytes:
    """Yorliq: tashkilot, nom, inventar raqami, QR va qisqa identifikator."""
    width, height = 760, 340
    canvas_img = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(canvas_img)

    # Outer subtle border
    draw.rectangle([2, 2, width - 3, height - 3], outline="#182230", width=3)

    payload = build_qr_payload(asset_id)
    qr_img = generate_qr_matrix_image(payload, box_size=8, border=4)
    qr_target = 280
    qr_img = qr_img.resize((qr_target, qr_target), Image.Resampling.NEAREST)
    canvas_img.paste(qr_img, (26, 30))

    text_x = 330
    max_w = width - text_x - 28
    font_org = _load_pil_font(20, bold=False)
    font_inv = _load_pil_font(38, bold=True)
    font_name = _load_pil_font(24, bold=True)
    font_meta = _load_pil_font(18, bold=False)
    font_code = _load_pil_font(16, bold=False)

    draw.text((text_x, 38), _truncate_text(draw, organization, font_org, max_w), fill="#475467", font=font_org)
    draw.line([text_x, 72, width - 28, 72], fill="#E4E7EC", width=2)
    draw.text((text_x, 90), _truncate_text(draw, inventory_no, font_inv, max_w), fill="#102A43", font=font_inv)
    draw.text((text_x, 152), _truncate_text(draw, name, font_name, max_w), fill="#182230", font=font_name)

    sid = short_id(asset_id)
    draw.text((text_x, 224), f"Qisqa ID: {sid}", fill="#475467", font=font_meta)
    draw.text((text_x, 256), _truncate_text(draw, payload, font_code, max_w), fill="#475467", font=font_code)
    draw.text((text_x, 286), "AssetGuard AI • Inventar yorlig‘i", fill="#667085", font=font_code)

    buf = io.BytesIO()
    canvas_img.save(buf, format="PNG")
    return buf.getvalue()


def generate_label_pdf_bytes(
    asset_id: str,
    inventory_no: str,
    name: str,
    organization: str = DEMO_ORG_NAME,
) -> bytes:
    """Chop etish uchun QR yorliq PDF (100x45 mm)."""
    reg_font, bold_font = register_pdf_fonts()
    page_w, page_h = 100 * mm, 45 * mm
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(page_w, page_h))

    c.setStrokeColorRGB(0.09, 0.13, 0.19)
    c.setLineWidth(1)
    c.rect(2 * mm, 2 * mm, page_w - 4 * mm, page_h - 4 * mm)

    payload = build_qr_payload(asset_id)
    qr_img = generate_qr_matrix_image(payload, box_size=10, border=4)
    qr_buf = io.BytesIO()
    qr_img.save(qr_buf, format="PNG")
    qr_buf.seek(0)
    c.drawImage(ImageReader(qr_buf), 4 * mm, 5 * mm, width=35 * mm, height=35 * mm, preserveAspectRatio=True)

    tx = 42 * mm
    c.setFont(reg_font, 8)
    c.setFillColorRGB(0.28, 0.33, 0.40)
    c.drawString(tx, 36 * mm, organization[:36])

    c.setStrokeColorRGB(0.89, 0.91, 0.93)
    c.setLineWidth(0.5)
    c.line(tx, 33.5 * mm, page_w - 4 * mm, 33.5 * mm)

    c.setFont(bold_font, 15)
    c.setFillColorRGB(0.06, 0.16, 0.26)
    c.drawString(tx, 26.5 * mm, inventory_no[:22])

    c.setFont(bold_font, 9.5)
    c.setFillColorRGB(0.09, 0.13, 0.19)
    short_name = name if len(name) <= 30 else name[:29] + "…"
    c.drawString(tx, 20 * mm, short_name)

    c.setFont(reg_font, 7.5)
    c.setFillColorRGB(0.28, 0.33, 0.40)
    c.drawString(tx, 13 * mm, f"Qisqa ID: {short_id(asset_id)}")
    c.setFont(reg_font, 6)
    c.drawString(tx, 8.5 * mm, payload)
    c.drawString(tx, 5 * mm, "AssetGuard AI")

    c.showPage()
    c.save()
    return buf.getvalue()


def save_demo_qr_files(target_dir: Path, asset_id: str, inventory_no: str, name: str, organization: str = DEMO_ORG_NAME) -> tuple[Path, Path]:
    target_dir.mkdir(parents=True, exist_ok=True)
    qr_path = target_dir / f"{inventory_no}.png"
    label_path = target_dir / f"{inventory_no}_label.png"
    qr_path.write_bytes(generate_qr_png_bytes(asset_id))
    label_path.write_bytes(generate_label_png_bytes(asset_id, inventory_no, name, organization))
    return qr_path, label_path
