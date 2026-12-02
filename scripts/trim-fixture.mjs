// Trim a saved page into a small test fixture.
// Usage: node scripts/trim-fixture.mjs <in.html> <out.html> ["<selector>:<keep>" ...]
// Strips scripts, styles, SVG and comments, then keeps only the first <keep> matches of each selector.
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "node-html-parser";

const [input, output, ...limits] = process.argv.slice(2);
if (!input || !output) {
  console.error("usage: trim-fixture.mjs <in> <out> [selector:keep ...]");
  process.exit(1);
}
const root = parse(readFileSync(input, "utf8"), { comment: false, blockTextElements: { script: true, style: true, pre: true } });
for (const el of root.querySelectorAll("script, style, svg, noscript, iframe, link[rel=preload], link[rel=modulepreload]")) el.remove();
for (const spec of limits) {
  const i = spec.lastIndexOf(":");
  const sel = spec.slice(0, i);
  const keep = Number(spec.slice(i + 1));
  root.querySelectorAll(sel).slice(keep).forEach((el) => el.remove());
}
for (const el of root.querySelectorAll("[style]")) {
  if ((el.getAttribute("style") ?? "").length > 200) el.removeAttribute("style");
}
const html = root.toString().replace(/\n\s*\n+/g, "\n");
writeFileSync(output, html);
console.log(`${output}: ${html.length} bytes`);
