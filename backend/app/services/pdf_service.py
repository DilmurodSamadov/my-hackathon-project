from __future__ import annotations

import io
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from ..constants import format_uzs
from .qr_service import register_pdf_fonts


def export_report_pdf(report: dict[str, Any]) -> bytes:
    reg_font, bold_font = register_pdf_fonts()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=12 * mm,
        rightMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )

    title_style = ParagraphStyle(
        "TitleUZ",
        fontName=bold_font,
        fontSize=15,
        leading=19,
        textColor=colors.HexColor("#102A43"),
    )
    meta_style = ParagraphStyle(
        "MetaUZ",
        fontName=reg_font,
        fontSize=9,
        leading=13,
        textColor=colors.HexColor("#475467"),
    )
    warn_style = ParagraphStyle(
        "WarnUZ",
        fontName=bold_font,
        fontSize=9.5,
        leading=13,
        textColor=colors.HexColor("#B54708"),
    )
    cell_style = ParagraphStyle(
        "CellUZ",
        fontName=reg_font,
        fontSize=7.5,
        leading=10,
        textColor=colors.HexColor("#182230"),
    )
    head_style = ParagraphStyle(
        "HeadUZ",
        fontName=bold_font,
        fontSize=8,
        leading=10,
        textColor=colors.white,
    )

    story: list[Any] = [
        Paragraph(f"{report['organization']} — {report['title']}", title_style),
        Spacer(1, 3 * mm),
        Paragraph(
            f"Sessiya: <b>{report['session_name']}</b> ({report['session_state']}) &nbsp;|&nbsp; "
            f"Sana: {report['generated_at']} &nbsp;|&nbsp; Filtrlar: {report['filters']}",
            meta_style,
        ),
    ]

    if report["is_preliminary"]:
        story.append(Spacer(1, 2 * mm))
        story.append(Paragraph("Dastlabki natija — sessiya hali yopilmagan", warn_style))

    story.append(Spacer(1, 4 * mm))

    headers = [Paragraph(str(h), head_style) for h in report["headers"]]
    data = [headers]
    val_col_idx = next((i for i, h in enumerate(report["headers"]) if "so‘m" in h.lower()), None)
    for row in report["rows"]:
        formatted = []
        for idx, val in enumerate(row):
            if idx == val_col_idx and isinstance(val, (int, float)):
                formatted.append(Paragraph(f"{int(val):,}".replace(",", " "), cell_style))
            else:
                formatted.append(Paragraph(str(val if val is not None else ""), cell_style))
        data.append(formatted)

    avail_w = landscape(A4)[0] - 24 * mm
    col_count = max(len(report["headers"]), 1)
    col_widths = [avail_w / col_count] * col_count

    tbl = Table(data, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#102A43")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#D0D5DD")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(tbl)
    story.append(Spacer(1, 4 * mm))

    summary_txt = (
        f"Jami satrlar: {report['row_count']} | "
        f"Jami qoldiq qiymati: {format_uzs(report['total_residual_uzs'])}"
    )
    if report["unknown_residual_count"] > 0:
        summary_txt += f" | Qoldiq qiymati noma’lum: {report['unknown_residual_count']} ta"
    story.append(Paragraph(summary_txt, meta_style))

    doc.build(story)
    return buf.getvalue()
