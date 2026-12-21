"""Compare OCR page-selection signals on fictional PDFs, never on uploaded CVs."""

import json
from dataclasses import asdict, dataclass

import fitz


@dataclass(frozen=True)
class Case:
    name: str
    needed: bool
    lines: tuple[tuple[int, int, str], ...] = ()
    image: tuple[int, int, int, int] | None = None
    decorative: bool = False


HEADER = ((36, 50, "Alex Example"),)
CONTACT = HEADER + ((36, 72, "Portfolio"), (36, 94, "example.invalid"), (36, 116, "Recife"))
BODY = CONTACT + (
    (36, 152, "Experience"),
    (36, 176, "Example Studio | 2024"),
    (36, 200, "Maintained the billing integration."),
)
LARGE = (36, 240, 564, 700)
CASES = (
    Case("raster-only", True, image=LARGE),
    Case("sparse-header-over-scan", True, HEADER, LARGE),
    Case("contact-lines-over-scan", True, CONTACT, LARGE),
    Case("small-raster-certification", True, BODY, (335, 240, 564, 385)),
    Case("native-body-with-scanned-sidebar", True, BODY, (326, 85, 588, 725)),
    Case("fully-native", False, BODY),
    Case("sparse-selectable-no-image", False, HEADER),
    Case("sparse-selectable-with-logo", False, HEADER, (525, 24, 565, 64), True),
    Case("sparse-header-over-decoration", False, HEADER, LARGE, True),
    Case("native-body-with-large-decoration", False, BODY, (326, 85, 588, 725), True),
)


def raster(decorative: bool) -> bytes:
    with fitz.open() as source:
        page = source.new_page(width=300, height=260)
        if decorative:
            page.draw_circle((150, 125), 95, color=(0.2, 0.3, 0.6), fill=(0.5, 0.7, 0.9))
        else:
            page.insert_text((20, 55), "North Bay Co. | 2021 - 2023", fontsize=12)
            page.insert_text((20, 80), "Support Engineer", fontsize=12)
            page.insert_text((20, 105), "Built alerting for batch jobs.", fontsize=12)
        return page.get_pixmap(matrix=fitz.Matrix(2, 2)).tobytes("png")


@dataclass(frozen=True)
class Signals:
    native_lines: int
    image_area_ratio: float
    image_without_text_ratio: float


def measure(case: Case) -> Signals:
    with fitz.open() as output:
        page = output.new_page(width=600, height=800)
        for x, y, text in case.lines:
            page.insert_text((x, y), text, fontsize=11)
        if case.image:
            page.insert_image(fitz.Rect(case.image), stream=raster(case.decorative), keep_proportion=False)
        data = output.tobytes()
    with fitz.open(stream=data, filetype="pdf") as reopened:
        page = reopened[0]
        text_boxes = [
            fitz.Rect(line["bbox"])
            for block in page.get_text("dict", flags=fitz.TEXTFLAGS_TEXT)["blocks"]
            if block["type"] == 0
            for line in block["lines"]
            if any(span["text"].strip() for span in line["spans"])
        ]
        images = [fitz.Rect(image["bbox"]) & page.rect for image in page.get_image_info()]
        areas = [image.get_area() / page.rect.get_area() for image in images]
        isolated = [
            area
            for image, area in zip(images, areas, strict=True)
            if not any((box & image).get_area() > 0 for box in text_boxes)
        ]
        return Signals(len(text_boxes), max(areas, default=0.0), max(isolated, default=0.0))


def selections(s: Signals) -> dict[str, bool]:
    blank = s.native_lines == 0
    # Illustrative controls, not thresholds trained or selected for production.
    return {
        "blank_only": blank,
        "large_image_sparse_text": blank or (s.image_area_ratio >= 0.25 and s.native_lines <= 1),
        "large_image_without_overlapping_text": blank or s.image_without_text_ratio >= 0.25,
    }


def main() -> None:
    by_name = {case.name: measure(case) for case in CASES}
    # Two counterexamples: different raster content has identical routing signals.
    collisions = [
        ("sparse-header-over-scan", "sparse-header-over-decoration"),
        ("native-body-with-scanned-sidebar", "native-body-with-large-decoration"),
    ]
    for positive, negative in collisions:
        if by_name[positive] != by_name[negative]:
            raise RuntimeError("Expected the scan and decorative control to have identical signals")
    rows = [
        {
            "case": case.name,
            "needs_ocr": case.needed,
            "signals": asdict(by_name[case.name]),
            "selected": selections(by_name[case.name]),
        }
        for case in CASES
    ]
    totals = {
        rule: {
            "caught": sum(r["needs_ocr"] and r["selected"][rule] for r in rows),
            "missed": sum(r["needs_ocr"] and not r["selected"][rule] for r in rows),
            "unneeded": sum(not r["needs_ocr"] and r["selected"][rule] for r in rows),
        }
        for rule in selections(Signals(0, 0.0, 0.0))
    }
    print(json.dumps({"fixture": "cv-ocr-routing-v1", "pymupdf": fitz.VersionBind,
                      "cases": rows, "totals": totals, "indistinguishable_cases": collisions}, indent=2))


if __name__ == "__main__":
    main()
