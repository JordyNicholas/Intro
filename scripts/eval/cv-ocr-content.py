"""Offline synthetic check; no Intro runtime or user documents. See CV_INCREMENTAL_READER.md."""

import json
import re
import subprocess
import time
import unicodedata
from dataclasses import dataclass

import pymupdf as pdf


@dataclass(frozen=True)
class Case:
    name: str
    lang: str
    raster: tuple[str, ...]
    native: tuple[str, ...]
    box: tuple[int, int, int, int]
    missing: str = ""
    overlap: bool = False


HEADER = ("Portfolio of Rowan Vale",)
CERT = ("Certificação em segurança de redes",)
ROLE = ("Experience at Northwind Lab", "Published monthly accessibility reports")
SMALL = (48, 104, 325, 152)
SCAN = (48, 64, 550, 704)
CASES = (
    Case("pt-certificate", "por", CERT, HEADER, SMALL, CERT[0]),
    Case("pt-badge", "por", ("Edição especial da primavera",), HEADER, SMALL),
    Case("en-partial-layer", "eng", ROLE, ROLE[:1], SCAN, ROLE[1], True),
    Case("en-complete-layer", "eng", ROLE, ROLE, SCAN, overlap=True),
    Case("en-scan-only", "eng", ("Coordinated quarterly release reviews",), (), SCAN,
         "Coordinated quarterly release reviews"),
    Case("en-over-budget", "eng", ("Managed scheduled data imports",), HEADER,
         (0, 0, 600, 800), "Managed scheduled data imports"),
    Case("en-text-only", "eng", (), HEADER, SCAN),
    Case("en-illustration", "eng", ("",), HEADER, SMALL),
)


def normalized(text):
    text = unicodedata.normalize("NFKC", text).casefold()
    return " ".join(re.findall(r"[^\W_]+", text))


def excerpt_found(needle, haystack):
    return f" {normalized(needle)} " in f" {normalized(haystack)} "


def make_page(document, case):
    page = document.new_page(width=600, height=800)
    box = pdf.Rect(case.box)
    if case.raster:
        with pdf.open() as source:
            raster = source.new_page(width=box.width, height=box.height)
            raster.draw_rect(raster.rect, color=(0.94, 0.94, 0.94),
                             fill=(0.99, 0.99, 0.99))
            for row, line in enumerate(case.raster):
                raster.insert_text((12, 26 + 25 * row), line, fontsize=14)
            if not any(case.raster):
                raster.draw_circle((38, 23), 12, fill=(0.2, 0.3, 0.5))
            page.insert_image(box, pixmap=raster.get_pixmap(matrix=pdf.Matrix(2, 2)))
    for row, line in enumerate(case.native):
        where = (box.x0 + 12, box.y0 + 26 + 25 * row) if case.overlap else (60, 40)
        page.insert_text(where, line, fontsize=14, render_mode=3 if case.overlap else 0)
    return page


def ocr(page, language, clip, dpi, mode):
    started = time.perf_counter()
    image = page.get_pixmap(clip=clip, dpi=dpi, colorspace=pdf.csGRAY)
    try:
        result = subprocess.run(
            ["tesseract", "stdin", "stdout", "-l", language, "--psm", str(mode)],
            input=image.tobytes("png"),
            capture_output=True,
            check=True,
            timeout=5,
        ).stdout.decode("utf-8")
    except subprocess.TimeoutExpired:
        return None, round((time.perf_counter() - started) * 1000)
    return result, round((time.perf_counter() - started) * 1000)


def compare(page, case):
    native = page.get_text()
    images = page.get_image_info()
    new_lines, presence, probe_ms = [], None, None
    if not images:
        status = "no-image"
    elif len(images) > 1:
        status = "over-budget"
    else:
        clip = pdf.Rect(images[0]["bbox"]) & page.rect
        if clip.is_empty or clip.width * clip.height > 350_000:
            status = "over-budget"
        else:
            found, probe_ms = ocr(page, case.lang, clip, 144, 11)
            if found is None:
                status = "timeout"
            else:
                lines = [line for line in found.splitlines() if len(normalized(line).split()) >= 2]
                presence = bool(lines)
                new_lines = [line for line in lines if not excerpt_found(line, native)]
                status = "review" if new_lines else "duplicate-only" if presence else "no-text"

    # Explicit selection is supplied by the fixture label, not predicted or observed from a person.
    # Blank-page arm shares full-page recovery with selection; no OCR is repeated for identical input.
    blank_routes = not native.strip()
    picked = bool(case.missing)
    selected_text, selected_ms = ocr(page, case.lang, None, 216, 6) if (
        picked or blank_routes
    ) else (None, None)
    def exact(raw):
        return bool(case.missing and raw and excerpt_found(case.missing, raw))

    return {
        "case": case.name,
        "needs_recovery": picked,
        "blank_routes": blank_routes,
        "blank_recovers_exact": blank_routes and exact(selected_text),
        "probe_status": status,
        "probe_detects_text": presence,
        "probe_recovers_exact": any(exact(line) for line in new_lines),
        "supplied_page": picked,
        "supplied_page_recovers_exact": picked and exact(selected_text),
        "probe_ms": probe_ms,
        "full_page_ms": selected_ms,
    }


def main():
    available = subprocess.run(
        ["tesseract", "--list-langs"], check=True, capture_output=True, text=True,
    ).stdout.splitlines()
    if not {"eng", "por"}.issubset(available):
        raise SystemExit("Tesseract must have both eng and por traineddata installed.")
    with pdf.open() as document:
        for case in CASES:
            make_page(document, case)
        rows = [compare(page, case) for page, case in zip(document, CASES, strict=True)]
    print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

