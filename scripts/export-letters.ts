import { mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { DEFAULT_FIELDS, PROFILE, buildLetter, type Lang } from "../src/lib/letter.ts";

const outDir = resolve("letters");
mkdirSync(outDir, { recursive: true });

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function letterHtml(lang: Lang) {
  const letter = buildLetter({ ...DEFAULT_FIELDS, lang });
  const paragraphs = letter.paragraphs
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("\n");

  return `<!doctype html>
<html lang="${lang === "pt" ? "pt-BR" : "en"}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(PROFILE.name)} — ${lang === "pt" ? "Carta de apresentação" : "Cover letter"}</title>
  <style>
    @page { size: A4; margin: 16mm 17mm 18mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      color: #241f1a;
      font-family: "Liberation Serif", "DejaVu Serif", Georgia, serif;
      font-size: 11pt;
      line-height: 1.46;
    }
    header {
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding-bottom: 10px;
      border-bottom: 1px solid #d9cbb6;
    }
    .seal {
      display: grid;
      place-items: center;
      flex: none;
      width: 46px;
      height: 46px;
      border-radius: 999px;
      background: #1e3d36;
      color: #f4ead7;
      box-shadow: inset 0 0 0 3px #1e3d36, inset 0 0 0 4px #c4a574;
      font-weight: 700;
      font-size: 13px;
      letter-spacing: 0.04em;
    }
    h1 {
      margin: 0;
      font-size: 20px;
      font-weight: 500;
      letter-spacing: -0.02em;
      line-height: 1.05;
    }
    .title { margin: 3px 0 0; font-size: 12px; }
    .contact {
      margin: 3px 0 0;
      font-family: Inter, "Liberation Sans", sans-serif;
      font-size: 9.5px;
      color: #4e483f;
    }
    .date { margin: 16px 0 0; text-align: right; }
    .ref {
      margin: 12px 0 0;
      font-family: Inter, "Liberation Sans", sans-serif;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #1e3d36;
    }
    .hello { margin: 14px 0 0; }
    p { margin: 10px 0 0; }
    .close { margin-top: 14px; }
    .sign {
      margin-top: 22px;
      font-style: italic;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <header>
    <div class="seal">JN</div>
    <div>
      <h1>${escapeHtml(PROFILE.name)}</h1>
      <p class="title">${escapeHtml(PROFILE.title)}</p>
      <p class="contact">${escapeHtml(PROFILE.phone)} · ${escapeHtml(PROFILE.email)} · ${escapeHtml(PROFILE.location)}</p>
      <p class="contact">${escapeHtml(PROFILE.linkedinLabel)} · ${escapeHtml(PROFILE.githubLabel)}</p>
    </div>
  </header>
  <p class="date">${escapeHtml(letter.dateline)}</p>
  <p class="ref">${escapeHtml(letter.reference)}</p>
  <p class="hello">${escapeHtml(letter.salutation)}</p>
  ${paragraphs}
  <p class="close">${escapeHtml(letter.close)}</p>
  <p class="sign">${escapeHtml(letter.signature)}</p>
</body>
</html>`;
}

const chrome = "/usr/bin/google-chrome";

for (const lang of ["en", "pt"] as const) {
  const letter = buildLetter({ ...DEFAULT_FIELDS, lang });
  const stem = lang === "en" ? "Jordy_Nicholas_Cover_Letter_EN" : "Jordy_Nicholas_Cover_Letter_PT";
  const htmlPath = resolve(outDir, `${stem}.html`);
  const pdfPath = resolve(outDir, `${stem}.pdf`);
  const txtPath = resolve(outDir, `${stem}.txt`);
  writeFileSync(htmlPath, letterHtml(lang));
  writeFileSync(txtPath, `${letter.plainText}\n`);
  const printed = spawnSync(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--no-pdf-header-footer",
      `--print-to-pdf=${pdfPath}`,
      htmlPath,
    ],
    { stdio: "inherit" },
  );
  if (printed.status !== 0) {
    process.exit(printed.status ?? 1);
  }
  console.log(`${stem}: ${letter.wordCount} words`);
}
