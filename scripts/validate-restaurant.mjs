import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve('data/restaurants');
const ALLOWED_DIETARY = new Set(['V', 'VG', 'GF', 'DF', 'Halal']);
const ALLOWED_TIERS = new Set(['£', '££', '£££']);

export function validateRestaurant(record, filename = '') {
  const errors = [];
  const warnings = [];
  const prefix = filename ? `[${filename}] ` : '';

  const reqStr = ['slug', 'name', 'cuisine', 'cuisineSlug', 'priceTier', 'typicalSpend', 'lastVerified', 'metaTitle', 'metaDescription', 'summary'];
  for (const field of reqStr) {
    if (typeof record[field] !== 'string' || !record[field].trim()) {
      errors.push(`${prefix}Missing or empty required string field: ${field}`);
    }
  }

  if (record.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.slug)) {
    errors.push(`${prefix}Invalid slug format: ${record.slug}`);
  }
  if (filename && record.slug && `${record.slug}.json` !== path.basename(filename)) {
    errors.push(`${prefix}Filename must match slug (${record.slug}.json)`);
  }
  if (record.priceTier && !ALLOWED_TIERS.has(record.priceTier)) {
    errors.push(`${prefix}Invalid priceTier: ${record.priceTier} (must be £, ££, or £££)`);
  }
  if (record.lastVerified && !/^\d{4}-\d{2}-\d{2}$/.test(record.lastVerified)) {
    errors.push(`${prefix}lastVerified must be YYYY-MM-DD (got ${record.lastVerified})`);
  }
  if (!Array.isArray(record.sections) || record.sections.length === 0) {
    errors.push(`${prefix}Must have at least one menu section`);
  } else {
    const seenSectionIds = new Set();
    let totalItems = 0;
    for (const sec of record.sections) {
      if (!sec.id || !sec.title) {
        errors.push(`${prefix}Section missing id or title`);
      } else if (seenSectionIds.has(sec.id)) {
        errors.push(`${prefix}Duplicate section id: ${sec.id}`);
      } else {
        seenSectionIds.add(sec.id);
      }
      if (!Array.isArray(sec.items) || sec.items.length === 0) {
        errors.push(`${prefix}Section "${sec.title}" has no items`);
        continue;
      }
      totalItems += sec.items.length;
      for (const item of sec.items) {
        if (!item.name || !item.name.trim()) {
          errors.push(`${prefix}Item missing name in section "${sec.title}"`);
        }
        if (typeof item.priceMin === 'number' && (item.priceMin < 0 || item.priceMin > 500)) {
          warnings.push(`${prefix}Unusual priceMin (${item.priceMin}) for "${item.name}"`);
        }
        if (typeof item.calories === 'number' && (item.calories < 0 || item.calories > 8000)) {
          warnings.push(`${prefix}Unusual calories (${item.calories}) for "${item.name}"`);
        }
        if (Array.isArray(item.dietary)) {
          for (const d of item.dietary) {
            if (!ALLOWED_DIETARY.has(d)) {
              errors.push(`${prefix}Invalid dietary code "${d}" on "${item.name}"`);
            }
          }
        }
      }
    }
    if (totalItems < 10) {
      warnings.push(`${prefix}Low dish count (${totalItems}); consider adding more menu sections`);
    }
  }

  if (!Array.isArray(record.faqs) || record.faqs.length === 0) {
    warnings.push(`${prefix}No FAQs defined (recommended >= 3 for SEO)`);
  }

  return { errors, warnings };
}

export function validateAll(dir = DATA_DIR) {
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  let allErrors = [];
  let allWarnings = [];
  const slugs = new Set();

  for (const f of files) {
    const fullPath = path.join(dir, f);
    let data;
    try {
      data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    } catch (e) {
      allErrors.push(`[${f}] Invalid JSON: ${e.message}`);
      continue;
    }
    if (slugs.has(data.slug)) {
      allErrors.push(`[${f}] Duplicate slug across files: ${data.slug}`);
    }
    slugs.add(data.slug);
    const { errors, warnings } = validateRestaurant(data, f);
    allErrors = allErrors.concat(errors);
    allWarnings = allWarnings.concat(warnings);
  }

  return { count: files.length, errors: allErrors, warnings: allWarnings };
}

// CLI execution
if (import.meta.url === `file://${process.argv[1]}`) {
  const target = process.argv[2];
  if (target) {
    const data = JSON.parse(fs.readFileSync(path.resolve(target), 'utf8'));
    const { errors, warnings } = validateRestaurant(data, target);
    for (const w of warnings) console.warn(`⚠ ${w}`);
    for (const e of errors) console.error(`✗ ${e}`);
    if (errors.length) process.exit(1);
    console.log(`✓ ${target} is valid (${data.sections.reduce((a, s) => a + s.items.length, 0)} dishes).`);
  } else {
    const { count, errors, warnings } = validateAll();
    for (const w of warnings) console.warn(`⚠ ${w}`);
    for (const e of errors) console.error(`✗ ${e}`);
    if (errors.length) {
      console.error(`\nValidation failed with ${errors.length} error(s).`);
      process.exit(1);
    }
    console.log(`✓ All ${count} restaurant JSON files passed validation (${warnings.length} warning(s)).`);
  }
}
