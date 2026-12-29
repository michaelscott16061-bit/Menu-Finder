#!/usr/bin/env node
/**
 * MenuFinder UK — Zero-AI Tiered Refresh Rota Checker
 * Scans lastVerified dates & current calendar month to print the exact,
 * usage-capped shortlist of menus & venues due for refresh.
 *
 * Usage:
 *   node scripts/check-rota.mjs
 *   node scripts/check-rota.mjs --month 3   # simulate March
 */
import fs from 'node:fs';
import path from 'node:path';

const monthArgIdx = process.argv.indexOf('--month');
const now = new Date();
const month = monthArgIdx !== -1 ? Number(process.argv[monthArgIdx + 1]) : now.getUTCMonth() + 1;
const monthName = new Date(Date.UTC(2027, month - 1, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });

const TIER_1_TOP_25 = [
  'mcdonalds', 'greggs', 'jd-wetherspoon', 'costa-coffee', 'starbucks',
  'pret-a-manger', 'caffe-nero', 'subway', 'kfc', 'burger-king',
  'nandos', 'wagamama', 'dominos-pizza', 'pizza-express', 'zizzi',
  'toby-carvery', 'harvester', 'popeyes', 'five-guys', 'wingstop',
  'taco-bell', 'prezzo', 'bella-italia', 'pizza-hut', 'papa-johns',
];

const TIER_3_QUARTERS = new Set([1, 4, 7, 11]); // Jan, Apr, Jul, Nov

const TIER_4_CALENDAR = {
  1: ['alexandra-palace', 'allianz-stadium-twickenham', 'principality-stadium', 'murrayfield', 'aviva-stadium'],
  2: ['allianz-stadium-twickenham', 'principality-stadium', 'murrayfield', 'aviva-stadium', 'cheltenham'],
  3: ['cheltenham', 'aintree', 'crucible-theatre'],
  4: ['aintree', 'crucible-theatre', 'badminton-horse-trials'],
  5: ['ascot', 'wimbledon', 'eastbourne-open', 'henley-royal-regatta', 'glastonbury-festival', 'download-festival', 'parklife-festival', 'isle-of-wight-festival'],
  6: ['wimbledon', 'goodwood-festival-of-speed', 'silverstone', 'the-open-championship', 'trnsmt-festival', 'reading-and-leeds-festivals', 'creamfields', 'boomtown-festival'],
  7: ['silverstone', 'the-open-championship', 'genesis-scottish-open', 'aig-womens-open', 'reading-and-leeds-festivals', 'creamfields'],
  8: ['anfield', 'emirates-stadium', 'old-trafford', 'tottenham-hotspur-stadium', 'celtic-park', 'ibrox-stadium', 'goodwood-revival', 'bmw-pga-championship', 'burghley-horse-trials', 'great-north-run'],
  9: ['nfl-london-games'],
  10: ['hyde-park-winter-wonderland', 'manchester-christmas-markets', 'birmingham-frankfurt-christmas-market', 'edinburgh-christmas-market', 'bath-christmas-market'],
  11: ['hyde-park-winter-wonderland', 'manchester-christmas-markets', 'birmingham-frankfurt-christmas-market', 'edinburgh-christmas-market', 'bath-christmas-market', 'uk-championship-snooker', 'alexandra-palace', 'london-international-horse-show'],
  12: ['alexandra-palace', 'london-international-horse-show'],
};

const restDir = path.resolve('data/restaurants');
const restaurants = fs.readdirSync(restDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(restDir, f), 'utf8')));

const daysOld = (iso) => {
  if (!iso) return 999;
  const d = new Date(`${iso}T00:00:00Z`);
  return Math.max(0, Math.floor((now - d) / 86400000));
};

const tier1Stale = TIER_1_TOP_25
  .map((slug) => restaurants.find((r) => r.slug === slug))
  .filter(Boolean)
  .sort((a, b) => daysOld(b.lastVerified) - daysOld(a.lastVerified))
  .slice(0, 8);

const tier1Set = new Set(TIER_1_TOP_25);
const tier2Batch = restaurants
  .filter((r) => !tier1Set.has(r.slug) && !['festivals-and-markets', 'meal-deals'].includes(r.cuisineSlug))
  .sort((a, b) => daysOld(b.lastVerified) - daysOld(a.lastVerified) || a.name.localeCompare(b.name))
  .slice(0, 20);

const seasonalDue = TIER_4_CALENDAR[month] || [];

console.log(`# MenuFinder UK Refresh Rota — ${monthName} ${now.getUTCFullYear()}\n`);
console.log(`## Tier 1: Weekly News & Top 25 Chains (Oldest 8 to Spot-Check)`);
for (const r of tier1Stale) {
  console.log(`- [ ] **${r.name}** (\`/restaurants/${r.slug}/\`) — last verified \`${r.lastVerified}\` (${daysOld(r.lastVerified)}d ago)`);
}

console.log(`\n## Tier 2: Monthly Meal Deals + Rotating Batch (Oldest 20 Core Chains)`);
console.log(`- [ ] **Supermarket Meal Deal Tracker** (\`/meal-deals/\`) — check Tesco, Sainsbury's, Morrisons, Asda, Co-op, Boots, Waitrose, WHSmith`);
for (const r of tier2Batch) {
  console.log(`- [ ] ${r.name} (\`${r.slug}\`) — \`${r.lastVerified}\` (${daysOld(r.lastVerified)}d ago)`);
}

console.log(`\n## Tier 3: Quarterly Travel & Captive Hubs (${TIER_3_QUARTERS.has(month) ? 'DUE THIS MONTH' : 'Not due — next check Jan/Apr/Jul/Nov'})`);
if (TIER_3_QUARTERS.has(month)) {
  console.log(`- [ ] Top UK Airports: Heathrow (T2–T5), Gatwick (North/South), Manchester (T2/T3), Stansted, Luton, Birmingham, Edinburgh`);
  console.log(`- [ ] Top Buy-on-Board Airlines: British Airways Short-Haul, easyJet, Ryanair, Jet2, TUI, Wizz Air UK`);
  console.log(`- [ ] Top Train Stations: St Pancras, Euston, King's Cross, Manchester Piccadilly, Birmingham New Street`);
}

console.log(`\n## Tier 4: Seasonal & Annual Event Peak Checks (${monthName})`);
if (seasonalDue.length) {
  for (const slug of seasonalDue) {
    console.log(`- [ ] \`${slug}\` (approaching annual search peak)`);
  }
} else {
  console.log(`- No major seasonal peaks due this month.`);
}
