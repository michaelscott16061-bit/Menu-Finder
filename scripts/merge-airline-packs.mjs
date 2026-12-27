import fs from 'node:fs';
import path from 'node:path';

const AIRLINES_PATH = path.resolve('data/airlines.json');
const PACKS = [
  'data/airlines-pack-1.json',
  'data/airlines-pack-2.json',
  'data/airlines-pack-3.json',
];

const airlines = JSON.parse(fs.readFileSync(AIRLINES_PATH, 'utf8'));
const bySlug = new Map(airlines.map((a) => [a.slug, a]));

let mergedCount = 0;
for (const rel of PACKS) {
  const full = path.resolve(rel);
  if (!fs.existsSync(full)) {
    console.warn(`! Missing pack: ${rel}`);
    continue;
  }
  const pack = JSON.parse(fs.readFileSync(full, 'utf8'));
  for (const [slug, patch] of Object.entries(pack)) {
    const target = bySlug.get(slug);
    if (!target) {
      console.warn(`! Unknown slug in ${rel}: ${slug}`);
      continue;
    }
    if (patch.mealDealText !== undefined) target.mealDealText = patch.mealDealText;
    if (patch.mealDealNum !== undefined) target.mealDealNum = patch.mealDealNum;
    if (patch.coffeeText !== undefined) target.coffeeText = patch.coffeeText;
    if (patch.coffeeNum !== undefined) target.coffeeNum = patch.coffeeNum;
    if (patch.policyNote) target.policyNote = patch.policyNote;
    if (patch.specialMeals) target.specialMeals = patch.specialMeals;
    if (Array.isArray(patch.tables) && patch.tables.length) target.tables = patch.tables;
    if (Array.isArray(patch.cabins) && patch.cabins.length) target.cabins = patch.cabins;
    if (Array.isArray(patch.faqs) && patch.faqs.length) target.faqs = patch.faqs;
    mergedCount++;
  }
}

// Top up any remaining airlines with < 3 FAQs (e.g. wizz-air, aer-lingus)
for (const a of airlines) {
  if (a.isParentHub) continue;
  a.faqs = Array.isArray(a.faqs) ? a.faqs : [];
  if (a.slug === 'wizz-air' && a.faqs.length < 3) {
    a.faqs.push({
      q: 'Can you bring your own food and drink on Wizz Air UK flights?',
      a: 'Yes — you can bring solid food and non-alcoholic drinks purchased after airport security onto Wizz Air flights, though consuming your own alcohol onboard is not permitted.',
    });
  }
  if (a.slug === 'aer-lingus' && a.faqs.length < 3) {
    a.faqs.push({
      q: 'Are meals free on Aer Lingus transatlantic flights from the UK or Dublin?',
      a: 'Yes — Aer Lingus long-haul flights include a complimentary main meal, second snack/breakfast before landing, and complimentary soft drinks, tea, and coffee (with complimentary beer and wine in Economy on transatlantic routes).',
    });
  }
}

fs.writeFileSync(AIRLINES_PATH, JSON.stringify(airlines, null, 2) + '\n', 'utf8');
console.log(`✓ Merged ${mergedCount} airline packs into data/airlines.json`);
