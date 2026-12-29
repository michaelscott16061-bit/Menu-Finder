#!/usr/bin/env node
/**
 * Safe 2026 -> 2027 rollover for MenuFinder JSON display titles & meta descriptions.
 * Preserves:
 *   - 2026/27 sports season strings
 *   - ISO dates (lastVerified, published, etc.)
 *   - Historical month+year policy references (e.g. "September 2026", "1 Nov 2026", "2026 fallow year")
 *
 * Usage:
 *   node scripts/rollover-2027.mjs --dry-run   # preview changes without writing
 *   node scripts/rollover-2027.mjs             # apply rollover
 */
import fs from 'node:fs';
import path from 'node:path';

const DRY_RUN = process.argv.includes('--dry-run');
const FROM_YEAR = '2026';
const TO_YEAR = '2027';

function safeRolloverString(str) {
  if (typeof str !== 'string' || !str.includes(FROM_YEAR)) return str;
  // Do not touch historical month-year phrases, fallow-year facts, or 2026/27 seasons
  return str.replace(/(?<!\/|\d)2026(?!\/|\d|-)/g, (match, offset, full) => {
    const before = full.slice(Math.max(0, offset - 20), offset);
    const after = full.slice(offset + 4, offset + 24);
    if (/(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+$/i.test(before)) {
      return match;
    }
    if (/^\s*(?:fallow|Christmas|festive|Nov|Oct|Sep|Jun)/i.test(after)) {
      return match;
    }
    if (/(?:Christmas|Festive|Winter|Autumn|Summer|Spring)\s+$/i.test(before) && /Christmas|Festive/i.test(before)) {
      return match;
    }
    return TO_YEAR;
  });
}

let filesChanged = 0;
let fieldsChanged = 0;

function processFile(filePath, mutator) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const data = JSON.parse(raw);
  const changed = mutator(data);
  if (changed > 0) {
    filesChanged++;
    fieldsChanged += changed;
    if (!DRY_RUN) {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
    }
  }
}

// 1. data/restaurants/*.json — only metaTitle, metaDescription, and headline FAQ questions
const restDir = path.resolve('data/restaurants');
for (const f of fs.readdirSync(restDir).filter((x) => x.endsWith('.json'))) {
  processFile(path.join(restDir, f), (d) => {
    let c = 0;
    for (const key of ['metaTitle', 'metaDescription']) {
      if (typeof d[key] === 'string') {
        const next = safeRolloverString(d[key]);
        if (next !== d[key]) {
          d[key] = next;
          c++;
        }
      }
    }
    if (Array.isArray(d.faqs)) {
      for (const fq of d.faqs) {
        for (const k of ['q', 'question']) {
          if (typeof fq[k] === 'string') {
            const next = safeRolloverString(fq[k]);
            if (next !== fq[k]) {
              fq[k] = next;
              c++;
            }
          }
        }
      }
    }
    return c;
  });
}

// 2. data/guides.json — title & excerpt
const guidesPath = path.resolve('data/guides.json');
if (fs.existsSync(guidesPath)) {
  processFile(guidesPath, (guides) => {
    let c = 0;
    for (const g of guides) {
      for (const key of ['title', 'excerpt']) {
        if (typeof g[key] === 'string') {
          const next = safeRolloverString(g[key]);
          if (next !== g[key]) {
            g[key] = next;
            c++;
          }
        }
      }
    }
    return c;
  });
}

// 3. data/meal-deal-tracker.json — FAQ questions
const mdPath = path.resolve('data/meal-deal-tracker.json');
if (fs.existsSync(mdPath)) {
  processFile(mdPath, (md) => {
    let c = 0;
    if (Array.isArray(md.faqs)) {
      for (const fq of md.faqs) {
        if (typeof fq.question === 'string') {
          const next = safeRolloverString(fq.question);
          if (next !== fq.question) {
            fq.question = next;
            c++;
          }
        }
      }
    }
    return c;
  });
}

console.log(`${DRY_RUN ? '[DRY RUN] ' : '✓ '}Rollover ${FROM_YEAR} -> ${TO_YEAR}: ${filesChanged} files, ${fieldsChanged} fields ${DRY_RUN ? 'would be updated' : 'updated'}.`);
