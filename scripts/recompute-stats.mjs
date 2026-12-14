import fs from 'node:fs';
import path from 'node:path';

function recomputeFile(filePath) {
  const full = path.resolve(filePath);
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  const allItems = (data.sections || []).flatMap((s) => s.items || []);
  const prices = allItems.map((i) => i.priceMin).filter((p) => typeof p === 'number' && p > 0);
  const cals = allItems.map((i) => i.calories).filter((c) => typeof c === 'number' && c > 0);
  const mainLike = allItems.filter((i) => typeof i.priceMin === 'number' && i.priceMin >= 6.5 && i.priceMin <= 30);
  const avgMainPrice = mainLike.length
    ? +(mainLike.reduce((a, b) => a + b.priceMin, 0) / mainLike.length).toFixed(2)
    : prices.length
      ? +(prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2)
      : null;

  data.stats = {
    totalItems: allItems.length,
    totalSections: (data.sections || []).length,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    avgMainPrice,
    avgCalories: cals.length ? Math.round(cals.reduce((a, b) => a + b, 0) / cals.length) : null,
    hasVegetarian: allItems.some((i) => (i.dietary || []).includes('V') || (i.dietary || []).includes('VG')),
    hasVegan: allItems.some((i) => (i.dietary || []).includes('VG')),
    hasGlutenFree: allItems.some((i) => (i.dietary || []).includes('GF')),
    vegetarianCount: allItems.filter((i) => (i.dietary || []).includes('V') || (i.dietary || []).includes('VG')).length,
    veganCount: allItems.filter((i) => (i.dietary || []).includes('VG')).length,
    gfCount: allItems.filter((i) => (i.dietary || []).includes('GF')).length,
  };

  fs.writeFileSync(full, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`✓ Recomputed stats for ${path.basename(full)}: ${data.stats.totalItems} dishes, avg main £${avgMainPrice ?? 'n/a'}`);
}

const target = process.argv[2];
if (target) {
  recomputeFile(target);
} else {
  const dir = path.resolve('data/restaurants');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    recomputeFile(path.join(dir, f));
  }
}
