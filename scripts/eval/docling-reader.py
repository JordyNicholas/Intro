"""Local, opt-in reader benchmark for Intro's generated synthetic files only."""

import argparse
import json
import os
from pathlib import Path
from time import perf_counter

BOOT = perf_counter()
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import PdfPipelineOptions, TesseractCliOcrOptions
from docling.document_converter import DocumentConverter, PdfFormatOption


def make_converter(artifacts, ocr):
    options = PdfPipelineOptions(
        artifacts_path=artifacts,
        accelerator_options=AcceleratorOptions(num_threads=2, device=AcceleratorDevice.CPU),
        do_ocr=ocr,
        do_table_structure=False,
        enable_remote_services=False,
        document_timeout=45,
    )
    if ocr:
        options.ocr_options = TesseractCliOcrOptions(lang=["eng", "por"])
    return DocumentConverter(
        allowed_formats=[InputFormat.PDF, InputFormat.DOCX],
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=options)},
    )


def blocks_of(document):
    blocks = []
    for item, level in document.iterate_items():
        if not getattr(item, "text", "").strip():
            continue
        blocks.append({
            "id": item.self_ref,
            "parentId": item.parent.cref if item.parent else None,
            "level": level,
            "kind": item.label.value,
            "text": item.text,
            "anchors": [
                {"page": p.page_no, "box": p.bbox.model_dump(mode="json")}
                for p in item.prov
            ],
        })
    return blocks


def benchmark():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifacts", type=Path, required=True)
    parser.add_argument("--ocr", action="store_true")
    parser.add_argument("files", nargs="+", type=Path)
    args = parser.parse_args()
    if not args.artifacts.is_dir() or len(args.files) > 5:
        parser.error("Expected a local artifacts directory and up to five synthetic fixtures")
    for path in args.files:
        if not path.is_file() or path.suffix.lower() not in {".pdf", ".docx"}:
            parser.error("Expected a local synthetic PDF or DOCX")
    converter = make_converter(args.artifacts, args.ocr)
    rows = []
    for i, path in enumerate(args.files):
        samples = []
        for repeat in range(4):
            start = perf_counter()
            result = converter.convert(str(path), max_file_size=1024 * 1024, max_num_pages=5)
            blocks = blocks_of(result.document)
            elapsed = (perf_counter() - start) * 1000
            samples.append(round(elapsed, 2))
            if repeat == 0:
                row = {
                    "file": path.name,
                    "status": result.status.value,
                    "firstMs": samples[0],
                    "processFirstMs": round((perf_counter() - BOOT) * 1000, 2) if i == 0 else None,
                    "blocks": blocks,
                }
        row["warmMs"] = samples[1:]
        rows.append(row)
    print(json.dumps(rows, ensure_ascii=True))


if __name__ == "__main__":
    benchmark()
