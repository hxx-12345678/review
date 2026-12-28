/**
 * Yelp's content guidelines forbid asking customers for reviews, so no review
 * request, button, template or automation may ever point guests at Yelp.
 * The only allowed mentions are in the AI-visibility check, which reads which
 * sites an AI answer cited (it never sends anyone there).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../../..");
const SCAN = ["server/src", "client/app", "client/components", "client/lib"];
const ALLOWED = [/integrations[\\/]ai-visibility[\\/]/, /no-solicited-yelp\.test\.ts$/];

function walk(dir: string, out: string[]) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
}

const files: string[] = [];
for (const d of SCAN) walk(path.join(ROOT, d), files);
assert.ok(files.length > 50, "scanner found the source tree");

const offenders = files
  .filter((f) => !ALLOWED.some((re) => re.test(f)))
  .filter((f) => /yelp/i.test(fs.readFileSync(f, "utf8")));

assert.deepEqual(offenders.map((f) => path.relative(ROOT, f)), [], "Yelp must never appear in a review-ask path");
console.log(`no-solicited-yelp: ${files.length} files scanned, 0 Yelp asks`);
