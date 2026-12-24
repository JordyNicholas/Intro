"""Synthetic QA only: use visible X11 pixels, not WebKit AT-SPI or DOM."""
import argparse
import csv
import io
import re
import subprocess
import tempfile
import time
from collections import defaultdict
from pathlib import Path


def words(s):
    return re.findall(r"[a-z0-9]+", s.lower())


def matches(tsv, label):
    lines = defaultdict(list)
    for r in csv.DictReader(io.StringIO(tsv), delimiter="\t"):
        if r["level"] != "5" or not words(r["text"]):
            continue
        key = tuple(r[k] for k in ("page_num", "block_num", "par_num", "line_num"))
        # Keep the physical box for each token; no inferred off-screen location.
        x, y, w, h = (int(r[k]) for k in ("left", "top", "width", "height"))
        lines[key].extend((v, (x, y, x + w, y + h)) for v in words(r["text"]))
    target = words(label)
    results = set()
    for line in lines.values():
        for i in range(len(line) - len(target) + 1):
            selection = line[i : i + len(target)]
            if [w for w, _ in selection] == target:
                boxes = [b for _, b in selection]
                results.add((min(b[0] for b in boxes), min(b[1] for b in boxes),
                             max(b[2] for b in boxes), max(b[3] for b in boxes)))
    return sorted(results)


def find(tsv, label, below=None):
    candidates = matches(tsv, label)
    if below:
        anchors = matches(tsv, below)
        if len(anchors) != 1:
            return []
        candidates = [b for b in candidates if b[1] > anchors[0][3]]
    return candidates


def main():
    p = argparse.ArgumentParser()
    p.add_argument("action", choices=["wait", "click"])
    p.add_argument("label")
    p.add_argument("--below")
    p.add_argument("--secs", type=int, default=20)
    args = p.parse_args()
    deadline = time.monotonic() + args.secs
    with tempfile.TemporaryDirectory() as d:
        image = str(Path(d) / "screen.png")
        while time.monotonic() < deadline:
            subprocess.run(["import", "-window", "root", image], check=True, timeout=5)
            for mode in ("11", "6"):
                tsv = subprocess.check_output(
                    ["tesseract", image, "stdout", "--psm", mode, "tsv"],
                    stderr=subprocess.DEVNULL, text=True, timeout=10)
                boxes = find(tsv, args.label, args.below)
                if len(boxes) != 1:
                    continue
                if args.action == "click":
                    x, y, x2, y2 = boxes[0]
                    subprocess.run(["xdotool", "mousemove", str((x + x2) // 2),
                                    str((y + y2) // 2), "click", "1"],
                                   check=True, timeout=5)
                print("X11 visible", args.action, args.label)
                return
            time.sleep(.4)
    raise SystemExit("No unique visible X11 match: " + args.label)


if __name__ == "__main__":
    main()
