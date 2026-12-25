// scripts/render-bug-log-screenshots.mjs
// Renders raw docs/testing/logs/BUG-*.log files into clean HTML terminal screenshots
// at docs/testing/bugs/BUG-*-log.png.

import fs from "fs";
import path from "path";
import { chromium } from "playwright";

const LOG_DIR = path.resolve(process.cwd(), "docs/testing/logs");
const BUG_DIR = path.resolve(process.cwd(), "docs/testing/bugs");
const targets = process.argv.slice(2);

const logFiles = fs
  .readdirSync(LOG_DIR)
  .filter((f) => f.endsWith(".log"))
  .filter((f) => targets.length === 0 || targets.includes(f.replace(/\.log$/, "")));

fs.mkdirSync(BUG_DIR, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1120, height: 500 } });

for (const file of logFiles) {
  const id = file.replace(/\.log$/, "");
  const text = fs
    .readFileSync(path.join(LOG_DIR, file), "utf8")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#0f172a;color:#e2e8f0;font-family:Consolas,Menlo,monospace;padding:24px;">
    <div style="border:1px solid #334155;border-radius:10px;background:#1e293b;padding:20px;box-shadow:0 8px 24px rgba(0,0,0,0.35);">
      <div style="color:#f59e0b;font-weight:700;margin-bottom:12px;font-size:14px;letter-spacing:0.04em;">RAW ERROR &amp; DEFECT LOG - ${id}</div>
      <pre style="margin:0;white-space:pre-wrap;font-size:13px;line-height:1.55;color:#f1f5f9;">${text}</pre>
    </div>
  </body>
</html>`;

  await page.setContent(html);
  const outPath = path.join(BUG_DIR, `${id}-log.png`);
  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`Rendered ${outPath}`);
}

await browser.close();
