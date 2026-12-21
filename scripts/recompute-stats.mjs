import fs from 'node:fs';
import path from 'node:path';

const CAFE_BAKERY_CUISINES = new Set([
  'coffee-shops-and-cafes',
  'bakeries-pastries-and-doughnuts',
  'desserts-gelato-and-shakes',
  'bubble-tea',
]);

const BULK_OR_SHARING_RE =
  /\b(box of|boxes|dozen|half dozen|6-pack|12-pack|24-pack|pack of|gift tin|tin of|party|platter|feast|bundle|sharing|share box|for two|for 2|for 3|for 4|family|bucket|by post|whole cake|celebration cake|giant cookie|hamper|catering|flask|tower|afternoon tea|selection box|multipack|assorted \d+|tray of|large box|small box|medium box|6 pack|12 pack|24 pack)\b/i;

const DRINK_OR_EXTRA_SECTION_RE =
  /\b(drinks?|beverages?|cocktails?|wines?|beers?|ciders?|spirits?|soft drinks?|dips?|sauces?|extras?|toppings?|add-?ons?|condiments?|modifiers?)\b/i;

const NON_MAIN_SECTION_RE =
  /\b(drinks?|beverages?|cocktails?|wines?|beers?|ciders?|spirits?|soft drinks?|dips?|sauces?|extras?|toppings?|add-?ons?|condiments?|sides?|starters?|nibbles?|small plates?|kids?|children|desserts?|puddings?|sweets?|ice cream|shakes?|milkshakes?|smoothies?)\b/i;

function isBulkItem(secTitle, itemName) {
  return BULK_OR_SHARING_RE.test(`${secTitle} ${itemName}`);
}

function recomputeFile(filePath) {
  const full = path.resolve(filePath);
  const data = JSON.parse(fs.readFileSync(full, 'utf8'));
  const isCafeBakery = CAFE_BAKERY_CUISINES.has(data.cuisineSlug);

  const flat = [];
  for (const sec of data.sections || []) {
    const secTitle = sec.title || '';
    for (const item of sec.items || []) {
      flat.push({
        secTitle,
        item,
        bulk: isBulkItem(secTitle, item.name || ''),
        isDrinkOrExtra: DRINK_OR_EXTRA_SECTION_RE.test(secTitle),
        isNonMainSection: NON_MAIN_SECTION_RE.test(secTitle),
      });
    }
  }

  const allItems = flat.map((x) => x.item);
  const prices = allItems.map((i) => i.priceMin).filter((p) => typeof p === 'number' && p > 0);

  // 1. Clean avgMainPrice (exclude bulk boxes, party platters, gift tins, and sharing bundles)
  let mainPool = [];
  if (isCafeBakery) {
    // Individual single-serving items (exclude £0–£1.74 toppings/dips and bulk boxes/whole cakes)
    mainPool = flat
      .filter((x) => !x.bulk && typeof x.item.priceMin === 'number' && x.item.priceMin >= 1.75 && x.item.priceMin <= 15)
      .map((x) => x.item.priceMin);
    // Fallback for postal-box-only chains (e.g. Doughnut Time): standard boxes <= £55 (exclude catering/party boxes)
    if (!mainPool.length) {
      mainPool = flat
        .filter((x) => typeof x.item.priceMin === 'number' && x.item.priceMin > 0 && x.item.priceMin <= 55)
        .map((x) => x.item.priceMin);
    }
  } else {
    // Dining chains: prefer non-bulk items from main sections (£5.50–£30)
    mainPool = flat
      .filter(
        (x) =>
          !x.bulk &&
          !x.isNonMainSection &&
          typeof x.item.priceMin === 'number' &&
          x.item.priceMin >= 5.5 &&
          x.item.priceMin <= 30
      )
      .map((x) => x.item.priceMin);
    // Broaden to any non-bulk, non-drink food item in £5.50–£30 if sections had custom names
    if (mainPool.length < 3) {
      mainPool = flat
        .filter(
          (x) =>
            !x.bulk &&
            !x.isDrinkOrExtra &&
            typeof x.item.priceMin === 'number' &&
            x.item.priceMin >= 5.5 &&
            x.item.priceMin <= 30
        )
        .map((x) => x.item.priceMin);
    }
    // Final fallback: non-bulk priced items <= £45
    if (!mainPool.length) {
      mainPool = flat
        .filter((x) => !x.bulk && !x.isDrinkOrExtra && typeof x.item.priceMin === 'number' && x.item.priceMin > 0 && x.item.priceMin <= 45)
        .map((x) => x.item.priceMin);
    }
  }

  const avgMainPrice = mainPool.length
    ? +(mainPool.reduce((a, b) => a + b, 0) / mainPool.length).toFixed(2)
    : prices.length
      ? +(prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2)
      : null;

  // 2. Clean avgCalories (exclude bulk/sharing items and prevent drink-only kcal from skewing dining chains)
  const foodCals = flat
    .filter(
      (x) =>
        !x.bulk &&
        (isCafeBakery || !x.isDrinkOrExtra) &&
        typeof x.item.calories === 'number' &&
        x.item.calories >= 20 &&
        x.item.calories <= 2500
    )
    .map((x) => x.item.calories);

  // Require at least 5 labelled non-bulk items so 1-4 packaged drinks never produce fake averages like "1 kcal" or "68 kcal"
  const avgCalories =
    foodCals.length >= 5 ? Math.round(foodCals.reduce((a, b) => a + b, 0) / foodCals.length) : null;

  data.stats = {
    totalItems: allItems.length,
    totalSections: (data.sections || []).length,
    minPrice: prices.length ? Math.min(...prices) : null,
    maxPrice: prices.length ? Math.max(...prices) : null,
    avgMainPrice,
    avgCalories,
    hasVegetarian: allItems.some((i) => (i.dietary || []).includes('V') || (i.dietary || []).includes('VG')),
    hasVegan: allItems.some((i) => (i.dietary || []).includes('VG')),
    hasGlutenFree: allItems.some((i) => (i.dietary || []).includes('GF')),
    vegetarianCount: allItems.filter((i) => (i.dietary || []).includes('V') || (i.dietary || []).includes('VG')).length,
    veganCount: allItems.filter((i) => (i.dietary || []).includes('VG')).length,
    gfCount: allItems.filter((i) => (i.dietary || []).includes('GF')).length,
  };

  fs.writeFileSync(full, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return { slug: data.slug, items: allItems.length, avgMainPrice, avgCalories };
}

const target = process.argv[2];
if (target) {
  const res = recomputeFile(target);
  console.log(`✓ Recomputed stats for ${res.slug}: ${res.items} dishes, avg £${res.avgMainPrice ?? 'n/a'}, avg kcal ${res.avgCalories ?? 'n/a'}`);
} else {
  const dir = path.resolve('data/restaurants');
  let n = 0;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    recomputeFile(path.join(dir, f));
    n++;
  }
  console.log(`✓ Recomputed stats across all ${n} restaurant files.`);
}
