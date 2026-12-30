import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateAll } from './validate-restaurant.mjs';

const SITE_URL = 'https://menufinder.co.uk';
const CURRENT_YEAR = Number(process.env.SITE_YEAR) || new Date().getUTCFullYear();
const DATA_DIR = path.resolve('data/restaurants');
const GUIDES_PATH = path.resolve('data/guides.json');
const SUBPAGES_PATH = path.resolve('data/subpages.json');
const CENTER_PARCS_VENUES_PATH = path.resolve('data/center-parcs-venues.json');
const MEAL_DEAL_TRACKER_PATH = path.resolve('data/meal-deal-tracker.json');
const AIRPORTS_DIR = path.resolve('data/airports');
const VENUES_DIR = path.resolve('data/venues');
const TRAIN_STATIONS_DIR = path.resolve('data/train-stations');
const AIRLINES_PATH = path.resolve('data/airlines.json');
const NEWS_PATH = path.resolve('data/news.json');
const PUBLIC_DIR = path.resolve('public');
const DIST_DIR = path.resolve('dist');

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso) {
  if (!iso) return 'December 2026';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function formatMonthYear(iso) {
  if (!iso) return 'December 2026';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function formatShortMonthYear(iso) {
  if (!iso) return 'Dec 2026';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function writePage(relPath, html) {
  const full = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, html, 'utf8');
}

function assetHash(filePath) {
  return crypto.createHash('md5').update(fs.readFileSync(filePath)).digest('hex').slice(0, 8);
}

// 1. Validate all restaurant JSON files before building
const validation = validateAll(DATA_DIR);
if (validation.errors.length > 0) {
  for (const e of validation.errors) console.error(`✗ ${e}`);
  process.exit(1);
}

// 2. Load data
const restaurants = fs
  .readdirSync(DATA_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8')))
  .sort((a, b) => a.name.localeCompare(b.name));

const restaurantBySlug = new Map(restaurants.map((r) => [r.slug, r]));
const rawGuides = JSON.parse(fs.readFileSync(GUIDES_PATH, 'utf8'));
const subpagesData = fs.existsSync(SUBPAGES_PATH) ? JSON.parse(fs.readFileSync(SUBPAGES_PATH, 'utf8')) : {};
const centerParcsVenues = fs.existsSync(CENTER_PARCS_VENUES_PATH)
  ? JSON.parse(fs.readFileSync(CENTER_PARCS_VENUES_PATH, 'utf8'))
  : [];
const mealDealTracker = fs.existsSync(MEAL_DEAL_TRACKER_PATH)
  ? JSON.parse(fs.readFileSync(MEAL_DEAL_TRACKER_PATH, 'utf8'))
  : null;
const airports = fs.existsSync(AIRPORTS_DIR)
  ? fs
      .readdirSync(AIRPORTS_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => JSON.parse(fs.readFileSync(path.join(AIRPORTS_DIR, f), 'utf8')))
      .sort((a, b) => (a.phase || 9) - (b.phase || 9) || a.name.localeCompare(b.name))
  : [];
const sportsVenues = fs.existsSync(VENUES_DIR)
  ? fs
      .readdirSync(VENUES_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => JSON.parse(fs.readFileSync(path.join(VENUES_DIR, f), 'utf8')))
      .sort((a, b) => a.name.localeCompare(b.name))
  : [];
const trainStations = fs.existsSync(TRAIN_STATIONS_DIR)
  ? fs
      .readdirSync(TRAIN_STATIONS_DIR)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => JSON.parse(fs.readFileSync(path.join(TRAIN_STATIONS_DIR, f), 'utf8')))
      .sort((a, b) => (a.phase || 9) - (b.phase || 9) || a.name.localeCompare(b.name))
  : [];
const airlines = fs.existsSync(AIRLINES_PATH)
  ? JSON.parse(fs.readFileSync(AIRLINES_PATH, 'utf8'))
  : [];
const newsArticles = fs.existsSync(NEWS_PATH)
  ? JSON.parse(fs.readFileSync(NEWS_PATH, 'utf8')).sort((a, b) => (b.published || '').localeCompare(a.published || ''))
  : [];
const subpageSitemapEntries = [];
const airportSitemapEntries = [];
const venueSitemapEntries = [];
const stationSitemapEntries = [];
const airlineSitemapEntries = [];
const newsSitemapEntries = [];

// Group cuisines
const cuisineMap = new Map();
for (const r of restaurants) {
  if (!cuisineMap.has(r.cuisineSlug)) {
    cuisineMap.set(r.cuisineSlug, {
      slug: r.cuisineSlug,
      name: r.cuisine,
      restaurants: [],
    });
  }
  cuisineMap.get(r.cuisineSlug).restaurants.push(r);
}
const cuisines = [...cuisineMap.values()].map((c) => {
  const avgs = c.restaurants.map((r) => r.stats?.avgMainPrice).filter(Boolean);
  const dishes = c.restaurants.reduce((acc, r) => acc + (r.stats?.totalItems || 0), 0);
  return {
    ...c,
    count: c.restaurants.length,
    totalDishes: dishes,
    avgMainPrice: avgs.length ? +(avgs.reduce((a, b) => a + b, 0) / avgs.length).toFixed(2) : null,
  };
}).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

const VENUE_CATEGORY_ORDER = [
  'attractions',
  'cinemas',
  'venues',
  'festivals-and-markets',
  'theatres-and-nightlife',
  'travel',
  'holiday-parks',
  'entertainment',
  'hospitals-and-universities',
  'service-stations',
  'meal-deals',
];
const VENUE_CATEGORY_SLUGS = new Set(VENUE_CATEGORY_ORDER);
const VENUE_LABELS = {
  attractions: 'Attractions',
  cinemas: 'Cinemas',
  venues: 'Sports & Venues',
  'festivals-and-markets': 'Festivals & Markets',
  'theatres-and-nightlife': 'Theatres, Casinos & Bingo',
  travel: 'Trains, Ferries & Cruises',
  'holiday-parks': 'Holiday Parks',
  entertainment: 'Social Gaming & Active Play',
  'hospitals-and-universities': 'Hospitals & Student Unions',
  'service-stations': 'Service Stations',
  'meal-deals': 'Meal Deal Tracker',
};
function categoryUrl(slug) {
  return VENUE_CATEGORY_SLUGS.has(slug) ? `/${slug}/` : `/cuisines/${slug}/`;
}
const foodCuisines = cuisines.filter((c) => !VENUE_CATEGORY_SLUGS.has(c.slug));
const venueCategories = VENUE_CATEGORY_ORDER
  .map((slug) => cuisines.find((c) => c.slug === slug))
  .filter(Boolean);

// Global computed stats
const NON_MEAL_CUISINES = new Set([
  'coffee-shops-and-cafes',
  'bakeries-pastries-and-doughnuts',
  'desserts-gelato-and-shakes',
  'bubble-tea',
  'cinemas',
  'meal-deals',
  'festivals-and-markets',
  'theatres-and-nightlife',
  'hospitals-and-universities',
]);
const totalDishes = restaurants.reduce((acc, r) => acc + (r.stats?.totalItems || 0), 0);
const diningMains = restaurants
  .filter((r) => !NON_MEAL_CUISINES.has(r.cuisineSlug) && r.stats?.avgMainPrice > 0)
  .map((r) => r.stats.avgMainPrice);
const ukAvgMain = diningMains.length ? +(diningMains.reduce((a, b) => a + b, 0) / diningMains.length).toFixed(2) : 11.95;
const cheapestChain = [...restaurants]
  .filter((r) => !NON_MEAL_CUISINES.has(r.cuisineSlug) && r.stats?.avgMainPrice > 0)
  .sort((a, b) => a.stats.avgMainPrice - b.stats.avgMainPrice)[0];
const mostVeganChain = [...restaurants].sort((a, b) => (b.stats?.veganCount || 0) - (a.stats?.veganCount || 0))[0];

function priceStatLabel(r) {
  if (!NON_MEAL_CUISINES.has(r.cuisineSlug)) return 'Avg Main';
  return (r.stats?.avgMainPrice ?? 0) > 25 ? 'Avg Box' : 'Avg Item';
}

// Live stats for auto-updating editorial guides
const topValueDiningChains = restaurants
  .filter((r) => !NON_MEAL_CUISINES.has(r.cuisineSlug) && r.stats?.avgMainPrice > 0)
  .sort((a, b) => a.stats.avgMainPrice - b.stats.avgMainPrice);
const topVeganChains = [...restaurants]
  .filter((r) => (r.stats?.veganCount || 0) > 0)
  .sort((a, b) => b.stats.veganCount - a.stats.veganCount);
const topGfChains = [...restaurants]
  .filter((r) => (r.stats?.gfCount || 0) > 0)
  .sort((a, b) => b.stats.gfCount - a.stats.gfCount);

let kcalDishCount = 0;
let under600Count = 0;
const chainLightStats = [];
for (const r of restaurants) {
  let rKcal = 0;
  let rUnder600 = 0;
  for (const sec of r.sections || []) {
    for (const it of sec.items || []) {
      if (typeof it.calories === 'number' && it.calories > 0) {
        kcalDishCount++;
        rKcal++;
        if (it.calories <= 600) {
          under600Count++;
          rUnder600++;
        }
      }
    }
  }
  if (rUnder600 > 0) chainLightStats.push({ r, rKcal, rUnder600 });
}
chainLightStats.sort((a, b) => b.rUnder600 - a.rUnder600);

const totalVeganDishes = restaurants.reduce((acc, r) => acc + (r.stats?.veganCount || 0), 0);
const totalGfDishes = restaurants.reduce((acc, r) => acc + (r.stats?.gfCount || 0), 0);
const latestVerified =
  restaurants
    .map((r) => r.lastVerified)
    .filter(Boolean)
    .sort()
    .at(-1) || '2026-12-21';

function formatListWithAnd(items) {
  if (items.length <= 1) return items[0] || '';
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

const guideTokens = {
  CHAIN_COUNT: String(restaurants.length),
  DISH_COUNT: totalDishes.toLocaleString('en-GB'),
  CUISINE_COUNT: String(cuisines.length),
  UK_AVG_MAIN: `£${ukAvgMain.toFixed(2)}`,
  LATEST_VERIFIED: latestVerified,
  KCAL_DISH_COUNT: kcalDishCount.toLocaleString('en-GB'),
  UNDER_600_COUNT: under600Count.toLocaleString('en-GB'),
  TOTAL_VEGAN_DISHES: totalVeganDishes.toLocaleString('en-GB'),
  TOTAL_GF_DISHES: totalGfDishes.toLocaleString('en-GB'),
  TOP_VALUE_DINING: formatListWithAnd(
    topValueDiningChains.slice(0, 6).map((r) => `${r.name} (£${r.stats.avgMainPrice.toFixed(2)} avg main)`)
  ),
  TOP_VEGAN_LIST: formatListWithAnd(
    topVeganChains.slice(0, 6).map((r) => `${r.name} (${r.stats.veganCount} vegan items)`)
  ),
  TOP_GF_LIST: formatListWithAnd(
    topGfChains.slice(0, 6).map((r) => `${r.name} (${r.stats.gfCount} GF items)`)
  ),
};

function interpolateGuideValue(val) {
  if (typeof val === 'string') {
    return val.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_, key) => guideTokens[key] ?? `{{${key}}}`);
  }
  if (Array.isArray(val)) return val.map(interpolateGuideValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = interpolateGuideValue(v);
    return out;
  }
  return val;
}

const guides = rawGuides.map(interpolateGuideValue);

// Build contextual internal-link rules (cuisines, live chains, and key hubs)
function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/['’]/g, "['’]");
}

const CUISINE_KEYWORDS = {
  'burgers-and-fast-food': ['burger chains', 'burger chain', 'smash burgers', 'fast-food', 'fast food'],
  'fried-and-peri-peri-chicken': ['fried chicken', 'PERi-PERi', 'peri-peri', 'piri-piri', 'peri peri', 'piri piri', 'chicken wings'],
  'pizza-and-italian': ['Italian-American', 'Neapolitan pizza', 'sourdough pizza', 'pizza chains', 'pizza chain', 'Italian'],
  'indian-and-south-asian': ['Indian street food', 'South Asian', 'Bombay café', 'Bombay cafe', 'Indian'],
  'japanese-sushi-and-ramen': ['Japanese', 'ramen', 'sushi', 'udon'],
  'asian-street-food-and-thai': ['Asian street food', 'Vietnamese', 'Korean', 'Thai', 'poké', 'pan-Asian'],
  'chinese-and-dim-sum': ['dim sum', 'hot pot', 'xiao long bao', 'Chinese restaurant', 'Cantonese', 'Sichuan'],
  'mexican-and-tex-mex': ['Mexican street food', 'Mexican-inspired', 'Tex-Mex', 'Mexican', 'burrito chains', 'burrito chain'],
  'kebabs-and-middle-eastern': ['Middle Eastern', 'Lebanese', 'Persian', 'Greek souvlaki', 'doner kebab', 'shawarma'],
  'fish-and-chips': ['fish and chips', 'fish & chips', 'chippy', 'battered cod', 'battered haddock'],
  'steakhouses-and-american-bbq': ['Brazilian steakhouse', 'Argentine steakhouse', 'rodízio', 'churrascaria', 'American BBQ', 'smokehouses', 'smokehouse', 'steakhouses', 'steakhouse'],
  'pubs-bars-and-casual-dining': ['casual dining', 'pub chains', 'pub chain', 'carvery', 'sports bar'],
  'french-brasseries-and-brunch': ['French brasserie', 'French bistro', 'all-day brunch', 'brasserie'],
  'supermarket-cafes': ['supermarket café', 'supermarket cafe', 'supermarket cafés', 'supermarket cafes'],
  'retail-and-in-store-cafes': ['in-store café', 'in-store cafe', 'department store café', 'garden centre café', 'garden centre cafe', 'food court'],
  'coffee-shops-and-cafes': ['coffee shops', 'coffee shop', 'coffee chains', 'coffee chain', 'coffeehouse', 'coffeehouses'],
  'bakeries-pastries-and-doughnuts': ['artisan bakery', 'bakery cafés', 'bakery café', 'bakery cafes', 'bakery cafe', 'bakery chain', 'Cornish pasty', 'doughnuts'],
  'sandwiches-and-grab-and-go': ['sandwich chains', 'sandwich chain', 'grab-and-go', 'lunch bowls', 'bagel'],
  'desserts-gelato-and-shakes': ['dessert parlours', 'dessert parlour', 'gelato', 'milkshakes'],
  'bubble-tea': ['bubble tea', 'boba tea', 'milk tea'],
  'cinemas': ['cinema concessions', 'cinema snacks', 'cinema popcorn', 'cinema food'],
  'attractions': ['theme park dining', 'theme park food', 'theme park', 'UK attractions', 'attraction dining'],
  'venues': ['stadium food', 'stadium pints', 'music arena', 'arena concourse', 'matchday food'],
  'travel': ['onboard train', 'train dining', 'ferry dining', 'rail catering', 'Café Métropole', 'Pullman Dining'],
  'holiday-parks': ['holiday park', 'holiday parks', 'family resort dining'],
  'entertainment': ['bowling alley food', 'crazy golf', 'competitive socialising'],
  'service-stations': ['motorway services', 'service station', 'service stations', 'motorway markup'],
  'meal-deals': ['supermarket meal deal', 'supermarket meal deals', 'meal deal'],
};

const SKIP_AUTO_BRAND_SLUGS = new Set(['pure', 'pho', 'tossed', 'bills', 'leon', 'salsa', 'munch', 'tapi', 'sides', 'grind', 'caravan', 'hagen', 'pasture', 'banyan', 'simmons', 'vue', 'moto']);
const BRAND_ALIASES = [
  ['Pizza Express', 'pizza-express'],
  ["Domino's", 'dominos-pizza'],
  ['Wetherspoons', 'jd-wetherspoon'],
  ['Wetherspoon', 'jd-wetherspoon'],
  ['Honest Burgers', 'honest-burger'],
  ['Honest Burger', 'honest-burger'],
  ["Gail's", 'gails-bakery'],
  ['Pret', 'pret-a-manger'],
  ['Costa', 'costa-coffee'],
  ["Benito's Hat", 'benitos'],
  ["Kaspa's", 'kaspas-desserts'],
  ["Pepe's", 'pepes-piri-piri'],
  ['Mowgli', 'mowgli-street-food'],
  ["Rudy's", 'rudys-pizza'],
  ['Tebay Services', 'westmorland-family'],
  ['Gloucester Services', 'westmorland-family'],
];

const internalLinkRules = [];
for (const [slug, phrases] of Object.entries(CUISINE_KEYWORDS)) {
  if (!cuisineMap.has(slug)) continue;
  for (const phrase of phrases) {
    internalLinkRules.push({
      phrase,
      url: categoryUrl(slug),
      regex: new RegExp(`(?<![A-Za-z0-9'’])(${escapeRegex(phrase)})(?![A-Za-z0-9'’])`, 'i'),
    });
  }
}
for (const r of restaurants) {
  if (SKIP_AUTO_BRAND_SLUGS.has(r.slug)) continue;
  internalLinkRules.push({
    phrase: r.name,
    url: `/restaurants/${r.slug}/`,
    regex: new RegExp(`(?<![A-Za-z0-9'’])(${escapeRegex(r.name)})(?![A-Za-z0-9'’])`),
  });
}
for (const [alias, slug] of BRAND_ALIASES) {
  if (!restaurantBySlug.has(slug)) continue;
  internalLinkRules.push({
    phrase: alias,
    url: `/restaurants/${slug}/`,
    regex: new RegExp(`(?<![A-Za-z0-9'’])(${escapeRegex(alias)})(?![A-Za-z0-9'’])`),
  });
}
for (const phrase of ['UK Menu Price Index', 'Price Index']) {
  internalLinkRules.push({
    phrase,
    url: '/uk-menu-price-index/',
    regex: new RegExp(`(?<![A-Za-z0-9'’])(${escapeRegex(phrase)})(?![A-Za-z0-9'’])`, 'i'),
  });
}
internalLinkRules.sort((a, b) => b.phrase.length - a.phrase.length);

const CUISINE_FALLBACK_KEYWORDS = {
  'burgers-and-fast-food': ['flame-grilled burgers', 'burgers', 'burger'],
  'fried-and-peri-peri-chicken': ['chicken tenders', 'wings', 'chicken'],
  'pizza-and-italian': ['pizza delivery', 'pizzas', 'pizza', 'pasta'],
  'indian-and-south-asian': ['curry', 'curries', 'biryani', 'chaat'],
  'japanese-sushi-and-ramen': ['katsu', 'gyoza', 'teriyaki'],
  'asian-street-food-and-thai': ['noodle bar', 'noodles', 'pad thai'],
  'chinese-and-dim-sum': ['dumplings', 'noodles', 'Chinese', 'wontons'],
  'mexican-and-tex-mex': ['burritos', 'tacos', 'fajitas'],
  'kebabs-and-middle-eastern': ['kebab', 'kebabs', 'mezze', 'souvlaki'],
  'fish-and-chips': ['cod', 'haddock', 'scampi', 'seafood'],
  'steakhouses-and-american-bbq': ['steaks', 'steak', 'brisket', 'BBQ'],
  'pubs-bars-and-casual-dining': ['pub food', 'family dining', 'Caribbean', 'grill', 'pubs', 'pub'],
  'french-brasseries-and-brunch': ['pancakes', 'brunch', 'French', 'bistro'],
  'supermarket-cafes': ['full English', 'breakfast', 'café', 'cafe'],
  'coffee-shops-and-cafes': ['café', 'cafe', 'coffee', 'espresso'],
  'bakeries-pastries-and-doughnuts': ['bakery', 'pastries', 'cookies', 'pasties', 'pasty'],
  'sandwiches-and-grab-and-go': ['baguettes', 'sandwiches', 'wraps', 'salads', 'bagels'],
  'desserts-gelato-and-shakes': ['waffles', 'ice cream', 'desserts', 'shakes'],
  'bubble-tea': ['tapioca', 'boba', 'fruit tea'],
  'cinemas': ['popcorn', 'nachos', 'cinema', 'combos'],
  'attractions': ['theme park', 'park dining', 'attractions', 'family dining'],
  'service-stations': ['motorway', 'forecourt', 'services', 'food court'],
};

const ownCuisineFallbackRules = new Map();
for (const [slug, phrases] of Object.entries(CUISINE_FALLBACK_KEYWORDS)) {
  if (!cuisineMap.has(slug)) continue;
  ownCuisineFallbackRules.set(
    slug,
    phrases
      .sort((a, b) => b.length - a.length)
      .map((phrase) => ({
        phrase,
        url: categoryUrl(slug),
        regex: new RegExp(`(?<![A-Za-z0-9'’])(${escapeRegex(phrase)})(?![A-Za-z0-9'’])`, 'i'),
      }))
  );
}

function linkText(rawText, usedUrls, ownCuisineSlug = null) {
  const str = String(rawText ?? '');
  if (!str) return '';
  const rules = ownCuisineSlug && ownCuisineFallbackRules.has(ownCuisineSlug)
    ? [...internalLinkRules, ...ownCuisineFallbackRules.get(ownCuisineSlug)]
    : internalLinkRules;
  let segments = [{ linked: false, text: str }];
  for (const rule of rules) {
    if (usedUrls.has(rule.url)) continue;
    let matchedRule = false;
    const next = [];
    for (const seg of segments) {
      if (seg.linked || matchedRule) {
        next.push(seg);
        continue;
      }
      const m = rule.regex.exec(seg.text);
      if (!m) {
        next.push(seg);
        continue;
      }
      const start = m.index;
      const end = start + m[0].length;
      if (start > 0) next.push({ linked: false, text: seg.text.slice(0, start) });
      next.push({ linked: true, text: m[0], url: rule.url });
      if (end < seg.text.length) next.push({ linked: false, text: seg.text.slice(end) });
      usedUrls.add(rule.url);
      matchedRule = true;
    }
    segments = next;
  }
  return segments
    .map((seg) => (seg.linked ? `<a class="inline-link" href="${seg.url}">${esc(seg.text)}</a>` : esc(seg.text)))
    .join('');
}

// Clean dist & copy static assets
fs.rmSync(DIST_DIR, { recursive: true, force: true });
copyDir(PUBLIC_DIR, DIST_DIR);

const cssV = assetHash(path.join(PUBLIC_DIR, 'styles/main.css'));
const jsV = assetHash(path.join(PUBLIC_DIR, 'scripts/app.js'));

const LOGO_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M8 7h8"/><path d="M8 11h6"/></svg>`;

function renderLayout({ title, description, canonicalPath, activeNav = '', jsonLd = [], bodyHtml, modifiedTime = latestVerified }) {
  const canonical = `${SITE_URL}${canonicalPath}`;
  const isVenueNavActive =
    VENUE_CATEGORY_SLUGS.has(activeNav) ||
    activeNav === 'airports' ||
    activeNav === 'train-stations' ||
    activeNav === 'airlines';
  const venueDropdownItems = [
    ...(airports.length ? [{ href: '/airports/', label: 'Airports', key: 'airports', count: airports.length }] : []),
    ...(airlines.length ? [{ href: '/airlines/', label: 'Airlines', key: 'airlines', count: airlines.length }] : []),
    ...(trainStations.length ? [{ href: '/train-stations/', label: 'Train Stations', key: 'train-stations', count: trainStations.length }] : []),
    ...venueCategories.map((v) => ({
      href: `/${v.slug}/`,
      label: VENUE_LABELS[v.slug] || v.name,
      key: v.slug,
      count: v.count,
    })),
  ];

  const ldScripts = jsonLd
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj)}</script>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-ZG1LEXDW5V"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-ZG1LEXDW5V');
  </script>
  <!-- Google AdSense -->
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2267768574403999" crossorigin="anonymous"></script>
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(canonical)}">
  <meta property="og:site_name" content="MenuFinder UK">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(canonical)}">
  <meta property="og:image" content="${SITE_URL}/images/hero-table.jpg">
  ${modifiedTime ? `<meta property="article:modified_time" content="${esc(modifiedTime)}">\n  <meta property="og:updated_time" content="${esc(modifiedTime)}">` : ''}
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2312231b'/%3E%3Cpath d='M9 23V9a2 2 0 0 1 2-2h12v16H11a2 2 0 0 0 0 4h12' fill='none' stroke='%23b9dc8b' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/styles/main.css?v=${cssV}">
  ${ldScripts}
</head>
<body>
  <header class="site-header">
    <div class="container site-header__inner">
      <a class="brand" href="/">
        <span class="brand__mark">${LOGO_SVG}</span>
        <span class="brand__text">
          <span class="brand__name">MenuFinder</span>
          <span class="brand__tag">UK Menus &amp; Prices</span>
        </span>
      </a>
      <nav class="site-nav" aria-label="Main navigation">
        <a class="site-nav__link${activeNav === 'restaurants' ? ' is-active' : ''}" href="/restaurants/">All Menus</a>
        <a class="site-nav__link${activeNav === 'cuisines' ? ' is-active' : ''}" href="/cuisines/">Cuisines</a>
        <div class="nav-dropdown" data-nav-dropdown>
          <button class="site-nav__link nav-dropdown__trigger${isVenueNavActive ? ' is-active' : ''}" type="button" data-nav-dropdown-trigger aria-expanded="false" aria-haspopup="true">
            Venues &amp; Travel
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <div class="nav-dropdown__menu" role="menu">
            ${venueDropdownItems
              .map(
                (v) =>
                  `<a class="nav-dropdown__item${activeNav === v.key ? ' is-active' : ''}" role="menuitem" href="${v.href}"><span>${esc(v.label)}</span><span class="nav-dropdown__count">${v.count}</span></a>`
              )
              .join('')}
          </div>
        </div>
        <a class="site-nav__link${activeNav === 'index' ? ' is-active' : ''}" href="/uk-menu-price-index/">Price Index</a>
        <a class="site-nav__link${activeNav === 'news' ? ' is-active' : ''}" href="/news/">News</a>
        <a class="site-nav__link${activeNav === 'guides' ? ' is-active' : ''}" href="/guides/">Guides</a>
      </nav>
      <div class="header-actions">
        <a class="btn btn--dark btn--sm" href="/submit/">Request a Menu</a>
        <button class="nav-toggle" type="button" data-nav-toggle aria-expanded="false" aria-label="Toggle menu">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
        </button>
      </div>
    </div>
    <div class="mobile-drawer" data-mobile-drawer>
      <div class="mobile-drawer__links">
        <a class="${activeNav === 'restaurants' ? 'is-active' : ''}" href="/restaurants/">All Menus</a>
        <a class="${activeNav === 'cuisines' ? 'is-active' : ''}" href="/cuisines/">Cuisines</a>
        <a class="${activeNav === 'index' ? 'is-active' : ''}" href="/uk-menu-price-index/">Price Index</a>
        <a class="${activeNav === 'news' ? 'is-active' : ''}" href="/news/">Menu News</a>
        <a class="${activeNav === 'guides' ? 'is-active' : ''}" href="/guides/">Guides</a>
        <div class="mobile-drawer__group">Venues &amp; Travel</div>
        ${venueDropdownItems
          .map(
            (v) =>
              `<a class="${activeNav === v.key ? 'is-active' : ''}" href="${v.href}">${esc(v.label)} (${v.count})</a>`
          )
          .join('')}
        <div class="mobile-drawer__group">MenuFinder</div>
        <a href="/about/">About MenuFinder</a>
        <a href="/contact/">Contact Us</a>
        <a href="/submit/">Request a Menu Update</a>
      </div>
    </div>
  </header>

  <main>
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a class="brand" href="/">
            <span class="brand__mark" style="background:var(--brand-sage);color:var(--bg-forest)">${LOGO_SVG}</span>
            <span class="brand__text">
              <span class="brand__name" style="color:#fff">MenuFinder</span>
              <span class="brand__tag" style="color:var(--brand-sage)">UK Menus &amp; Prices</span>
            </span>
          </a>
          <p class="footer-brand__desc">
            Independent UK restaurant menu directory with verified GBP prices, calorie counts, and vegetarian, vegan &amp; gluten-free filters across ${restaurants.length} national chains &amp; venues.
          </p>
        </div>
        <div class="footer-col">
          <div class="footer-col__title">Browse Cuisines</div>
          <ul>
            ${foodCuisines.map((c) => `<li><a href="/cuisines/${c.slug}/">${esc(c.name)} (${c.count})</a></li>`).join('')}
            <li><a href="/restaurants/">All ${restaurants.length} UK Menus</a></li>
          </ul>
        </div>
        <div class="footer-col">
          <div class="footer-col__title">Venues &amp; Travel</div>
          <ul>
            ${venueDropdownItems.map((v) => `<li><a href="${v.href}">${esc(v.label)} (${v.count})</a></li>`).join('')}
            <li><a href="/uk-menu-price-index/">UK Menu Price Index</a></li>
            <li><a href="/news/">UK Menu News &amp; Launches</a></li>
            ${guides.map((g) => `<li><a href="/guides/${g.slug}/">${esc(g.title.split(':')[0])}</a></li>`).join('')}
          </ul>
        </div>
        <div class="footer-col">
          <div class="footer-col__title">MenuFinder</div>
          <ul>
            <li><a href="/about/">About MenuFinder</a></li>
            <li><a href="/contact/">Contact Us</a></li>
            <li><a href="/submit/">Request / Update a Menu</a></li>
            <li><a href="/disclaimer/">Allergen &amp; Price Disclaimer</a></li>
            <li><a href="/privacy-policy/">Privacy Policy</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <div>© ${new Date().getFullYear()} MenuFinder UK. Independent menu &amp; pricing directory.</div>
        <div class="mono">Prices &amp; kcal for reference · Always check allergens in-store</div>
      </div>
    </div>
  </footer>

  <script src="/scripts/search-index.js?v=${jsV}" defer></script>
  <script src="/scripts/app.js?v=${jsV}" defer></script>
</body>
</html>`;
}

function renderRestaurantCard(r) {
  const s = r.stats || {};
  const dietBadges = [];
  if (s.veganCount > 0) dietBadges.push(`<span class="badge badge--vg">VG (${s.veganCount})</span>`);
  if (s.gfCount > 0) dietBadges.push(`<span class="badge badge--gf">GF (${s.gfCount})</span>`);
  const searchBlob = `${r.name} ${r.cuisine} ${(r.subCuisines || []).join(' ')}`;

  return `<a class="restaurant-card"
    href="/restaurants/${r.slug}/"
    data-restaurant-card
    data-name="${esc(r.name)}"
    data-cuisine="${esc(r.cuisineSlug)}"
    data-tier="${esc(r.priceTier)}"
    data-avg="${s.avgMainPrice ?? 15}"
    data-dishes="${s.totalItems ?? 0}"
    data-vegan="${s.veganCount ?? 0}"
    data-gf="${s.gfCount ?? 0}"
    data-search="${esc(searchBlob)}">
    <div>
      <div class="restaurant-card__top">
        <span class="badge badge--cuisine">${esc(r.cuisine)}</span>
        <span class="badge badge--tier">${esc(r.priceTier)}</span>
      </div>
      <h3 class="restaurant-card__name">${esc(r.name)}</h3>
      <p class="restaurant-card__desc">${esc(r.summary)}</p>
    </div>
    <div>
      <div class="restaurant-card__specs">
        <div>
          <div class="spec-cell__label">Dishes</div>
          <div class="spec-cell__val">${s.totalItems || 0}</div>
        </div>
        <div>
          <div class="spec-cell__label">${priceStatLabel(r)}</div>
          <div class="spec-cell__val">${s.avgMainPrice ? `£${s.avgMainPrice.toFixed(2)}` : r.typicalSpend}</div>
        </div>
        <div>
          <div class="spec-cell__label">Avg kcal</div>
          <div class="spec-cell__val">${s.avgCalories ? `${s.avgCalories}` : '—'}</div>
        </div>
      </div>
      <div class="restaurant-card__foot">
        <div class="badges">${dietBadges.join('') || `<span class="badge badge--v">V Options</span>`}</div>
        <span class="restaurant-card__cta">View Menu →</span>
      </div>
    </div>
  </a>`;
}

function renderFaqSection(heading, faqs = []) {
  if (!faqs || !faqs.length) return '';
  return `<section class="menu-section" id="faqs" style="margin-top:36px">
    <div class="menu-section__head">
      <h2 class="menu-section__title">${esc(heading)}</h2>
      <span class="menu-section__count">${faqs.length} questions</span>
    </div>
    <div class="faq-list">
      ${faqs
        .map(
          (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
            <summary>${esc(f.q || f.question)}</summary>
            <p>${esc(f.a || f.answer)}</p>
          </details>`
        )
        .join('')}
    </div>
  </section>`;
}

function makeFaqSchema(faqs = []) {
  if (!faqs || !faqs.length) return [];
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.q || f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.a || f.answer },
      })),
    },
  ];
}

// =========================================================================
// 3. HOMEPAGE (/)
// =========================================================================
{
  const featuredShortcuts = [
    { label: "McDonald's", href: '/restaurants/mcdonalds/' },
    { label: "Nando's", href: '/restaurants/nandos/' },
    { label: 'Greggs', href: '/restaurants/greggs/' },
    { label: 'Wagamama', href: '/restaurants/wagamama/' },
    { label: 'PizzaExpress', href: '/restaurants/pizza-express/' },
    { label: 'Dishoom', href: '/restaurants/dishoom/' },
  ];

  const HOME_FEATURED_SLUGS = [
    'mcdonalds',
    'nandos',
    'greggs',
    'wagamama',
    'pizza-express',
    'kfc',
    'dishoom',
    'five-guys',
    'costa-coffee',
    'dominos-pizza',
    'jd-wetherspoon',
    'subway',
  ];
  const homeFeatured = HOME_FEATURED_SLUGS.map((s) => restaurantBySlug.get(s)).filter(Boolean);
  const initialHomeCards = homeFeatured.length >= 12 ? homeFeatured.slice(0, 12) : restaurants.slice(0, 12);

  writePage(
    'home-cards.json',
    JSON.stringify(
      restaurants.map((r) => ({
        slug: r.slug,
        name: r.name,
        cuisine: r.cuisine,
        cuisineSlug: r.cuisineSlug,
        priceTier: r.priceTier,
        typicalSpend: r.typicalSpend,
        summary: r.summary,
        totalItems: r.stats?.totalItems || 0,
        avgMainPrice: r.stats?.avgMainPrice ?? null,
        priceLabel: priceStatLabel(r),
        avgCalories: r.stats?.avgCalories ?? null,
        veganCount: r.stats?.veganCount || 0,
        gfCount: r.stats?.gfCount || 0,
      }))
    )
  );

  const bodyHtml = `
  <section class="hero">
    <div class="container hero__grid">
      <div>
        <span class="eyebrow">UK Restaurant Menu Directory · Updated ${formatShortMonthYear(latestVerified)}</span>
        <h1 class="hero__title">Compare UK menus, <span>prices &amp; calories</span> before you order.</h1>
        <p class="hero__lead">
          Browse verified GBP menu prices, dish calorie counts, and vegan or gluten-free options across ${restaurants.length} popular UK restaurant chains — with a built-in Meal &amp; Calorie Builder on every menu.
        </p>

        <div class="search-box">
          <div class="search-box__bar">
            <svg class="search-box__icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input class="search-box__input" type="search" data-hero-search placeholder="Search chains, cuisines, or dishes..." autocomplete="off" aria-label="Search UK menus and dishes">
            <button class="search-box__clear" type="button" data-hero-clear aria-label="Clear search">×</button>
            <a class="btn btn--primary btn--sm" href="/restaurants/">Browse All</a>
          </div>
          <div class="search-dropdown" role="listbox" data-hero-dropdown></div>
        </div>

        <div class="shortcut-pills">
          ${featuredShortcuts.map((s) => `<a class="shortcut-pill" href="${s.href}">${esc(s.label)}</a>`).join('')}
        </div>

        <div class="hero__stats">
          <div>
            <div class="hero__stat-val">${restaurants.length}</div>
            <div class="hero__stat-label">UK Chains</div>
          </div>
          <div>
            <div class="hero__stat-val">${totalDishes.toLocaleString()}</div>
            <div class="hero__stat-label">Dishes Indexed</div>
          </div>
          <div>
            <div class="hero__stat-val">£${ukAvgMain.toFixed(2)}</div>
            <div class="hero__stat-label">Avg UK Main</div>
          </div>
        </div>
      </div>

      <div class="hero__visual">
        <div class="hero__photo-wrap">
          <img src="/images/hero-table.jpg" alt="Modern UK restaurant dining spread with sourdough pizza, craft burger, tacos, and handmade pasta" width="800" height="600">
        </div>
        <div class="hero__snapshot">
          <div>
            <div class="hero__snapshot-title">${CURRENT_YEAR} UK Chain Menu Price Index</div>
            <div class="hero__snapshot-sub">Best value avg main: <strong>${esc(cheapestChain.name)} (£${cheapestChain.stats.avgMainPrice.toFixed(2)})</strong></div>
          </div>
          <a class="btn btn--dark btn--sm" href="/uk-menu-price-index/">View Index →</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section section--subtle">
    <div class="container">
      <div class="section__head">
        <div>
          <span class="eyebrow">Explore by Cuisine</span>
          <h2 class="section__title">Browse UK chains by cuisine</h2>
        </div>
        <a class="btn btn--outline btn--sm" href="/cuisines/">All Cuisines →</a>
      </div>
      <div class="cuisine-grid">
        ${foodCuisines
          .map(
            (c) => `<a class="cuisine-card" href="/cuisines/${c.slug}/">
            <div class="cuisine-card__top">
              <span class="cuisine-card__count">${c.count} ${c.count === 1 ? 'chain' : 'chains'}</span>
            </div>
            <div>
              <h3 class="cuisine-card__title">${esc(c.name)}</h3>
              <div class="cuisine-card__meta">${c.totalDishes} dishes · avg £${c.avgMainPrice?.toFixed(2) ?? '—'}</div>
            </div>
            <span class="cuisine-card__arrow">Explore ${esc(c.name)} →</span>
          </a>`
          )
          .join('')}
      </div>

      <div class="section__head" style="margin-top:44px">
        <div>
          <span class="eyebrow">Venues, Travel &amp; Days Out</span>
          <h2 class="section__title">Arenas, Attractions, Travel &amp; Meal Deals</h2>
        </div>
      </div>
      <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
        ${
          airports.length
            ? `<a class="cuisine-card" href="/airports/">
            <div class="cuisine-card__top">
              <span class="cuisine-card__count">${airports.length} UK airports</span>
            </div>
            <div>
              <h3 class="cuisine-card__title">UK Airports</h3>
              <div class="cuisine-card__meta">Terminal guides · airside &amp; landside pint &amp; breakfast prices</div>
            </div>
            <span class="cuisine-card__arrow">Explore UK Airports →</span>
          </a>`
            : ''
        }
        ${
          airlines.length
            ? `<a class="cuisine-card" href="/airlines/">
            <div class="cuisine-card__top">
              <span class="cuisine-card__count">${airlines.length} airlines</span>
            </div>
            <div>
              <h3 class="cuisine-card__title">UK Airlines (In-Flight)</h3>
              <div class="cuisine-card__meta">Buy-on-board cafés, meal deals &amp; complimentary cabin guides</div>
            </div>
            <span class="cuisine-card__arrow">Explore In-Flight Menus →</span>
          </a>`
            : ''
        }
        ${
          trainStations.length
            ? `<a class="cuisine-card" href="/train-stations/">
            <div class="cuisine-card__top">
              <span class="cuisine-card__count">${trainStations.length} UK stations</span>
            </div>
            <div>
              <h3 class="cuisine-card__title">UK Train Stations</h3>
              <div class="cuisine-card__meta">Concourse pubs, grab-and-go &amp; station markup benchmarks</div>
            </div>
            <span class="cuisine-card__arrow">Explore Train Stations →</span>
          </a>`
            : ''
        }
        ${venueCategories
          .map((v) => {
            const label = VENUE_LABELS[v.slug] || v.name;
            return `<a class="cuisine-card" href="/${v.slug}/">
            <div class="cuisine-card__top">
              <span class="cuisine-card__count">${v.count} UK ${v.slug === 'meal-deals' ? 'chains' : 'venues'}</span>
            </div>
            <div>
              <h3 class="cuisine-card__title">${esc(label)}</h3>
              <div class="cuisine-card__meta">${v.totalDishes} menu items · avg £${v.avgMainPrice?.toFixed(2) ?? '—'}</div>
            </div>
            <span class="cuisine-card__arrow">Explore ${esc(label)} →</span>
          </a>`;
          })
          .join('')}
      </div>
    </div>
  </section>

  <section class="section" data-home-directory data-total-chains="${restaurants.length}">
    <div class="container">
      <div class="section__head">
        <div>
          <span class="eyebrow">Verified UK Menus</span>
          <h2 class="section__title">Popular restaurant menus</h2>
          <p class="section__desc">Showing up to 12 chains per category — every menu includes GBP prices, calorie counts, dietary tags, and an interactive bill &amp; calorie estimator.</p>
        </div>
        <a class="btn btn--outline btn--sm" href="/restaurants/">Open Full Directory →</a>
      </div>

      <div class="filter-bar">
        <div class="filter-pills">
          <button class="filter-pill is-active" type="button" data-filter-cuisine="all" data-filter-label="All UK">Featured (12 of ${restaurants.length})</button>
          ${cuisines
            .map((c) => `<button class="filter-pill" type="button" data-filter-cuisine="${c.slug}" data-filter-label="${esc(c.name)}">${esc(c.name)} (${c.count})</button>`)
            .join('')}
          <button class="filter-pill" type="button" data-filter-cuisine="vegan" data-filter-label="10+ Vegan">10+ Vegan Options</button>
          <button class="filter-pill" type="button" data-filter-cuisine="gf" data-filter-label="10+ Gluten-Free">10+ Gluten-Free</button>
          <button class="filter-pill" type="button" data-filter-cuisine="value" data-filter-label="Under £11.50 Avg">Under £11.50 Avg</button>
        </div>
        <div class="filter-count" data-filter-count>Showing ${initialHomeCards.length} featured of ${restaurants.length} chains</div>
      </div>

      <div class="cards-grid" data-home-grid>
        ${initialHomeCards.map(renderRestaurantCard).join('')}
      </div>

      <div style="margin-top:28px;text-align:center" data-home-more>
        <a class="btn btn--outline" href="/restaurants/">Browse all ${restaurants.length} UK chains →</a>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="spotlight">
        <div>
          <span class="eyebrow eyebrow--light">Live Data Benchmark</span>
          <h2 class="spotlight__title">UK Chain Menu Price &amp; Calorie Index</h2>
          <p class="spotlight__lead">
            Compare average main course prices, vegan and gluten-free menu depth, and typical meal calories across all ${restaurants.length} UK chains — plus estimate your group bill before booking.
          </p>
          <a class="btn btn--sage" href="/uk-menu-price-index/">Explore the Price Index →</a>
        </div>
        <div class="spotlight__stats">
          <div class="spotlight__stat">
            <div class="spotlight__stat-val">£${ukAvgMain.toFixed(2)}</div>
            <div class="spotlight__stat-label">Average UK chain main course</div>
          </div>
          <div class="spotlight__stat">
            <div class="spotlight__stat-val">${totalDishes.toLocaleString()}</div>
            <div class="spotlight__stat-label">Verified dishes with GBP &amp; kcal</div>
          </div>
          <div class="spotlight__stat">
            <div class="spotlight__stat-val">${esc(cheapestChain.name)}</div>
            <div class="spotlight__stat-label">Lowest avg main (£${cheapestChain.stats.avgMainPrice.toFixed(2)})</div>
          </div>
          <div class="spotlight__stat">
            <div class="spotlight__stat-val">${esc(mostVeganChain.name)}</div>
            <div class="spotlight__stat-label">Most vegan dishes (${mostVeganChain.stats.veganCount} items)</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  ${
    newsArticles.length
      ? `<section class="section">
    <div class="container">
      <div class="section__head">
        <div>
          <span class="eyebrow">UK Menu News &amp; Launches</span>
          <h2 class="section__title">Latest new menus, deals &amp; price changes</h2>
        </div>
        <a class="btn btn--outline btn--sm" href="/news/">All News →</a>
      </div>
      <div class="cards-grid">
        ${newsArticles
          .slice(0, 3)
          .map(
            (n) => `<a class="guide-card" href="/news/${n.slug}/">
            <div>
              <div class="guide-card__meta">${esc(n.category)} · ${formatDate(n.published)} · ${esc(n.status || n.readTime)}</div>
              <h3 class="guide-card__title" style="margin-top:10px">${esc(n.shortTitle || n.title)}</h3>
              <p class="guide-card__excerpt" style="margin-top:8px">${esc(n.excerpt)}</p>
            </div>
            <span class="restaurant-card__cta">Read Story →</span>
          </a>`
          )
          .join('')}
      </div>
    </div>
  </section>`
      : ''
  }

  <section class="section section--subtle">
    <div class="container">
      <div class="section__head">
        <div>
          <span class="eyebrow">Dining Guides</span>
          <h2 class="section__title">Smart eating-out guides</h2>
        </div>
        <a class="btn btn--outline btn--sm" href="/guides/">All Guides →</a>
      </div>
      <div class="cards-grid">
        ${guides
          .map(
            (g) => `<a class="guide-card" href="/guides/${g.slug}/">
            <div>
              <div class="guide-card__meta">${esc(g.category)} · ${esc(g.readTime)}</div>
              <h3 class="guide-card__title" style="margin-top:10px">${esc(g.title)}</h3>
              <p class="guide-card__excerpt" style="margin-top:8px">${esc(g.excerpt)}</p>
            </div>
            <span class="restaurant-card__cta">Read Guide →</span>
          </a>`
          )
          .join('')}
      </div>
    </div>
  </section>`;

  const homeLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'MenuFinder UK',
      url: SITE_URL,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${SITE_URL}/restaurants/?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'MenuFinder UK',
      url: SITE_URL,
      email: 'info@menufinder.co.uk',
    },
  ];

  writePage(
    'index.html',
    renderLayout({
      title: `MenuFinder UK — Restaurant Menus, Verified GBP Prices & Calories (${CURRENT_YEAR})`,
      description: `Compare UK restaurant menus, GBP prices, calorie counts, and vegan or gluten-free options across ${restaurants.length} popular chains and ${totalDishes.toLocaleString()} dishes.`,
      canonicalPath: '/',
      activeNav: '',
      jsonLd: homeLd,
      bodyHtml,
    })
  );
}

// =========================================================================
// 4. ALL RESTAURANTS DIRECTORY (/restaurants/)
// =========================================================================
{
  const bodyHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span><span>All Menus</span>
      </nav>
      <h1 class="page-band__title">All UK Restaurant Menus</h1>
      <p class="page-band__lead">Filter ${restaurants.length} UK chains by cuisine, dietary depth, and price tier, or sort by lowest average main price.</p>
    </div>
  </section>

  <section class="section" data-directory-page>
    <div class="container">
      <div class="dir-controls">
        <input type="search" data-dir-search placeholder="Filter by restaurant or cuisine..." aria-label="Filter restaurants">
        <select data-dir-cuisine aria-label="Filter by cuisine">
          <option value="all">All Cuisines</option>
          ${cuisines.map((c) => `<option value="${c.slug}">${esc(c.name)} (${c.count})</option>`).join('')}
        </select>
        <select data-dir-diet aria-label="Filter by dietary options">
          <option value="all">All Dietary</option>
          <option value="vegan">Has Vegan Options</option>
          <option value="gf">Has Gluten-Free Options</option>
        </select>
        <select data-dir-tier aria-label="Filter by price tier">
          <option value="all">Any Price Tier</option>
          <option value="£">£ (Budget / Fast-Casual)</option>
          <option value="££">££ (Mid-Range)</option>
          <option value="£££">£££ (Premium)</option>
        </select>
        <select data-dir-sort aria-label="Sort restaurants">
          <option value="name">Sort: A–Z</option>
          <option value="price-asc">Sort: Lowest Avg Main</option>
          <option value="price-desc">Sort: Highest Avg Main</option>
          <option value="dishes-desc">Sort: Most Dishes</option>
          <option value="vegan-desc">Sort: Most Vegan Options</option>
        </select>
      </div>

      <div class="filter-count" data-dir-count style="margin-bottom:18px">Showing ${restaurants.length} of ${restaurants.length} chains</div>

      <div class="cards-grid" data-dir-grid>
        ${restaurants.map(renderRestaurantCard).join('')}
      </div>
      ${renderFaqSection('UK Restaurant Menus Directory FAQs', [
        {
          q: 'How many UK restaurant chains are listed on MenuFinder?',
          a: `MenuFinder currently tracks ${restaurants.length} UK restaurant chains, cafés, pubs, and quick-service brands covering ${totalDishes.toLocaleString()} verified dishes with GBP prices and calorie counts.`,
        },
        {
          q: 'How often are UK restaurant menu prices verified?',
          a: `Menus are reviewed regularly against official UK brand websites, ordering apps, and in-store menus. Every restaurant page displays a "Prices verified" stamp (most recently updated ${formatMonthYear(latestVerified)}).`,
        },
        {
          q: 'Can I filter UK menus by vegan, gluten-free, or price tier?',
          a: 'Yes — use the search bar, cuisine dropdown, and price-tier selector above to filter chains, or click into any restaurant page to filter individual dishes by Vegetarian (V), Vegan (VG), Gluten-Free (GF), or Halal.',
        },
      ])}
    </div>
  </section>`;

  const dirFaqs = [
    {
      q: 'How many UK restaurant chains are listed on MenuFinder?',
      a: `MenuFinder currently tracks ${restaurants.length} UK restaurant chains, cafés, pubs, and quick-service brands covering ${totalDishes.toLocaleString()} verified dishes with GBP prices and calorie counts.`,
    },
    {
      q: 'How often are UK restaurant menu prices verified?',
      a: `Menus are reviewed regularly against official UK brand websites, ordering apps, and in-store menus. Every restaurant page displays a "Prices verified" stamp (most recently updated ${formatMonthYear(latestVerified)}).`,
    },
    {
      q: 'Can I filter UK menus by vegan, gluten-free, or price tier?',
      a: 'Yes — use the search bar, cuisine dropdown, and price-tier selector above to filter chains, or click into any restaurant page to filter individual dishes by Vegetarian (V), Vegan (VG), Gluten-Free (GF), or Halal.',
    },
  ];

  writePage(
    'restaurants/index.html',
    renderLayout({
      title: 'All UK Restaurant Menus & Prices Directory | MenuFinder',
      description: `Browse and filter ${restaurants.length} UK restaurant chain menus with verified GBP prices, calories, and dietary filters.`,
      canonicalPath: '/restaurants/',
      activeNav: 'restaurants',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Restaurants', item: `${SITE_URL}/restaurants/` },
          ],
        },
        ...makeFaqSchema(dirFaqs),
      ],
      bodyHtml,
    })
  );
}

// Shared helpers for restaurant pages and nested sub-pages
const DIET_SCHEMA_MAP = {
  V: 'https://schema.org/VegetarianDiet',
  VG: 'https://schema.org/VeganDiet',
  GF: 'https://schema.org/GlutenFreeDiet',
  Halal: 'https://schema.org/HalalDiet',
};

function renderDishRow(it, id) {
  const dietBadges = (it.dietary || [])
    .map((d) => {
      const cls = d === 'VG' ? 'badge--vg' : d === 'V' ? 'badge--v' : d === 'GF' ? 'badge--gf' : 'badge--cuisine';
      return `<span class="badge ${cls}">${esc(d)}</span>`;
    })
    .join('');
  const calBadge = it.caloriesText ? `<span class="badge badge--kcal">${esc(it.caloriesText)}</span>` : '';
  const extraBadges = (it.tags || [])
    .slice(0, 2)
    .map((t) => `<span class="badge badge--tag">${esc(t)}</span>`)
    .join('');
  const searchText = `${it.name} ${it.description || ''} ${(it.tags || []).join(' ')}`;

  return `<div class="dish-row"
    data-dish-row
    data-text="${esc(searchText)}"
    data-diet="${esc((it.dietary || []).join(','))}"
    data-kcal="${it.calories ?? 0}"
    data-price="${it.priceMin ?? 0}">
    <div>
      <h3 class="dish-row__name">${esc(it.name)}</h3>
      ${it.description ? `<p class="dish-row__desc">${esc(it.description)}</p>` : ''}
      <div class="badges">${calBadge}${dietBadges}${extraBadges}</div>
    </div>
    <div class="dish-row__right">
      <div class="dish-row__price">${esc(it.priceText || 'See in-store')}</div>
      ${
        typeof it.priceMin === 'number' && it.priceMin > 0
          ? `<button class="dish-add-btn" type="button" data-add-dish="${id}" data-dish-name="${esc(it.name)}" data-dish-price="${it.priceMin}" data-dish-kcal="${it.calories ?? 0}">+ Meal</button>`
          : ''
      }
    </div>
  </div>`;
}

function renderSubpageTabs(r, sub, activeTab) {
  if (!sub || (!sub.breakfast && !sub.deals && !sub.vegan)) return '';
  const tabs = [
    { key: 'full', label: 'Full Menu', href: `/restaurants/${r.slug}/` },
    sub.breakfast && { key: 'breakfast', label: 'Breakfast Menu', href: `/restaurants/${r.slug}/breakfast-menu/` },
    sub.deals && { key: 'deals', label: 'Deals & Saver Menu', href: `/restaurants/${r.slug}/deals/` },
    sub.vegan && { key: 'vegan', label: 'Vegetarian & Vegan', href: `/restaurants/${r.slug}/vegetarian-vegan/` },
  ].filter(Boolean);

  return `<nav class="subpage-tabs" aria-label="${esc(r.name)} menu guides">
    ${tabs
      .map(
        (t) =>
          `<a class="subpage-tab${t.key === activeTab ? ' is-active' : ''}" href="${t.href}"${t.key === activeTab ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`
      )
      .join('')}
  </nav>`;
}

function renderSubpageSidebarCard(r, sub, activeTab) {
  if (!sub || (!sub.breakfast && !sub.deals && !sub.vegan)) return '';
  const links = [
    { key: 'full', label: `Full ${r.name} Menu`, href: `/restaurants/${r.slug}/`, tag: `${r.stats?.totalItems || 0}` },
    sub.breakfast && { key: 'breakfast', label: 'Breakfast Menu & Hours', href: `/restaurants/${r.slug}/breakfast-menu/`, tag: sub.breakfast.cutOffTime || 'AM' },
    sub.deals && { key: 'deals', label: 'Deals & Saver Menu', href: `/restaurants/${r.slug}/deals/`, tag: '£' },
    sub.vegan && { key: 'vegan', label: 'Vegetarian & Vegan Menu', href: `/restaurants/${r.slug}/vegetarian-vegan/`, tag: `${r.stats?.veganCount || 0} VG` },
  ].filter((l) => l && l.key !== activeTab);

  if (!links.length) return '';
  return `<div class="sidebar-card">
    <div class="sidebar-card__title">More ${esc(r.name)} Guides</div>
    <ul class="toc-list">
      ${links.map((l) => `<li><a href="${l.href}">${esc(l.label)}<span>${esc(l.tag)}</span></a></li>`).join('')}
    </ul>
  </div>`;
}

function renderCenterParcsVenueTabs(activeSlug) {
  if (!centerParcsVenues.length) return '';
  const tabs = [
    { key: 'overview', label: 'All Restaurants', href: '/restaurants/center-parcs/' },
    ...centerParcsVenues.map((v) => ({
      key: v.slug,
      label: v.shortName || v.name,
      href: `/restaurants/center-parcs/${v.slug}/`,
    })),
  ];
  return `<nav class="subpage-tabs" aria-label="Center Parcs UK restaurants">
    ${tabs
      .map(
        (t) =>
          `<a class="subpage-tab${t.key === activeSlug ? ' is-active' : ''}" href="${t.href}"${t.key === activeSlug ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`
      )
      .join('')}
  </nav>`;
}

function renderCenterParcsVenueSidebar(activeSlug) {
  if (!centerParcsVenues.length) return '';
  const items = [
    ...(activeSlug !== 'overview'
      ? [{ label: 'Center Parcs Overview', href: '/restaurants/center-parcs/', tag: 'All 9' }]
      : []),
    ...centerParcsVenues
      .filter((v) => v.slug !== activeSlug)
      .map((v) => ({
        label: v.name,
        href: `/restaurants/center-parcs/${v.slug}/`,
        tag: v.typicalSpend,
      })),
  ];
  return `<div class="sidebar-card">
    <div class="sidebar-card__title">Center Parcs Restaurants</div>
    <ul class="toc-list">
      ${items.map((it) => `<li><a href="${it.href}">${esc(it.label)}<span>${esc(it.tag)}</span></a></li>`).join('')}
    </ul>
  </div>`;
}

function renderCenterParcsHubDirectory() {
  if (!centerParcsVenues.length) return '';
  return `<section class="editorial-box" id="center-parcs-restaurants" style="margin-bottom:28px">
    <h2>Browse All ${centerParcsVenues.length} Center Parcs UK Restaurants</h2>
    <p>Each on-village Center Parcs restaurant now has its own dedicated menu, prices, village availability, and booking tips page:</p>
    <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr));margin:16px 0 22px">
      ${centerParcsVenues
        .map((v) => {
          const itemCount = v.sections.reduce((acc, s) => acc + s.items.length, 0);
          return `<a class="cuisine-card" href="/restaurants/center-parcs/${esc(v.slug)}/" style="text-decoration:none">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
              <span class="badge badge--tier" style="font-size:11px">${esc(v.priceTier)}</span>
              <span style="font-size:12px;color:var(--ink-secondary);font-weight:600">${esc(v.typicalSpend)}</span>
            </div>
            <h3 style="margin:0 0 6px;font-size:16px;color:var(--ink-primary)">${esc(v.name)}</h3>
            <p style="margin:0 0 10px;font-size:13px;color:var(--ink-secondary);line-height:1.45">${esc(v.cuisineTag)} · ${itemCount} dishes</p>
            <span style="font-size:13px;font-weight:600;color:var(--accent-primary)">View full menu &amp; prices →</span>
          </a>`;
        })
        .join('')}
    </div>
    <div style="overflow-x:auto">
      <table class="data-table">
        <thead>
          <tr>
            <th>Restaurant</th>
            <th>Style</th>
            <th>Typical Spend</th>
            <th>Villages</th>
            <th>Full Menu</th>
          </tr>
        </thead>
        <tbody>
          ${centerParcsVenues
            .map(
              (v) => `<tr>
                <td><strong><a href="/restaurants/center-parcs/${esc(v.slug)}/">${esc(v.name)}</a></strong></td>
                <td>${esc(v.cuisineTag)}</td>
                <td>${esc(v.typicalSpend)}</td>
                <td>${esc(v.villages.startsWith('All 5') ? 'All 5 UK villages' : v.villages.split('(')[0].trim())}</td>
                <td><a href="/restaurants/center-parcs/${esc(v.slug)}/">Menu →</a></td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function buildMenuSectionSchema(sections) {
  return sections.map((sec) => ({
    '@type': 'MenuSection',
    name: sec.title,
    description: sec.description || undefined,
    hasMenuItem: sec.items.map((it) => {
      const diets = (it.dietary || []).map((d) => DIET_SCHEMA_MAP[d]).filter(Boolean);
      const hasMin = typeof it.priceMin === 'number' && it.priceMin > 0;
      const hasRange = hasMin && typeof it.priceMax === 'number' && it.priceMax > it.priceMin;
      const offer = hasMin
        ? {
            '@type': 'Offer',
            price: it.priceMin.toFixed(2),
            priceCurrency: 'GBP',
            ...(hasRange
              ? {
                  priceSpecification: {
                    '@type': 'PriceSpecification',
                    minPrice: it.priceMin.toFixed(2),
                    maxPrice: it.priceMax.toFixed(2),
                    priceCurrency: 'GBP',
                  },
                }
              : {}),
          }
        : undefined;
      return {
        '@type': 'MenuItem',
        name: it.name,
        description: it.description || undefined,
        offers: offer,
        nutrition:
          typeof it.calories === 'number' && it.calories > 0
            ? { '@type': 'NutritionInformation', calories: `${it.calories} kcal` }
            : undefined,
        suitableForDiet: diets.length ? (diets.length === 1 ? diets[0] : diets) : undefined,
      };
    }),
  }));
}

// =========================================================================
// 5. INDIVIDUAL RESTAURANT MENU PAGES (/restaurants/<slug>/)
// =========================================================================
for (const r of restaurants) {
  const s = r.stats || {};
  const sub = subpagesData[r.slug] || null;
  const usedUrls = new Set([`/restaurants/${r.slug}/`]);
  const linkedSummaryHtml = linkText(r.summary, usedUrls, r.cuisineSlug);
  const related = (r.relatedSlugs || [])
    .map((slug) => restaurantBySlug.get(slug))
    .filter(Boolean)
    .slice(0, 3);

  const dietarySummaryParts = [];
  if (s.vegetarianCount > 0) dietarySummaryParts.push(`${s.vegetarianCount} V`);
  if (s.veganCount > 0) dietarySummaryParts.push(`${s.veganCount} VG`);
  if (s.gfCount > 0) dietarySummaryParts.push(`${s.gfCount} GF`);

  let dishCounter = 0;
  const sectionsHtml = r.sections
    .map((sec) => {
      const itemsHtml = sec.items
        .map((it) => {
          dishCounter++;
          const id = `${r.slug}-${dishCounter}`;
          const dietBadges = (it.dietary || [])
            .map((d) => {
              const cls = d === 'VG' ? 'badge--vg' : d === 'V' ? 'badge--v' : d === 'GF' ? 'badge--gf' : 'badge--cuisine';
              return `<span class="badge ${cls}">${esc(d)}</span>`;
            })
            .join('');
          const calBadge = it.caloriesText ? `<span class="badge badge--kcal">${esc(it.caloriesText)}</span>` : '';
          const extraBadges = (it.tags || [])
            .slice(0, 2)
            .map((t) => `<span class="badge badge--tag">${esc(t)}</span>`)
            .join('');
          const searchText = `${it.name} ${it.description || ''} ${(it.tags || []).join(' ')}`;

          return `<div class="dish-row"
            data-dish-row
            data-text="${esc(searchText)}"
            data-diet="${esc((it.dietary || []).join(','))}"
            data-kcal="${it.calories ?? 0}"
            data-price="${it.priceMin ?? 0}">
            <div>
              <h3 class="dish-row__name">${esc(it.name)}</h3>
              ${it.description ? `<p class="dish-row__desc">${esc(it.description)}</p>` : ''}
              <div class="badges">${calBadge}${dietBadges}${extraBadges}</div>
            </div>
            <div class="dish-row__right">
              <div class="dish-row__price">${esc(it.priceText || 'See in-store')}</div>
              ${
                typeof it.priceMin === 'number' && it.priceMin > 0
                  ? `<button class="dish-add-btn" type="button" data-add-dish="${id}" data-dish-name="${esc(it.name)}" data-dish-price="${it.priceMin}" data-dish-kcal="${it.calories ?? 0}">+ Meal</button>`
                  : ''
              }
            </div>
          </div>`;
        })
        .join('');

      return `<section class="menu-section" id="${esc(sec.id)}" data-menu-section>
        <div class="menu-section__head">
          <h2 class="menu-section__title">${esc(sec.title)}</h2>
          <span class="menu-section__count">${sec.items.length} ${sec.items.length === 1 ? 'item' : 'items'}</span>
        </div>
        ${sec.description ? `<p class="menu-section__desc">${esc(sec.description)}</p>` : ''}
        <div class="dish-list">${itemsHtml}</div>
      </section>`;
    })
    .join('');

  // --- Upgrade #1: Data-backed Quick Picks (from real non-bulk menu items) ---
  const PICK_BULK_RE =
    /\b(box of|boxes|dozen|half dozen|6-pack|12-pack|24-pack|pack of|gift tin|tin of|party|platter|feast|bundle|sharing|share box|for two|for 2|for 3|for 4|family|bucket|by post|whole cake|celebration cake|giant cookie|hamper|catering|flask|tower|afternoon tea|selection box|multipack)\b/i;
  const PICK_DRINK_EXTRA_RE =
    /\b(drinks?|beverages?|cocktails?|wines?|beers?|ciders?|spirits?|soft drinks?|dips?|sauces?|extras?|toppings?|add-?ons?|condiments?|modifiers?)\b/i;
  const PICK_NON_MAIN_RE =
    /\b(drinks?|beverages?|cocktails?|wines?|beers?|ciders?|spirits?|soft drinks?|dips?|sauces?|extras?|toppings?|add-?ons?|condiments?|sides?|starters?|nibbles?|kids?|children|desserts?|puddings?|sweets?)\b/i;

  const isCafeChain = NON_MEAL_CUISINES.has(r.cuisineSlug);
  const flatItems = [];
  for (const sec of r.sections || []) {
    const secTitle = sec.title || '';
    for (const it of sec.items || []) {
      flatItems.push({
        secTitle,
        it,
        bulk: PICK_BULK_RE.test(`${secTitle} ${it.name || ''}`),
        drinkOrExtra: PICK_DRINK_EXTRA_RE.test(secTitle),
        nonMain: PICK_NON_MAIN_RE.test(secTitle),
      });
    }
  }

  const corePool = flatItems.filter((x) => !x.bulk && (isCafeChain ? !x.drinkOrExtra || r.cuisineSlug === 'bubble-tea' || r.cuisineSlug === 'coffee-shops-and-cafes' : !x.nonMain));
  const foodPool = flatItems.filter((x) => !x.bulk && (isCafeChain || !x.drinkOrExtra));
  const pickPool = corePool.length >= 3 ? corePool : foodPool;

  const minFloor = isCafeChain ? 1.75 : 5.0;
  const bestValuePick =
    [...pickPool]
      .filter((x) => typeof x.it.priceMin === 'number' && x.it.priceMin >= minFloor)
      .sort((a, b) => a.it.priceMin - b.it.priceMin)[0]?.it || null;

  const lightestPick =
    [...pickPool]
      .filter((x) => typeof x.it.calories === 'number' && x.it.calories >= 150 && x.it.calories <= 600)
      .sort((a, b) => a.it.calories - b.it.calories)[0]?.it || null;

  const veganPick =
    pickPool.find((x) => (x.it.dietary || []).includes('VG'))?.it ||
    foodPool.find((x) => (x.it.dietary || []).includes('VG'))?.it ||
    null;

  const gfPick =
    pickPool.find((x) => (x.it.dietary || []).includes('GF'))?.it ||
    foodPool.find((x) => (x.it.dietary || []).includes('GF'))?.it ||
    null;

  const quickPickCards = [
    bestValuePick && {
      label: isCafeChain ? 'Best-Value Item' : 'Best-Value Main',
      item: bestValuePick,
      badge: bestValuePick.priceText || (bestValuePick.priceMin ? `£${bestValuePick.priceMin.toFixed(2)}` : ''),
    },
    lightestPick && {
      label: 'Lightest Pick (≤ 600 kcal)',
      item: lightestPick,
      badge: `${lightestPick.calories} kcal`,
    },
    veganPick && {
      label: 'Vegan Pick',
      item: veganPick,
      badge: veganPick.priceText || 'VG',
    },
    gfPick && {
      label: 'Gluten-Free Pick',
      item: gfPick,
      badge: gfPick.priceText || 'GF',
    },
  ].filter(Boolean);

  const quickPicksHtml = quickPickCards.length >= 2
    ? `<section class="quick-picks" id="quick-picks" aria-label="Quick picks on the ${esc(r.name)} menu">
        <div class="quick-picks__head">
          <h2 class="quick-picks__title">Quick Picks at ${esc(r.name)}</h2>
          <span class="quick-picks__sub">Auto-picked from verified menu data</span>
        </div>
        <div class="quick-picks__grid">
          ${quickPickCards
            .map(
              (c) => `<div class="quick-pick-card">
              <div class="quick-pick-card__label">${esc(c.label)}</div>
              <div class="quick-pick-card__name">${esc(c.item.name)}</div>
              <div class="quick-pick-card__meta">
                ${c.item.priceText ? `<span>${esc(c.item.priceText)}</span>` : ''}
                ${c.item.caloriesText ? `<span>· ${esc(c.item.caloriesText)}</span>` : ''}
              </div>
            </div>`
            )
            .join('')}
        </div>
      </section>`
    : '';

  // --- Upgrade #2: Dietary & Allergen At-a-Glance Table ---
  const vegExamples = foodPool.filter((x) => (x.it.dietary || []).includes('V') || (x.it.dietary || []).includes('VG')).slice(0, 2).map((x) => x.it.name);
  const vgExamples = foodPool.filter((x) => (x.it.dietary || []).includes('VG')).slice(0, 2).map((x) => x.it.name);
  const gfExamples = foodPool.filter((x) => (x.it.dietary || []).includes('GF')).slice(0, 2).map((x) => x.it.name);
  const halalItems = flatItems.filter((x) => (x.it.dietary || []).includes('Halal'));
  const halalExamples = halalItems.slice(0, 2).map((x) => x.it.name);

  const dietaryTableHtml = `<section class="editorial-box" id="dietary-summary">
    <h2>Is ${esc(r.name)} Vegetarian, Vegan, Gluten-Free or Halal Friendly?</h2>
    <p>At-a-glance dietary breakdown compiled from ${s.totalItems || 0} listed ${esc(r.name)} UK menu items. Always double-check allergens and cross-contamination controls with staff before ordering.</p>
    <div class="data-table-wrap" style="margin-top:14px">
      <table class="data-table">
        <thead>
          <tr><th>Dietary Option</th><th>MenuFinder Count</th><th>Examples &amp; Notes</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Vegetarian (V)</strong></td>
            <td class="mono">${s.vegetarianCount > 0 ? `${s.vegetarianCount} items` : 'Limited / check in-store'}</td>
            <td>${vegExamples.length ? esc(vegExamples.join(', ')) : 'Check official allergen matrix before ordering'}</td>
          </tr>
          <tr>
            <td><strong>Vegan (VG)</strong></td>
            <td class="mono">${s.veganCount > 0 ? `${s.veganCount} items` : 'Not tagged'}</td>
            <td>${vgExamples.length ? esc(vgExamples.join(', ')) : 'Limited or no dedicated vegan mains listed — verify in-store'}</td>
          </tr>
          <tr>
            <td><strong>Gluten-Free (GF)</strong></td>
            <td class="mono">${s.gfCount > 0 ? `${s.gfCount} items` : 'Not tagged'}</td>
            <td>${gfExamples.length ? `${esc(gfExamples.join(', '))} (shared kitchens may carry trace gluten)` : 'No dedicated GF items tagged — check official allergen guide for coeliac safety'}</td>
          </tr>
          <tr>
            <td><strong>Halal</strong></td>
            <td class="mono">${halalItems.length > 0 ? `${halalItems.length} tagged items` : 'Varies / not certified'}</td>
            <td>${halalExamples.length ? `${esc(halalExamples.join(', '))} — confirm halal certification at your local UK branch` : 'Not tagged chain-wide — confirm halal sourcing directly with your local branch'}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>`;

  const editorialHtml = (r.editorialSections || [])
    .map(
      (ed) => `<section class="editorial-box" id="${esc(ed.id)}">
        <h2>${esc(ed.title)}</h2>
        ${(ed.paragraphs || []).map((p) => `<p>${linkText(p, usedUrls, r.cuisineSlug)}</p>`).join('')}
        ${ed.bullets?.length ? `<ul>${ed.bullets.map((b) => `<li>${linkText(b, usedUrls, r.cuisineSlug)}</li>`).join('')}</ul>` : ''}
      </section>`
    )
    .join('');

  // --- Upgrade #4: Auto-generated Data-Backed Pricing & Calorie FAQs ---
  const baseFaqs = Array.isArray(r.faqs) ? [...r.faqs] : [];
  const existingQText = baseFaqs.map((f) => (f.question || '').toLowerCase()).join(' | ');
  const under10Count = foodPool.filter((x) => typeof x.it.priceMin === 'number' && x.it.priceMin > 0 && x.it.priceMin <= 10).length;
  const under600FoodCount = foodPool.filter((x) => typeof x.it.calories === 'number' && x.it.calories > 0 && x.it.calories <= 600).length;
  const cheapestFood = [...foodPool]
    .filter((x) => typeof x.it.priceMin === 'number' && x.it.priceMin > 0)
    .sort((a, b) => a.it.priceMin - b.it.priceMin)
    .slice(0, 3);

  const autoFaqs = [];
  if (!/how much|typical meal|average.*cost|price range/.test(existingQText) && typeof s.avgMainPrice === 'number') {
    autoFaqs.push({
      question: `How much does a typical meal cost at ${r.name} in the UK?`,
      answer: `Typical spend at ${r.name} is ${r.typicalSpend} per person. Across the ${s.totalItems || 0} items listed on MenuFinder, individual prices range from £${(s.minPrice ?? 0).toFixed(2)} to £${(s.maxPrice ?? 0).toFixed(2)}, with an ${priceStatLabel(r).toLowerCase()} of £${s.avgMainPrice.toFixed(2)}. Regional high-street branches are generally cheaper than central London, airport, or delivery-app prices.`,
    });
  }
  if (!/cheapest|under £10|budget/.test(existingQText) && cheapestFood.length >= 2) {
    const cheapList = cheapestFood.map((x) => `${x.it.name} (${x.it.priceText || `£${x.it.priceMin.toFixed(2)}`})`).join(', ');
    autoFaqs.push({
      question: `What are the cheapest options on the ${r.name} UK menu?`,
      answer: `Entry-level items on the ${r.name} menu include ${cheapList}. In total, MenuFinder lists ${under10Count} food items priced at £10 or under — use the '≤ £12' filter above to browse budget-friendly picks.`,
    });
  }
  if (!/under 600|lowest calorie|how many.*vegan/.test(existingQText)) {
    const kcalPart = under600FoodCount > 0
      ? `${r.name} has ${under600FoodCount} listed food items at 600 kcal or under${s.avgCalories ? ` (average dish: ${s.avgCalories} kcal)` : ''}. `
      : `${r.name} does not publish full dish-by-dish calorie counts across all items online, so check in-venue nutrition guides for exact kcal. `;
    autoFaqs.push({
      question: `How many lighter (≤ 600 kcal), vegan, and gluten-free options does ${r.name} have?`,
      answer: `${kcalPart}For dietary requirements, MenuFinder currently tags ${s.vegetarianCount || 0} vegetarian, ${s.veganCount || 0} vegan, and ${s.gfCount || 0} gluten-free items — always confirm allergens directly with ${r.name} staff before ordering.`,
    });
  }

  const allFaqs = [...baseFaqs, ...autoFaqs];

  const faqsHtml = allFaqs.length
    ? `<section class="menu-section" id="faqs">
        <div class="menu-section__head">
          <h2 class="menu-section__title">${esc(r.name)} Menu &amp; Pricing FAQs</h2>
          <span class="menu-section__count">${allFaqs.length} questions</span>
        </div>
        <div class="faq-list">
          ${allFaqs
            .map(
              (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                <summary>${esc(f.question)}</summary>
                <p>${linkText(f.answer, usedUrls, r.cuisineSlug)}</p>
              </details>`
            )
            .join('')}
        </div>
      </section>`
    : '';

  const locationsHtml =
    r.cuisineSlug !== 'venues' && (r.locations?.summary || r.locations?.branches?.length)
      ? `<section class="editorial-box" id="locations">
          <h2>${esc(r.name)} UK Locations</h2>
          ${r.locations.summary ? `<p>${linkText(r.locations.summary, usedUrls, r.cuisineSlug)}</p>` : ''}
          ${
            r.locations.branches?.length
              ? `<ul>${r.locations.branches.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
              : ''
          }
        </section>`
      : '';

  const isVenue = VENUE_CATEGORY_SLUGS.has(r.cuisineSlug);
  const catHref = categoryUrl(r.cuisineSlug);

  const bodyHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span>
        ${isVenue ? '' : `<a href="/restaurants/">Restaurants</a><span>/</span>`}
        <a href="${catHref}">${esc(r.cuisine)}</a><span>/</span>
        <span>${esc(r.name)}</span>
      </nav>
      <div class="badges" style="margin-bottom:12px">
        <a class="badge badge--tier" href="${catHref}">${esc(r.cuisine)} · ${esc(r.priceTier)}</a>
        <time class="badge badge--verified" datetime="${esc(r.lastVerified)}">Prices verified ${formatMonthYear(r.lastVerified)}</time>
      </div>
      <h1 class="page-band__title">${esc(r.name)} Menu, Prices &amp; Calories</h1>
      <p class="page-band__lead">${linkedSummaryHtml}</p>
      ${r.slug === 'center-parcs' ? renderCenterParcsVenueTabs('overview') : renderSubpageTabs(r, sub, 'full')}

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">Dishes Listed</div>
          <div class="kpi-card__val">${s.totalItems || 0}</div>
          <div class="kpi-card__sub">Across ${s.totalSections || 0} menu sections</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">${priceStatLabel(r)} Price</div>
          <div class="kpi-card__val">${s.avgMainPrice ? `£${s.avgMainPrice.toFixed(2)}` : esc(r.typicalSpend)}</div>
          <div class="kpi-card__sub">Typical spend ${esc(r.typicalSpend)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Dietary Choice</div>
          <div class="kpi-card__val">${s.veganCount || 0} VG · ${s.gfCount || 0} GF</div>
          <div class="kpi-card__sub">${dietarySummaryParts.join(' / ') || 'Check allergen guide'}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Avg Dish Calories</div>
          <div class="kpi-card__val">${s.avgCalories ? `${s.avgCalories} kcal` : 'Varies'}</div>
          <div class="kpi-card__sub">Filter under 600 kcal below</div>
        </div>
      </div>

      <div class="disclaimer-callout" role="note" aria-label="Dietary and allergy disclaimer">
        <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
        <div>
          <span class="disclaimer-callout__label">Dietary, Allergy &amp; Price Disclaimer</span>
          <p class="disclaimer-callout__text">
            Menu items, GBP prices, calorie figures, and dietary tags (V, VG, GF) are compiled for reference only and may vary by UK branch or delivery app. Commercial kitchens carry a risk of cross-contamination — if you have severe allergies, intolerances, or coeliac disease, please verify all ingredients and allergens directly with ${esc(r.name)} staff or their official allergen guide before ordering.
          </p>
        </div>
      </div>
    </div>
  </section>

  <div data-menu-page>
    <div class="menu-toolbar">
      <div class="container menu-toolbar__inner">
        <div class="menu-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="search" data-dish-search placeholder="Search ${esc(r.name)} dishes..." aria-label="Search dishes on this menu">
        </div>
        <div class="filter-pills">
          <button class="filter-pill is-active" type="button" data-dish-filter="all">All</button>
          <button class="filter-pill" type="button" data-dish-filter="V">Vegetarian</button>
          <button class="filter-pill" type="button" data-dish-filter="VG">Vegan</button>
          <button class="filter-pill" type="button" data-dish-filter="GF">Gluten-Free</button>
          <button class="filter-pill" type="button" data-dish-filter="under600">≤ 600 kcal</button>
          <button class="filter-pill" type="button" data-dish-filter="under12">≤ £12</button>
        </div>
        <div class="filter-count" data-dish-count>Showing ${s.totalItems || 0} of ${s.totalItems || 0} dishes</div>
      </div>
    </div>

    <div class="container menu-layout">
      <div>
        ${r.slug === 'center-parcs' ? renderCenterParcsHubDirectory() : ''}
        ${quickPicksHtml}
        ${sectionsHtml}
        <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px">
          <div>
            <strong style="color:var(--ink-primary)">Spotted a price change at ${esc(r.name)}?</strong>
            <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(r.lastVerified)} — flag an update in 5 seconds.</span>
          </div>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=${encodeURIComponent(r.slug)}&amp;name=${encodeURIComponent(r.name)}">Flag a Price Change →</a>
        </div>
        ${editorialHtml}
        ${dietaryTableHtml}
        ${faqsHtml}
        ${locationsHtml}
      </div>

      <aside class="sidebar" aria-label="Menu tools and navigation">
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Meal &amp; Calorie Builder</div>
          <p class="meal-builder__empty" data-meal-empty>Tap <strong>+ Meal</strong> on any dish to calculate your estimated UK bill and total calories.</p>
          <div class="meal-builder__items" data-meal-items></div>
          <div class="meal-builder__totals" data-meal-totals style="display:none">
            <div>
              <div class="meal-builder__total-label">Est. Total</div>
              <div class="meal-builder__total-val" data-meal-cost>£0.00</div>
            </div>
            <div>
              <div class="meal-builder__total-label">Calories</div>
              <div class="meal-builder__total-val" data-meal-kcal>0 kcal</div>
            </div>
          </div>
          <button class="btn btn--sage btn--sm" type="button" data-meal-clear style="display:none;width:100%">Clear Meal</button>
        </div>

        ${r.slug === 'center-parcs' ? renderCenterParcsVenueSidebar('overview') : renderSubpageSidebarCard(r, sub, 'full')}

        <div class="sidebar-card">
          <div class="sidebar-card__title">Jump to Section</div>
          <ul class="toc-list">
            ${quickPicksHtml ? `<li><a href="#quick-picks">Quick Picks<span>${quickPickCards.length}</span></a></li>` : ''}
            ${r.sections.map((sec) => `<li><a href="#${esc(sec.id)}">${esc(sec.title)}<span>${sec.items.length}</span></a></li>`).join('')}
            <li><a href="#dietary-summary">Dietary Summary<span>4</span></a></li>
            ${allFaqs.length ? `<li><a href="#faqs">FAQs<span>${allFaqs.length}</span></a></li>` : ''}
            ${locationsHtml ? `<li><a href="#locations">UK Locations<span>→</span></a></li>` : ''}
          </ul>
        </div>

        <div class="sidebar-card">
          <div class="sidebar-card__title">Spotted a Price Change?</div>
          <p style="font-size:13.5px;color:var(--ink-secondary);margin:0 0 12px">Help keep ${esc(r.name)} UK prices &amp; calories accurate — flag it in 5 seconds.</p>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=${encodeURIComponent(r.slug)}&amp;name=${encodeURIComponent(r.name)}" style="width:100%">Flag an Update →</a>
        </div>
      </aside>
    </div>
  </div>

  ${
    related.length
      ? `<section class="section section--subtle">
          <div class="container">
            <div class="section__head">
              <div>
                <span class="eyebrow">Keep Exploring</span>
                <h2 class="section__title">Similar UK menus</h2>
              </div>
              <a class="btn btn--outline btn--sm" href="${catHref}">More ${esc(r.cuisine)} →</a>
            </div>
            <div class="cards-grid">${related.map(renderRestaurantCard).join('')}</div>
          </div>
        </section>`
      : ''
  }`;

  const uniformTitle = (() => {
    const full = `${r.name} Menu, Prices & Calories (${CURRENT_YEAR}) | MenuFinder`;
    return full.length <= 68 ? full : `${r.name} Menu, Prices & Calories (${CURRENT_YEAR})`;
  })();

  const DIET_SCHEMA_MAP = {
    V: 'https://schema.org/VegetarianDiet',
    VG: 'https://schema.org/VeganDiet',
    GF: 'https://schema.org/GlutenFreeDiet',
    Halal: 'https://schema.org/HalalDiet',
  };

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: uniformTitle,
      url: `${SITE_URL}/restaurants/${r.slug}/`,
      inLanguage: 'en-GB',
      dateModified: r.lastVerified,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: isVenue
        ? [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: r.cuisine, item: `${SITE_URL}${catHref}` },
            { '@type': 'ListItem', position: 3, name: r.name, item: `${SITE_URL}/restaurants/${r.slug}/` },
          ]
        : [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Restaurants', item: `${SITE_URL}/restaurants/` },
            { '@type': 'ListItem', position: 3, name: r.cuisine, item: `${SITE_URL}${catHref}` },
            { '@type': 'ListItem', position: 4, name: r.name, item: `${SITE_URL}/restaurants/${r.slug}/` },
          ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: r.name,
      servesCuisine: r.cuisine,
      priceRange: r.priceTier,
      url: `${SITE_URL}/restaurants/${r.slug}/`,
      hasMenu: {
        '@type': 'Menu',
        name: `${r.name} UK Menu`,
        url: `${SITE_URL}/restaurants/${r.slug}/`,
        inLanguage: 'en-GB',
        hasMenuSection: r.sections.map((sec) => ({
          '@type': 'MenuSection',
          name: sec.title,
          description: sec.description || undefined,
          hasMenuItem: sec.items.map((it) => {
            const diets = (it.dietary || []).map((d) => DIET_SCHEMA_MAP[d]).filter(Boolean);
            const hasMin = typeof it.priceMin === 'number' && it.priceMin > 0;
            const hasRange = hasMin && typeof it.priceMax === 'number' && it.priceMax > it.priceMin;
            const offer = hasMin
              ? {
                  '@type': 'Offer',
                  price: it.priceMin.toFixed(2),
                  priceCurrency: 'GBP',
                  ...(hasRange
                    ? {
                        priceSpecification: {
                          '@type': 'PriceSpecification',
                          minPrice: it.priceMin.toFixed(2),
                          maxPrice: it.priceMax.toFixed(2),
                          priceCurrency: 'GBP',
                        },
                      }
                    : {}),
                }
              : undefined;
            return {
              '@type': 'MenuItem',
              name: it.name,
              description: it.description || undefined,
              offers: offer,
              nutrition:
                typeof it.calories === 'number' && it.calories > 0
                  ? { '@type': 'NutritionInformation', calories: `${it.calories} kcal` }
                  : undefined,
              suitableForDiet: diets.length ? (diets.length === 1 ? diets[0] : diets) : undefined,
            };
          }),
        })),
      },
    },
  ];

  if (allFaqs.length) {
    jsonLd.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: allFaqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    });
  }

  const uniformDesc = (() => {
    const itemWord = NON_MEAL_CUISINES.has(r.cuisineSlug) ? 'items' : 'dishes';
    const pLabel = priceStatLabel(r).toLowerCase();
    const fullMonth = formatMonthYear(r.lastVerified);
    const shortMonth = formatShortMonthYear(r.lastVerified);
    const rangePart =
      typeof s.minPrice === 'number' && typeof s.maxPrice === 'number' && s.minPrice !== s.maxPrice
        ? ` from £${s.minPrice.toFixed(2)}–£${s.maxPrice.toFixed(2)}`
        : typeof s.avgMainPrice === 'number'
          ? ` around £${s.avgMainPrice.toFixed(2)}`
          : '';
    const avgPart = typeof s.avgMainPrice === 'number' ? ` (${pLabel} £${s.avgMainPrice.toFixed(2)})` : '';
    const dietBits = [];
    if (s.veganCount > 0) dietBits.push('vegan');
    if (s.gfCount > 0) dietBits.push('GF');
    const dietShort = dietBits.length ? `${dietBits.join(' & ')} filters` : 'allergen info';

    const make = (monthStr, includeAvg) => {
      const avg = includeAvg ? avgPart : '';
      if (s.avgCalories) {
        return `Full ${r.name} menu with calories & UK menu prices. Prices verified ${monthStr}: ${s.totalItems || 0} ${itemWord}${rangePart}${avg}, plus ${dietShort}.`;
      }
      return `Full ${r.name} menu & UK menu prices. Prices verified ${monthStr}: ${s.totalItems || 0} ${itemWord}${rangePart}${avg}, plus ${dietShort} & calorie info.`;
    };

    let desc = make(fullMonth, true);
    if (desc.length > 160) desc = make(shortMonth, true);
    if (desc.length > 160) desc = make(shortMonth, false);
    return desc;
  })();

  writePage(
    `restaurants/${r.slug}/index.html`,
    renderLayout({
      title: uniformTitle,
      description: uniformDesc,
      canonicalPath: `/restaurants/${r.slug}/`,
      activeNav: 'restaurants',
      jsonLd,
      bodyHtml,
      modifiedTime: r.lastVerified,
    })
  );
}

// =========================================================================
// 5B. NESTED RESTAURANT SUB-PAGES (/breakfast-menu/, /deals/, /vegetarian-vegan/)
// =========================================================================
for (const [slug, sub] of Object.entries(subpagesData)) {
  const r = restaurantBySlug.get(slug);
  if (!r) continue;
  const fullMonth = formatMonthYear(r.lastVerified);
  const shortMonth = formatShortMonthYear(r.lastVerified);
  const lastmod = r.lastVerified || latestVerified;

  const renderSubDisclaimer = (extraNote = '') => `
      <div class="disclaimer-callout" role="note" aria-label="Dietary and allergy disclaimer">
        <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
        <div>
          <span class="disclaimer-callout__label">Dietary, Allergy &amp; Price Disclaimer</span>
          <p class="disclaimer-callout__text">
            Menu items, GBP prices, calorie figures, and dietary tags (V, VG, GF) are compiled for reference only and may vary by UK branch or delivery app. ${extraNote ? `${esc(extraNote)} ` : ''}Commercial kitchens carry a risk of cross-contamination — if you have severe allergies, intolerances, or coeliac disease, please verify all ingredients, fryers, and allergens directly with ${esc(r.name)} staff or their official allergen guide before ordering.
          </p>
        </div>
      </div>`;

  const renderFlagCta = () => `
        <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px">
          <div>
            <strong style="color:var(--ink-primary)">Spotted a price or deal change at ${esc(r.name)}?</strong>
            <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(r.lastVerified)} — flag an update in 5 seconds.</span>
          </div>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=${encodeURIComponent(r.slug)}&amp;name=${encodeURIComponent(r.name)}">Flag a Price Change →</a>
        </div>`;

  const renderFaqBlock = (title, faqs, usedUrls) =>
    faqs?.length
      ? `<section class="menu-section" id="faqs">
          <div class="menu-section__head">
            <h2 class="menu-section__title">${esc(title)}</h2>
            <span class="menu-section__count">${faqs.length} questions</span>
          </div>
          <div class="faq-list">
            ${faqs
              .map(
                (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                  <summary>${esc(f.question)}</summary>
                  <p>${linkText(f.answer, usedUrls, r.cuisineSlug)}</p>
                </details>`
              )
              .join('')}
          </div>
        </section>`
      : '';

  const renderMealBuilderSidebar = () => `
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Meal &amp; Calorie Builder</div>
          <p class="meal-builder__empty" data-meal-empty>Tap <strong>+ Meal</strong> on any dish to calculate your estimated UK bill and total calories.</p>
          <div class="meal-builder__items" data-meal-items></div>
          <div class="meal-builder__totals" data-meal-totals style="display:none">
            <div>
              <div class="meal-builder__total-label">Est. Total</div>
              <div class="meal-builder__total-val" data-meal-cost>£0.00</div>
            </div>
            <div>
              <div class="meal-builder__total-label">Calories</div>
              <div class="meal-builder__total-val" data-meal-kcal>0 kcal</div>
            </div>
          </div>
          <button class="btn btn--sage btn--sm" type="button" data-meal-clear style="display:none;width:100%">Clear Meal</button>
        </div>`;

  // --- 1. BREAKFAST MENU SUB-PAGE (/restaurants/<slug>/breakfast-menu/) ---
  if (sub.breakfast) {
    const bf = sub.breakfast;
    const canonicalPath = `/restaurants/${r.slug}/breakfast-menu/`;
    const usedUrls = new Set([canonicalPath, `/restaurants/${r.slug}/`]);

    const bfSections = (r.sections || []).filter((sec) => /breakfast|morning/i.test(`${sec.id} ${sec.title}`));
    const coffeeSections = (r.sections || []).filter(
      (sec) => !bfSections.includes(sec) && /hot coffee|hot drinks|chai|espresso/i.test(sec.title)
    );
    const displaySections = [...bfSections, ...coffeeSections.slice(0, 1)];
    const bfItems = bfSections.flatMap((sec) => sec.items || []);
    const allDisplayedItems = displaySections.flatMap((sec) => sec.items || []);
    const bfKcalList = bfItems.map((it) => it.calories).filter((c) => typeof c === 'number' && c >= 20);
    const bfAvgKcal = bfKcalList.length ? Math.round(bfKcalList.reduce((a, b) => a + b, 0) / bfKcalList.length) : null;

    let counter = 0;
    const sectionsHtml = displaySections
      .map((sec) => {
        const itemsHtml = sec.items
          .map((it) => {
            counter++;
            return renderDishRow(it, `${r.slug}-bf-${counter}`);
          })
          .join('');
        return `<section class="menu-section" id="${esc(sec.id)}" data-menu-section>
          <div class="menu-section__head">
            <h2 class="menu-section__title">${esc(sec.title)}</h2>
            <span class="menu-section__count">${sec.items.length} ${sec.items.length === 1 ? 'item' : 'items'}</span>
          </div>
          ${sec.description ? `<p class="menu-section__desc">${esc(sec.description)}</p>` : ''}
          <div class="dish-list">${itemsHtml}</div>
        </section>`;
      })
      .join('');

    const dealsHtml = bf.deals?.length
      ? `<section class="menu-section" id="breakfast-deals">
          <div class="menu-section__head">
            <h2 class="menu-section__title">${esc(r.name)} Breakfast Deals &amp; Bundles</h2>
            <span class="menu-section__count">${bf.deals.length} morning offers</span>
          </div>
          <div class="deal-grid">
            ${bf.deals
              .map(
                (d) => `<article class="deal-card">
                  <div class="deal-card__head">
                    <h3 class="deal-card__title">${esc(d.title)}</h3>
                    <span class="deal-card__price">${esc(d.price)}</span>
                  </div>
                  <p class="deal-card__desc">${esc(d.details)}</p>
                </article>`
              )
              .join('')}
          </div>
        </section>`
      : '';

    const tipsHtml = bf.tips?.length
      ? `<section class="editorial-box" id="breakfast-tips">
          <h2>Morning Ordering Tips for ${esc(r.name)} UK</h2>
          <ul>${bf.tips.map((t) => `<li>${linkText(t, usedUrls, r.cuisineSlug)}</li>`).join('')}</ul>
        </section>`
      : '';

    const bodyHtml = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span>
          <a href="/restaurants/">Restaurants</a><span>/</span>
          <a href="/restaurants/${r.slug}/">${esc(r.name)}</a><span>/</span>
          <span>Breakfast Menu</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <a class="badge badge--tier" href="/restaurants/${r.slug}/">${esc(r.name)} · Breakfast</a>
          <time class="badge badge--verified" datetime="${esc(r.lastVerified)}">Prices verified ${fullMonth}</time>
        </div>
        <h1 class="page-band__title">${esc(r.name)} Breakfast Menu, Hours &amp; Prices</h1>
        <p class="page-band__lead">${linkText(bf.intro, usedUrls, r.cuisineSlug)}</p>
        ${renderSubpageTabs(r, sub, 'breakfast')}

        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Serving Hours</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(bf.servingHours)}</div>
            <div class="kpi-card__sub">Cut-off: ${esc(bf.cutOffTime)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Hot Breakfast</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(bf.cheapestHotItem)}</div>
            <div class="kpi-card__sub">UK branch prices may vary</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Breakfast Bundle</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(bf.bundlePrice)}</div>
            <div class="kpi-card__sub">Morning meal deal value</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Morning Items Listed</div>
            <div class="kpi-card__val">${bfItems.length}</div>
            <div class="kpi-card__sub">${bfAvgKcal ? `Avg ${bfAvgKcal} kcal per item` : `Verified ${shortMonth}`}</div>
          </div>
        </div>

        ${renderSubDisclaimer('Breakfast serving times and delivery cut-off windows can vary by UK branch.')}
      </div>
    </section>

    <div data-menu-page>
      <div class="menu-toolbar">
        <div class="container menu-toolbar__inner">
          <div class="menu-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input type="search" data-dish-search placeholder="Search ${esc(r.name)} breakfast items..." aria-label="Search breakfast items">
          </div>
          <div class="filter-pills">
            <button class="filter-pill is-active" type="button" data-dish-filter="all">All</button>
            <button class="filter-pill" type="button" data-dish-filter="V">Vegetarian</button>
            <button class="filter-pill" type="button" data-dish-filter="VG">Vegan</button>
            <button class="filter-pill" type="button" data-dish-filter="GF">Gluten-Free</button>
            <button class="filter-pill" type="button" data-dish-filter="under600">≤ 600 kcal</button>
            <button class="filter-pill" type="button" data-dish-filter="under12">≤ £12</button>
          </div>
          <div class="filter-count" data-dish-count>Showing ${allDisplayedItems.length} of ${allDisplayedItems.length} dishes</div>
        </div>
      </div>

      <div class="container menu-layout">
        <div>
          ${dealsHtml}
          ${sectionsHtml}
          ${renderFlagCta()}
          ${tipsHtml}
          ${renderFaqBlock(`${r.name} Breakfast FAQs`, bf.faqs, usedUrls)}
        </div>
        <aside class="sidebar" aria-label="Breakfast tools and navigation">
          ${renderMealBuilderSidebar()}
          ${renderSubpageSidebarCard(r, sub, 'breakfast')}
          <div class="sidebar-card">
            <div class="sidebar-card__title">Jump to Section</div>
            <ul class="toc-list">
              ${bf.deals?.length ? `<li><a href="#breakfast-deals">Breakfast Deals<span>${bf.deals.length}</span></a></li>` : ''}
              ${displaySections.map((sec) => `<li><a href="#${esc(sec.id)}">${esc(sec.title)}<span>${sec.items.length}</span></a></li>`).join('')}
              ${bf.tips?.length ? `<li><a href="#breakfast-tips">Ordering Tips<span>${bf.tips.length}</span></a></li>` : ''}
              ${bf.faqs?.length ? `<li><a href="#faqs">Breakfast FAQs<span>${bf.faqs.length}</span></a></li>` : ''}
            </ul>
          </div>
        </aside>
      </div>
    </div>`;

    const bfTitle = (() => {
      const full = `${r.name} Breakfast Menu, Hours & Prices (${CURRENT_YEAR}) | MenuFinder`;
      return full.length <= 68 ? full : `${r.name} Breakfast Menu, Hours & Prices (${CURRENT_YEAR})`;
    })();
    const bfDesc = (() => {
      const full = `${r.name} UK breakfast menu, serving hours (${bf.servingHours}) & prices. Verified ${fullMonth}: cheapest hot item ${bf.cheapestHotItem}, bundles ${bf.bundlePrice}.`;
      if (full.length <= 160) return full;
      const med = `${r.name} UK breakfast menu & prices (cut-off ${bf.cutOffTime}). Verified ${shortMonth}: ${bf.cheapestHotItem}, bundles ${bf.bundlePrice}, plus kcal.`;
      return med.length <= 160 ? med : `${r.name} UK breakfast menu, cut-off time (${bf.cutOffTime}), prices & calories. Verified ${shortMonth}.`;
    })();

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: bfTitle,
        url: `${SITE_URL}${canonicalPath}`,
        inLanguage: 'en-GB',
        dateModified: r.lastVerified,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Restaurants', item: `${SITE_URL}/restaurants/` },
          { '@type': 'ListItem', position: 3, name: r.name, item: `${SITE_URL}/restaurants/${r.slug}/` },
          { '@type': 'ListItem', position: 4, name: 'Breakfast Menu', item: `${SITE_URL}${canonicalPath}` },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Restaurant',
        name: r.name,
        servesCuisine: r.cuisine,
        priceRange: r.priceTier,
        url: `${SITE_URL}/restaurants/${r.slug}/`,
        hasMenu: {
          '@type': 'Menu',
          name: `${r.name} UK Breakfast Menu`,
          url: `${SITE_URL}${canonicalPath}`,
          inLanguage: 'en-GB',
          hasMenuSection: buildMenuSectionSchema(displaySections),
        },
      },
      ...(bf.faqs?.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: bf.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ];

    writePage(
      `restaurants/${r.slug}/breakfast-menu/index.html`,
      renderLayout({
        title: bfTitle,
        description: bfDesc,
        canonicalPath,
        activeNav: 'restaurants',
        jsonLd,
        bodyHtml,
        modifiedTime: r.lastVerified,
      })
    );
    subpageSitemapEntries.push({ url: canonicalPath, lastmod });
  }

  // --- 2. DEALS & SAVER MENU SUB-PAGE (/restaurants/<slug>/deals/) ---
  if (sub.deals) {
    const dl = sub.deals;
    const canonicalPath = `/restaurants/${r.slug}/deals/`;
    const usedUrls = new Set([canonicalPath, `/restaurants/${r.slug}/`]);

    // Pull cheapest regular food items (≤ £10) from the chain's verified menu
    const valueItems = (r.sections || [])
      .flatMap((sec) =>
        (sec.items || []).map((it) => ({ secTitle: sec.title, it }))
      )
      .filter(
        ({ secTitle, it }) =>
          typeof it.priceMin === 'number' &&
          it.priceMin > 0 &&
          it.priceMin <= 10 &&
          !/dip|sauce|extra|topping|condiment/i.test(secTitle)
      )
      .sort((a, b) => a.it.priceMin - b.it.priceMin)
      .slice(0, 12);

    let counter = 0;
    const valueItemsHtml = valueItems.length
      ? `<section class="menu-section" id="cheapest-items" data-menu-section>
          <div class="menu-section__head">
            <h2 class="menu-section__title">Cheapest ${esc(r.name)} Menu Items (Under £10)</h2>
            <span class="menu-section__count">${valueItems.length} picks</span>
          </div>
          <p class="menu-section__desc">Lowest-priced regular items currently listed on MenuFinder's <a class="inline-link" href="/restaurants/${r.slug}/">full ${esc(r.name)} UK menu</a>.</p>
          <div class="dish-list">
            ${valueItems
              .map(({ it }) => {
                counter++;
                return renderDishRow(it, `${r.slug}-dl-${counter}`);
              })
              .join('')}
          </div>
        </section>`
      : '';

    const offersHtml = dl.offers?.length
      ? `<section class="menu-section" id="current-offers">
          <div class="menu-section__head">
            <h2 class="menu-section__title">Current ${esc(r.name)} UK Deals &amp; Offers</h2>
            <span class="menu-section__count">${dl.offers.length} active deals</span>
          </div>
          <div class="deal-grid">
            ${dl.offers
              .map(
                (o) => `<article class="deal-card">
                  <div class="deal-card__head">
                    <h3 class="deal-card__title">${esc(o.name)}</h3>
                    <span class="deal-card__price">${esc(o.priceText)}</span>
                  </div>
                  <div class="deal-card__meta">
                    <span class="badge badge--tag">${esc(o.availability)}</span>
                    <span class="badge ${o.requiresApp ? 'badge--cuisine' : 'badge--vg'}">${o.requiresApp ? 'App / Code Required' : 'Available In-Store'}</span>
                  </div>
                  <p class="deal-card__desc">${esc(o.details)}</p>
                </article>`
              )
              .join('')}
          </div>
        </section>`
      : '';

    const tipsHtml = dl.savingTips?.length
      ? `<section class="editorial-box" id="saving-tips">
          <h2>How to Save Money at ${esc(r.name)} UK</h2>
          <ul>${dl.savingTips.map((t) => `<li>${linkText(t, usedUrls, r.cuisineSlug)}</li>`).join('')}</ul>
        </section>`
      : '';

    const bodyHtml = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span>
          <a href="/restaurants/">Restaurants</a><span>/</span>
          <a href="/restaurants/${r.slug}/">${esc(r.name)}</a><span>/</span>
          <span>Deals &amp; Offers</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <a class="badge badge--tier" href="/restaurants/${r.slug}/">${esc(r.name)} · Deals &amp; Savers</a>
          <time class="badge badge--verified" datetime="${esc(r.lastVerified)}">Deals verified ${fullMonth}</time>
        </div>
        <h1 class="page-band__title">${esc(r.name)} Deals, Saver Menu &amp; App Offers</h1>
        <p class="page-band__lead">${linkText(dl.intro, usedUrls, r.cuisineSlug)}</p>
        ${renderSubpageTabs(r, sub, 'deals')}

        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Saver Floor Price</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(dl.floorPrice)}</div>
            <div class="kpi-card__sub">Entry-level UK menu price</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Recurring Deals</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(dl.recurringDeals)}</div>
            <div class="kpi-card__sub">Weekly &amp; set-menu offers</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">App Codes Required?</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(dl.appRequired)}</div>
            <div class="kpi-card__sub">How to redeem in the UK</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Loyalty Scheme</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(dl.loyaltyScheme)}</div>
            <div class="kpi-card__sub">Rewards &amp; member perks</div>
          </div>
        </div>

        ${renderSubDisclaimer('Promotional prices, weekday clubs, and app vouchers vary by participating UK branch and exclude most airports or motorway service stations.')}
      </div>
    </section>

    <div data-menu-page>
      <div class="container menu-layout" style="padding-top:28px">
        <div>
          ${offersHtml}
          ${valueItemsHtml}
          ${renderFlagCta()}
          ${tipsHtml}
          ${renderFaqBlock(`${r.name} Deals &amp; Loyalty FAQs`, dl.faqs, usedUrls)}
        </div>
        <aside class="sidebar" aria-label="Deals tools and navigation">
          ${renderMealBuilderSidebar()}
          ${renderSubpageSidebarCard(r, sub, 'deals')}
          <div class="sidebar-card">
            <div class="sidebar-card__title">Jump to Section</div>
            <ul class="toc-list">
              ${dl.offers?.length ? `<li><a href="#current-offers">Current Offers<span>${dl.offers.length}</span></a></li>` : ''}
              ${valueItems.length ? `<li><a href="#cheapest-items">Cheapest Items<span>${valueItems.length}</span></a></li>` : ''}
              ${dl.savingTips?.length ? `<li><a href="#saving-tips">Money-Saving Tips<span>${dl.savingTips.length}</span></a></li>` : ''}
              ${dl.faqs?.length ? `<li><a href="#faqs">Deals FAQs<span>${dl.faqs.length}</span></a></li>` : ''}
            </ul>
          </div>
        </aside>
      </div>
    </div>`;

    const dlTitle = (() => {
      const full = `${r.name} Deals, Saver Menu & App Offers (${CURRENT_YEAR}) | MenuFinder`;
      return full.length <= 68 ? full : `${r.name} Deals, Saver Menu & Offers (${CURRENT_YEAR})`;
    })();
    const dlDesc = (() => {
      const full = `${r.name} UK deals, saver menu (from ${dl.floorPrice}), app offers & ${dl.loyaltyScheme}. Verified ${fullMonth}: ${dl.recurringDeals}.`;
      if (full.length <= 160) return full;
      const med = `${r.name} UK deals & saver menu from ${dl.floorPrice}. Verified ${shortMonth}: recurring weekday offers, app codes & ${dl.loyaltyScheme}.`;
      return med.length <= 160 ? med : `${r.name} UK deals, saver menu prices, weekday offers & loyalty perks. Verified ${shortMonth}.`;
    })();

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: dlTitle,
        url: `${SITE_URL}${canonicalPath}`,
        inLanguage: 'en-GB',
        dateModified: r.lastVerified,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Restaurants', item: `${SITE_URL}/restaurants/` },
          { '@type': 'ListItem', position: 3, name: r.name, item: `${SITE_URL}/restaurants/${r.slug}/` },
          { '@type': 'ListItem', position: 4, name: 'Deals & Offers', item: `${SITE_URL}${canonicalPath}` },
        ],
      },
      ...(dl.faqs?.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: dl.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ];

    writePage(
      `restaurants/${r.slug}/deals/index.html`,
      renderLayout({
        title: dlTitle,
        description: dlDesc,
        canonicalPath,
        activeNav: 'restaurants',
        jsonLd,
        bodyHtml,
        modifiedTime: r.lastVerified,
      })
    );
    subpageSitemapEntries.push({ url: canonicalPath, lastmod });
  }

  // --- 3. VEGETARIAN & VEGAN SUB-PAGE (/restaurants/<slug>/vegetarian-vegan/) ---
  if (sub.vegan) {
    const vg = sub.vegan;
    const canonicalPath = `/restaurants/${r.slug}/vegetarian-vegan/`;
    const usedUrls = new Set([canonicalPath, `/restaurants/${r.slug}/`]);

    const vegSections = (r.sections || [])
      .map((sec) => ({
        ...sec,
        items: (sec.items || []).filter((it) => {
          const d = it.dietary || [];
          return d.includes('V') || d.includes('VG');
        }),
      }))
      .filter((sec) => sec.items.length > 0);

    const allVegItems = vegSections.flatMap((sec) => sec.items);
    const vCount = allVegItems.filter((it) => (it.dietary || []).includes('V')).length;
    const vgCount = allVegItems.filter((it) => (it.dietary || []).includes('VG')).length;
    const under600Veggie = allVegItems.filter((it) => typeof it.calories === 'number' && it.calories > 0 && it.calories <= 600).length;

    const NON_MAIN_SEC_RE = /drink|beverage|coffee|tea|iced|cold|dip|sauce|extra|side|dessert|sweet|cake|pastry|cookie|kids/i;
    const vegMainItems = vegSections
      .filter((sec) => !NON_MAIN_SEC_RE.test(sec.title))
      .flatMap((sec) => sec.items);
    const meatFreeMainsCount = vegMainItems.length || allVegItems.length;

    const cheapestVeganFood =
      vegSections
        .filter((sec) => !NON_MAIN_SEC_RE.test(sec.title))
        .flatMap((sec) => sec.items)
        .filter((it) => (it.dietary || []).includes('VG') && typeof it.priceMin === 'number' && it.priceMin > 0)
        .sort((a, b) => a.priceMin - b.priceMin)[0] ||
      vegSections
        .filter((sec) => !/drink|beverage|coffee|tea|iced|cold|dip|sauce|extra/i.test(sec.title))
        .flatMap((sec) => sec.items)
        .filter((it) => (it.dietary || []).includes('VG') && typeof it.priceMin === 'number' && it.priceMin > 0)
        .sort((a, b) => a.priceMin - b.priceMin)[0] ||
      allVegItems
        .filter((it) => (it.dietary || []).includes('VG') && typeof it.priceMin === 'number' && it.priceMin > 0)
        .sort((a, b) => a.priceMin - b.priceMin)[0] ||
      null;

    const cheapestVeganLabel = cheapestVeganFood
      ? `${cheapestVeganFood.name} (${cheapestVeganFood.priceText || `£${cheapestVeganFood.priceMin.toFixed(2)}`})`
      : 'Check in-store options';

    let counter = 0;
    const sectionsHtml = vegSections
      .map((sec) => {
        const itemsHtml = sec.items
          .map((it) => {
            counter++;
            return renderDishRow(it, `${r.slug}-vg-${counter}`);
          })
          .join('');
        return `<section class="menu-section" id="${esc(sec.id)}" data-menu-section>
          <div class="menu-section__head">
            <h2 class="menu-section__title">${esc(sec.title)}</h2>
            <span class="menu-section__count">${sec.items.length} ${sec.items.length === 1 ? 'item' : 'items'}</span>
          </div>
          <div class="dish-list">${itemsHtml}</div>
        </section>`;
      })
      .join('');

    const tipsHtml = vg.orderingTips?.length
      ? `<section class="editorial-box" id="vegan-tips">
          <h2>Vegetarian &amp; Vegan Ordering Tips at ${esc(r.name)}</h2>
          <ul>${vg.orderingTips.map((t) => `<li>${linkText(t, usedUrls, r.cuisineSlug)}</li>`).join('')}</ul>
        </section>`
      : '';

    const bodyHtml = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span>
          <a href="/restaurants/">Restaurants</a><span>/</span>
          <a href="/restaurants/${r.slug}/">${esc(r.name)}</a><span>/</span>
          <span>Vegetarian &amp; Vegan Menu</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <a class="badge badge--tier" href="/restaurants/${r.slug}/">${esc(r.name)} · Veggie &amp; Vegan</a>
          <time class="badge badge--verified" datetime="${esc(r.lastVerified)}">Prices verified ${fullMonth}</time>
        </div>
        <h1 class="page-band__title">${esc(r.name)} Vegetarian &amp; Vegan Menu, Prices &amp; Calories</h1>
        <p class="page-band__lead">${linkText(vg.intro, usedUrls, r.cuisineSlug)}</p>
        ${renderSubpageTabs(r, sub, 'vegan')}

        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Meat-Free &amp; Vegan</div>
            <div class="kpi-card__val">${allVegItems.length} items</div>
            <div class="kpi-card__sub">${meatFreeMainsCount} mains · ${vgCount} vegan (VG) · ${vCount} veggie (V)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Vegan Main</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(cheapestVeganLabel)}</div>
            <div class="kpi-card__sub">Lowest-priced VG main on menu</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Kitchen &amp; Fryer Note</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(vg.caveatShort)}</div>
            <div class="kpi-card__sub">${esc(vg.certification)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Lighter Veggie Picks</div>
            <div class="kpi-card__val">${under600Veggie} items</div>
            <div class="kpi-card__sub">≤ 600 kcal meat-free options</div>
          </div>
        </div>

        ${renderSubDisclaimer('Cross-contamination, shared fryers, grills, and ovens vary by UK branch — always check cooking methods in-store before ordering.')}
      </div>
    </section>

    <div data-menu-page>
      <div class="menu-toolbar">
        <div class="container menu-toolbar__inner">
          <div class="menu-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input type="search" data-dish-search placeholder="Search ${esc(r.name)} veggie &amp; vegan dishes..." aria-label="Search vegetarian and vegan dishes">
          </div>
          <div class="filter-pills">
            <button class="filter-pill is-active" type="button" data-dish-filter="all">All Meat-Free</button>
            <button class="filter-pill" type="button" data-dish-filter="VG">Vegan Only (VG)</button>
            <button class="filter-pill" type="button" data-dish-filter="V">Vegetarian (V)</button>
            <button class="filter-pill" type="button" data-dish-filter="GF">Gluten-Free</button>
            <button class="filter-pill" type="button" data-dish-filter="under600">≤ 600 kcal</button>
            <button class="filter-pill" type="button" data-dish-filter="under12">≤ £12</button>
          </div>
          <div class="filter-count" data-dish-count>Showing ${allVegItems.length} of ${allVegItems.length} dishes</div>
        </div>
      </div>

      <div class="container menu-layout">
        <div>
          <div class="caveat-callout" id="kitchen-caveats" role="note">
            <h2 class="caveat-callout__title">Cross-Contamination &amp; Kitchen Caveats (${esc(r.name)} UK)</h2>
            <p class="caveat-callout__text">${esc(vg.cookingCaveats)}</p>
          </div>
          ${sectionsHtml}
          ${renderFlagCta()}
          ${tipsHtml}
          ${renderFaqBlock(`${r.name} Vegetarian &amp; Vegan FAQs`, vg.faqs, usedUrls)}
        </div>
        <aside class="sidebar" aria-label="Vegetarian and vegan menu tools">
          ${renderMealBuilderSidebar()}
          ${renderSubpageSidebarCard(r, sub, 'vegan')}
          <div class="sidebar-card">
            <div class="sidebar-card__title">Jump to Section</div>
            <ul class="toc-list">
              <li><a href="#kitchen-caveats">Kitchen &amp; Fryer Notes<span>!</span></a></li>
              ${vegSections.map((sec) => `<li><a href="#${esc(sec.id)}">${esc(sec.title)}<span>${sec.items.length}</span></a></li>`).join('')}
              ${vg.orderingTips?.length ? `<li><a href="#vegan-tips">Ordering Tips<span>${vg.orderingTips.length}</span></a></li>` : ''}
              ${vg.faqs?.length ? `<li><a href="#faqs">Veggie &amp; Vegan FAQs<span>${vg.faqs.length}</span></a></li>` : ''}
            </ul>
          </div>
        </aside>
      </div>
    </div>`;

    const vgTitle = (() => {
      const full = `${r.name} Vegetarian & Vegan Menu, Prices & Calories (${CURRENT_YEAR}) | MenuFinder`;
      if (full.length <= 68) return full;
      const med = `${r.name} Vegetarian & Vegan Menu & Prices (${CURRENT_YEAR}) | MenuFinder`;
      return med.length <= 68 ? med : `${r.name} Vegetarian & Vegan Menu & Prices (${CURRENT_YEAR})`;
    })();
    const vgDesc = (() => {
      const full = `${r.name} UK vegetarian & vegan menu (${allVegItems.length} meat-free items, ${vgCount} vegan) with prices & calories. Verified ${fullMonth}: ${cheapestVeganLabel} + fryer notes.`;
      if (esc(full).length <= 160) return full;
      const med = `${r.name} UK vegan & vegetarian menu (${vgCount} VG, ${allVegItems.length} meat-free) with prices & calories. Verified ${shortMonth}, plus fryer caveats.`;
      return esc(med).length <= 160 ? med : `${r.name} UK vegetarian & vegan menu with prices, calories & fryer caveats. Verified ${shortMonth}.`;
    })();

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: vgTitle,
        url: `${SITE_URL}${canonicalPath}`,
        inLanguage: 'en-GB',
        dateModified: r.lastVerified,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
          { '@type': 'ListItem', position: 2, name: 'Restaurants', item: `${SITE_URL}/restaurants/` },
          { '@type': 'ListItem', position: 3, name: r.name, item: `${SITE_URL}/restaurants/${r.slug}/` },
          { '@type': 'ListItem', position: 4, name: 'Vegetarian & Vegan Menu', item: `${SITE_URL}${canonicalPath}` },
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Restaurant',
        name: r.name,
        servesCuisine: r.cuisine,
        priceRange: r.priceTier,
        url: `${SITE_URL}/restaurants/${r.slug}/`,
        hasMenu: {
          '@type': 'Menu',
          name: `${r.name} UK Vegetarian & Vegan Menu`,
          url: `${SITE_URL}${canonicalPath}`,
          inLanguage: 'en-GB',
          hasMenuSection: buildMenuSectionSchema(vegSections),
        },
      },
      ...(vg.faqs?.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: vg.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ];

    writePage(
      `restaurants/${r.slug}/vegetarian-vegan/index.html`,
      renderLayout({
        title: vgTitle,
        description: vgDesc,
        canonicalPath,
        activeNav: 'restaurants',
        jsonLd,
        bodyHtml,
        modifiedTime: r.lastVerified,
      })
    );
    subpageSitemapEntries.push({ url: canonicalPath, lastmod });
  }
}

// =========================================================================
// 5B. CENTER PARCS ON-VILLAGE RESTAURANT SUB-PAGES
//     (/restaurants/center-parcs/<venue-slug>/)
// =========================================================================
for (const v of centerParcsVenues) {
  const canonicalPath = `/restaurants/center-parcs/${v.slug}/`;
  const lastmod = v.lastVerified || '2026-12-30';
  const totalItems = v.sections.reduce((acc, sec) => acc + sec.items.length, 0);
  const allItems = v.sections.flatMap((sec) => sec.items);
  const vgCount = allItems.filter((it) => (it.dietary || []).includes('VG')).length;
  const gfCount = allItems.filter((it) => (it.dietary || []).includes('GF')).length;

  const pageTitle = `${v.name} Center Parcs Menu & Prices UK (${CURRENT_YEAR}) | MenuFinder`;
  const pageDesc = `Full ${v.name} at Center Parcs UK menu & ${CURRENT_YEAR} prices (${v.typicalSpend} typical spend). ${totalItems} dishes, village availability, opening hours, and booking tips.`;

  let itemIdx = 0;
  const sectionsHtml = v.sections
    .map(
      (sec) => `
      <section class="menu-section" id="${esc(sec.id)}">
        <div class="menu-section__head">
          <h2>${esc(sec.title)}</h2>
          <span class="menu-section__count">${sec.items.length} ${sec.items.length === 1 ? 'item' : 'items'}</span>
        </div>
        ${sec.description ? `<p class="menu-section__desc">${esc(sec.description)}</p>` : ''}
        <div class="dish-list">
          ${sec.items.map((it) => renderDishRow(it, `cp-${v.slug}-${++itemIdx}`)).join('')}
        </div>
      </section>`
    )
    .join('');

  const highStreetCallout = v.highStreetSlug
    ? `<div class="editorial-box" style="margin-top:20px;border-left:4px solid var(--accent-primary)">
        <h2>Comparing Center Parcs vs. High-Street ${esc(v.highStreetName)}?</h2>
        <p>Center Parcs branches operate under bespoke holiday-village pricing and usually exclude national vouchers, Tastecard, and Kids Eat Free promotions. Compare standard UK branch prices and calorie counts on our <a href="/restaurants/${esc(v.highStreetSlug)}/"><strong>${esc(v.highStreetName)} Full Menu &amp; Prices →</strong></a></p>
      </div>`
    : '';

  const tipsHtml = v.tips?.length
    ? `<section class="editorial-box" id="village-tips">
        <h2>Village Availability, Booking &amp; Saving Tips</h2>
        <p><strong>Villages:</strong> ${esc(v.villages)}<br><strong>Opening Hours:</strong> ${esc(v.openingHours)}<br><strong>Family Facilities:</strong> ${esc(v.familyFeatures)}</p>
        <ul>${v.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <p style="margin-top:12px">Planning your full Center Parcs break? Compare all 9 on-village venues on our <a href="/restaurants/center-parcs/">Center Parcs Dining Hub</a> or browse other UK resorts in <a href="/holiday-parks/">Holiday Parks</a>.</p>
      </section>`
    : '';

  const faqsHtml = v.faqs?.length
    ? `<section class="editorial-box" id="faqs">
        <h2>${esc(v.name)} Center Parcs FAQs</h2>
        <div class="faq-list">
          ${v.faqs
            .map(
              (f) => `<details class="faq-item">
                <summary>${esc(f.question)}</summary>
                <p>${esc(f.answer)}</p>
              </details>`
            )
            .join('')}
        </div>
      </section>`
    : '';

  const bodyHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span>
        <a href="/holiday-parks/">Holiday Parks</a><span>/</span>
        <a href="/restaurants/center-parcs/">Center Parcs</a><span>/</span>
        <span>${esc(v.name)}</span>
      </nav>
      <div class="badges" style="margin-bottom:12px">
        <a class="badge badge--tier" href="/restaurants/center-parcs/">Center Parcs UK · ${esc(v.priceTier)}</a>
        <span class="badge">${esc(v.cuisineTag)}</span>
        <time class="badge badge--verified" datetime="${esc(lastmod)}">Prices verified ${formatMonthYear(lastmod)}</time>
      </div>
      <h1 class="page-band__title">${esc(v.name)} at Center Parcs — Menu &amp; Prices (${CURRENT_YEAR})</h1>
      <p class="page-band__lead">${esc(v.summary)}</p>
      ${renderCenterParcsVenueTabs(v.slug)}

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">Dishes Listed</div>
          <div class="kpi-card__val">${totalItems}</div>
          <div class="kpi-card__sub">Across ${v.sections.length} menu sections</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Typical Adult Spend</div>
          <div class="kpi-card__val">${esc(v.typicalSpend)}</div>
          <div class="kpi-card__sub">Price tier ${esc(v.priceTier)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Dietary Options</div>
          <div class="kpi-card__val">${vgCount} VG · ${gfCount} GF</div>
          <div class="kpi-card__sub">Check village allergen portal</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">UK Villages</div>
          <div class="kpi-card__val">${v.villages.startsWith('All 5') ? 'All 5 Villages' : 'Selected Villages'}</div>
          <div class="kpi-card__sub">${esc(v.bookingTip.slice(0, 62))}${v.bookingTip.length > 62 ? '…' : ''}</div>
        </div>
      </div>

      <div class="disclaimer-callout" role="note" aria-label="Dietary and allergy disclaimer">
        <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
        <div>
          <span class="disclaimer-callout__label">Dietary, Allergy &amp; Price Disclaimer</span>
          <p class="disclaimer-callout__text">
            <strong><em>Menu items, GBP prices, and dietary tags (V, VG, GF) for ${esc(v.name)} at Center Parcs are compiled for reference only and may vary slightly between Sherwood, Elveden, Longleat, Whinfell, and Woburn Forest. Commercial kitchens carry a risk of cross-contamination — if you have severe allergies, intolerances, or coeliac disease, please verify all ingredients directly via the official Center Parcs allergen portal and restaurant staff before ordering.</em></strong>
          </p>
        </div>
      </div>
    </div>
  </section>

  <div data-menu-page>
    <div class="menu-toolbar">
      <div class="container menu-toolbar__inner">
        <div class="menu-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <input type="search" data-dish-search placeholder="Search ${esc(v.name)} dishes..." aria-label="Search dishes on this menu">
        </div>
        <div class="filter-pills">
          <button class="filter-pill is-active" type="button" data-dish-filter="all">All</button>
          <button class="filter-pill" type="button" data-dish-filter="V">Vegetarian</button>
          <button class="filter-pill" type="button" data-dish-filter="VG">Vegan</button>
          <button class="filter-pill" type="button" data-dish-filter="GF">Gluten-Free</button>
          <button class="filter-pill" type="button" data-dish-filter="under12">≤ £12</button>
        </div>
        <div class="filter-count" data-dish-count>Showing ${totalItems} of ${totalItems} dishes</div>
      </div>
    </div>

    <div class="container menu-layout">
      <div>
        ${sectionsHtml}
        <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px">
          <div>
            <strong style="color:var(--ink-primary)">Spotted a price change at ${esc(v.name)}?</strong>
            <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(lastmod)} — flag an update in 5 seconds.</span>
          </div>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=${encodeURIComponent(`center-parcs-${v.slug}`)}&amp;name=${encodeURIComponent(`${v.name} (Center Parcs)`)}">Flag a Price Change →</a>
        </div>
        ${highStreetCallout}
        ${tipsHtml}
        ${faqsHtml}
      </div>

      <aside class="sidebar" aria-label="Menu tools and Center Parcs navigation">
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Meal &amp; Spend Calculator</div>
          <p class="meal-builder__empty" data-meal-empty>Tap <strong>+ Meal</strong> on any dish to estimate your family's ${esc(v.shortName || v.name)} bill.</p>
          <div class="meal-builder__items" data-meal-items></div>
          <div class="meal-builder__totals" data-meal-totals style="display:none">
            <div>
              <div class="meal-builder__total-label">Est. Total</div>
              <div class="meal-builder__total-val" data-meal-cost>£0.00</div>
            </div>
            <div>
              <div class="meal-builder__total-label">Calories</div>
              <div class="meal-builder__total-val" data-meal-kcal>0 kcal</div>
            </div>
          </div>
          <button class="btn btn--sage btn--sm" type="button" data-meal-clear style="display:none;width:100%">Clear Meal</button>
        </div>

        <div class="sidebar-card">
          <div class="sidebar-card__title">Jump to Section</div>
          <ul class="toc-list">
            ${v.sections.map((sec) => `<li><a href="#${esc(sec.id)}">${esc(sec.title)}<span>${sec.items.length}</span></a></li>`).join('')}
            <li><a href="#village-tips">Booking &amp; Village Tips<span>→</span></a></li>
            ${v.faqs?.length ? `<li><a href="#faqs">FAQs<span>${v.faqs.length}</span></a></li>` : ''}
          </ul>
        </div>

        ${renderCenterParcsVenueSidebar(v.slug)}

        <div class="sidebar-card">
          <div class="sidebar-card__title">Spotted a Price Change?</div>
          <p style="font-size:13.5px;color:var(--ink-secondary);margin:0 0 12px">Help keep Center Parcs ${esc(v.shortName || v.name)} prices accurate — flag it in 5 seconds.</p>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=${encodeURIComponent(`center-parcs-${v.slug}`)}&amp;name=${encodeURIComponent(`${v.name} (Center Parcs)`)}" style="width:100%">Flag an Update →</a>
        </div>
      </aside>
    </div>
  </div>`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Holiday Parks', item: `${SITE_URL}/holiday-parks/` },
        { '@type': 'ListItem', position: 3, name: 'Center Parcs', item: `${SITE_URL}/restaurants/center-parcs/` },
        { '@type': 'ListItem', position: 4, name: v.name, item: `${SITE_URL}${canonicalPath}` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: `${v.name} — Center Parcs UK`,
      servesCuisine: v.cuisineTag,
      priceRange: v.priceTier,
      url: `${SITE_URL}${canonicalPath}`,
      hasMenu: {
        '@type': 'Menu',
        name: `${v.name} Center Parcs UK Menu`,
        url: `${SITE_URL}${canonicalPath}`,
        hasMenuSection: buildMenuSectionSchema(v.sections),
      },
    },
    ...(v.faqs?.length
      ? [
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: v.faqs.map((f) => ({
              '@type': 'Question',
              name: f.question,
              acceptedAnswer: { '@type': 'Answer', text: f.answer },
            })),
          },
        ]
      : []),
  ];

  writePage(
    `restaurants/center-parcs/${v.slug}/index.html`,
    renderLayout({
      title: pageTitle,
      description: pageDesc,
      canonicalPath,
      activeNav: 'venues',
      jsonLd,
      bodyHtml,
      modifiedTime: lastmod,
    })
  );
  subpageSitemapEntries.push({ url: canonicalPath, lastmod });
}

// =========================================================================
// 6. CUISINE HUBS (/cuisines/ and /cuisines/<slug>/)
// =========================================================================
{
  const bodyHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Cuisines</span></nav>
      <h1 class="page-band__title">Browse UK Menus by Cuisine</h1>
      <p class="page-band__lead">Compare menus, average main prices, and dietary variety across ${foodCuisines.length} food cuisine categories.</p>
    </div>
  </section>
  <section class="section">
    <div class="container">
      <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">
        ${foodCuisines
          .map(
            (c) => `<a class="cuisine-card" href="/cuisines/${c.slug}/">
            <div class="cuisine-card__top"><span class="cuisine-card__count">${c.count} ${c.count === 1 ? 'chain' : 'chains'}</span></div>
            <div>
              <h2 class="cuisine-card__title">${esc(c.name)}</h2>
              <div class="cuisine-card__meta">${c.totalDishes} dishes · avg main £${c.avgMainPrice?.toFixed(2) ?? '—'}</div>
            </div>
            <span class="cuisine-card__arrow">View ${esc(c.name)} menus →</span>
          </a>`
          )
          .join('')}
      </div>
    </div>
  </section>`;

  const cuisinesHubFaqs = [
    {
      q: 'How many UK restaurant cuisines does MenuFinder cover?',
      a: `MenuFinder organises UK high-street dining into ${foodCuisines.length} dedicated cuisine categories covering ${restaurants.length} chains and ${totalDishes.toLocaleString()} verified dishes.`,
    },
    {
      q: 'Which UK restaurant cuisine is cheapest on average?',
      a: (() => {
        const sorted = [...foodCuisines].filter((x) => x.avgMainPrice).sort((a, b) => a.avgMainPrice - b.avgMainPrice);
        return sorted[0]
          ? `${sorted[0].name} is currently the most affordable category tracked on MenuFinder, with an average main/item price of £${sorted[0].avgMainPrice.toFixed(2)} across ${sorted[0].count} chains.`
          : 'Grab & Go, bakeries, and fast food chains are typically the lowest-priced UK dining categories.';
      })(),
    },
    {
      q: 'Do cuisine pages include vegan and gluten-free dish counts?',
      a: 'Yes — every cuisine hub includes a side-by-side comparison table showing dish counts, average main prices, vegan (VG) options, and gluten-free (GF) dishes across every chain in that category.',
    },
  ];

  const cuisinesBodyWithFaq = bodyHtml.replace(
    '    </div>\n  </section>',
    `      ${renderFaqSection('UK Restaurant Cuisines FAQs', cuisinesHubFaqs)}\n    </div>\n  </section>`
  );

  writePage(
    'cuisines/index.html',
    renderLayout({
      title: 'Browse UK Restaurant Menus by Cuisine | MenuFinder',
      description: `Compare UK chain restaurant menus by cuisine: ${foodCuisines.map((c) => c.name).join(', ')}.`,
      canonicalPath: '/cuisines/',
      activeNav: 'cuisines',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Cuisines', item: `${SITE_URL}/cuisines/` },
          ],
        },
        ...makeFaqSchema(cuisinesHubFaqs),
      ],
      bodyHtml: cuisinesBodyWithFaq,
    })
  );

  for (const c of foodCuisines) {
    const cheapestC = [...c.restaurants].filter((r) => r.stats?.avgMainPrice).sort((a, b) => a.stats.avgMainPrice - b.stats.avgMainPrice)[0];
    const mostVeganC = [...c.restaurants].sort((a, b) => (b.stats?.veganCount || 0) - (a.stats?.veganCount || 0))[0];
    const cFaqs = [
      {
        q: `How much does a meal cost at UK ${c.name.toLowerCase()} chains?`,
        a: `Across the ${c.count} UK ${c.name.toLowerCase()} chains tracked on MenuFinder (${c.totalDishes} dishes), the average main price is £${c.avgMainPrice?.toFixed(2) ?? '—'}${cheapestC ? `, with ${cheapestC.name} offering the lowest average at £${cheapestC.stats.avgMainPrice.toFixed(2)}` : ''}.`,
      },
      {
        q: `Which UK ${c.name.toLowerCase()} chain has the most vegan options?`,
        a: mostVeganC && (mostVeganC.stats?.veganCount || 0) > 0
          ? `${mostVeganC.name} leads this category with ${mostVeganC.stats.veganCount} tagged vegan menu items. Always confirm ingredients and cross-contamination procedures in-store.`
          : `Several chains in our ${c.name} directory offer plant-based and vegetarian choices — click into individual chain pages to filter dishes by dietary tag.`,
      },
      {
        q: `Are calories shown for UK ${c.name.toLowerCase()} restaurant menus?`,
        a: `Yes — under UK calorie-labelling rules for businesses with 250+ employees, most major ${c.name.toLowerCase()} chains publish kcal counts per dish, which are listed alongside GBP prices on each MenuFinder profile.`,
      },
    ];

    const cBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb">
          <a href="/">MenuFinder</a><span>/</span><a href="/cuisines/">Cuisines</a><span>/</span><span>${esc(c.name)}</span>
        </nav>
        <h1 class="page-band__title">${esc(c.name)} Menus &amp; Prices in the UK</h1>
        <p class="page-band__lead">Compare ${c.count} UK ${esc(c.name.toLowerCase())} restaurant ${c.count === 1 ? 'chain' : 'chains'} covering ${c.totalDishes} verified dishes, with an average main price of £${c.avgMainPrice?.toFixed(2) ?? '—'}.</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="cards-grid" style="margin-bottom:44px">
          ${c.restaurants.map(renderRestaurantCard).join('')}
        </div>

        <h2 class="section__title" style="margin-bottom:18px">Side-by-side ${esc(c.name)} comparison</h2>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Chain</th>
                <th>Tier</th>
                <th>Dishes</th>
                <th>Avg Main</th>
                <th>Vegan</th>
                <th>Gluten-Free</th>
                <th>Verified</th>
              </tr>
            </thead>
            <tbody>
              ${c.restaurants
                .map(
                  (r) => `<tr>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td class="mono">${esc(r.priceTier)}</td>
                    <td class="mono">${r.stats?.totalItems || 0}</td>
                    <td class="mono">${r.stats?.avgMainPrice ? `£${r.stats.avgMainPrice.toFixed(2)}` : '—'}</td>
                    <td class="mono">${r.stats?.veganCount || 0}</td>
                    <td class="mono">${r.stats?.gfCount || 0}</td>
                    <td class="mono">${formatDate(r.lastVerified)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        ${renderFaqSection(`${c.name} Menus & Prices FAQs`, cFaqs)}
      </div>
    </section>`;

    writePage(
      `cuisines/${c.slug}/index.html`,
      renderLayout({
        title: `${c.name} Restaurant Menus & Prices UK (${CURRENT_YEAR}) | MenuFinder`,
        description: `Compare ${c.count} UK ${c.name.toLowerCase()} chain menus, GBP prices, calories, and dietary options on MenuFinder.`,
        canonicalPath: `/cuisines/${c.slug}/`,
        activeNav: 'cuisines',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Cuisines', item: `${SITE_URL}/cuisines/` },
              { '@type': 'ListItem', position: 3, name: c.name, item: `${SITE_URL}/cuisines/${c.slug}/` },
            ],
          },
          ...makeFaqSchema(cFaqs),
        ],
        bodyHtml: cBody,
      })
    );
  }
}

// =========================================================================
// 6B. TOP-LEVEL VENUE HUBS (/cinemas/, /attractions/, /service-stations/)
// =========================================================================
{
  const VENUE_META = {
    attractions: {
      crumb: 'Attractions',
      h1: 'UK Attractions Dining Menus & Prices',
      title: `UK Attractions Dining Menus & Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Plan your family day out with verified food outlets, kids' meal prices, and picnic policies across ${v.count} major UK attractions covering ${v.totalDishes} dishes and snack items.`,
      desc: (v) =>
        `Compare UK attraction dining menus, GBP prices, kids' meals & picnic rules across ${v.count} UK days out including Alton Towers, Warwick Castle, Chester Zoo, National Trust & SEA LIFE.`,
      colLabel: 'Attraction',
    },
    cinemas: {
      crumb: 'Cinemas',
      h1: 'UK Cinema Concessions Menus & Prices',
      title: `UK Cinema Concessions Menus & Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare popcorn, nachos, hot food, combos, and drink prices across ${v.count} major UK cinema chains covering ${v.totalDishes} verified concession items before you visit.`,
      desc: (v) =>
        `Compare UK cinema concession menus, popcorn & combo prices, and calories across ${v.count} UK cinema chains including Odeon, Cineworld, Vue & Everyman.`,
      colLabel: 'Cinema Chain',
    },
    venues: {
      crumb: 'Arenas & Stadiums',
      h1: 'UK Music Arena & Sports Stadium Food & Pint Prices',
      title: `UK Arena & Stadium Pint, Food & Drink Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Baseline concourse pint, soft drink, pie, burger, chips, and wine prices across ${v.count} major UK music arenas and sports stadiums (${v.totalDishes} verified items).`,
      desc: (v) =>
        `Compare UK arena & stadium pint, pie, burger & soft drink prices across ${v.count} major venues including The O2, Co-op Live, Wembley, Anfield, Old Trafford & Twickenham.`,
      colLabel: 'Venue',
    },
    'festivals-and-markets': {
      crumb: 'Festivals & Markets',
      h1: 'UK Music Festivals & Christmas Markets Food & Pint Prices',
      title: `UK Music Festival & Christmas Market Food & Pint Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare pint prices, bratwurst, mulled wine, street food, reusable cup/stein deposits, and BYO alcohol rules across ${v.count} iconic UK music festivals and Christmas markets (${v.totalDishes} items).`,
      desc: (v) =>
        `Compare ${CURRENT_YEAR} food, pint, mulled wine & cup deposit prices across ${v.count} UK music festivals & Christmas markets including Glastonbury, Reading & Leeds, Winter Wonderland & Manchester.`,
      colLabel: 'Festival / Market',
    },
    'theatres-and-nightlife': {
      crumb: 'Theatres, Casinos & Bingo',
      h1: 'UK Theatre Interval Drinks, Casino & Bingo Hall Menus & Prices',
      title: `UK Theatre Interval Drink, Casino & Bingo Menu Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Check interval Prosecco, wine, ice cream tub, late-night steak, and club bar prices across ${v.count} UK theatres, casinos, and bingo halls (${v.totalDishes} verified items).`,
      desc: (v) =>
        `Compare UK theatre interval drink prices, casino menus & bingo club food across ${v.count} venues including ATG Theatres, Royal Albert Hall, London Palladium, Grosvenor & Buzz Bingo.`,
      colLabel: 'Venue / Brand',
    },
    travel: {
      crumb: 'Trains, Ferries & Cruises',
      h1: 'UK Train, Ferry & Cruise Onboard Menus & Drinks Packages',
      title: `UK Train, Ferry & Cruise Onboard Food & Drinks Menus (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare onboard buffet shops, First Class dining, ferry restaurants, and cruise drinks packages across ${v.count} UK rail, ferry, and cruise operators (${v.totalDishes} verified items).`,
      desc: (v) =>
        `Compare UK train, ferry & cruise onboard menus, drinks packages & prices across ${v.count} operators: Avanti, LNER, GWR, Eurostar, P&O Cruises, Cunard, Marella & ferries.`,
      colLabel: 'Operator',
    },
    'holiday-parks': {
      crumb: 'Holiday Parks',
      h1: 'UK Holiday Park Dining Menus, Prices & Meal Plans',
      title: `UK Holiday Park Dining Menus & Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Budget your family break with verified on-site restaurant menus, takeaway costs, kids' deals, and dining passes across ${v.count} major UK holiday park brands (${v.totalDishes} items).`,
      desc: (v) =>
        `Compare UK holiday park food prices, on-site restaurants & dining passes across ${v.count} brands: Center Parcs, Haven, Butlin's, Parkdean Resorts & Hoseasons.`,
      colLabel: 'Holiday Park',
    },
    entertainment: {
      crumb: 'Social Gaming & Active Play',
      h1: 'UK Bowling, Padel, Crazy Golf & Trampoline Park Menus',
      title: `UK Bowling, Padel, Golf & Trampoline Park Menus (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare sharing platters, clubhouse coffee, kids' meal deals, BYO snack rules, and bar pricing across ${v.count} UK bowling, darts, crazy golf, padel, and active play venues (${v.totalDishes} items).`,
      desc: (v) =>
        `Compare UK social gaming, padel & trampoline park café menus across ${v.count} brands including Hollywood Bowl, Flight Club, Topgolf, Padel Social Club, Oxygen & Flip Out.`,
      colLabel: 'Venue Brand',
    },
    'hospitals-and-universities': {
      crumb: 'Hospitals & Student Unions',
      h1: 'UK NHS Hospital Cafés & University Student Union Prices',
      title: `UK Hospital Food Courts & Student Union Bar Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare on-site chains, canteen meals, late-night options, and the UK's cheapest Student Union pints across ${v.count} major NHS hospitals and university unions (${v.totalDishes} items).`,
      desc: (v) =>
        `Compare UK NHS hospital café prices and cheapest university Student Union pint & meal deal prices across ${v.count} major sites including Guy's & St Thomas', Addenbrooke's, Manchester SU & UCL.`,
      colLabel: 'Hospital / Student Union',
    },
    'service-stations': {
      crumb: 'Service Stations',
      h1: 'UK Motorway Service Station Menus & Prices',
      title: `UK Motorway Service Station Menus & Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Compare motorway markup vs. high-street prices for Greggs, KFC, Costa, Burger King, and farm-shop kitchens across ${v.count} UK motorway service operators (${v.totalDishes} verified items).`,
      desc: (v) =>
        `Compare UK motorway service station food prices & markups across ${v.count} operators: Moto, Welcome Break, Roadchef, Extra MSA & Westmorland Family.`,
      colLabel: 'Operator',
    },
    'meal-deals': {
      crumb: 'Meal Deal Tracker',
      h1: `UK Supermarket Meal Deal Tracker (${CURRENT_YEAR})`,
      title: `UK Supermarket Meal Deal Tracker & Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (v) =>
        `Live ${CURRENT_YEAR} price tracker comparing Standard vs. Premium meal deals, Clubcard/More Card/Member discounts, Costa Express inclusion, and maximum savings across ${v.count} UK supermarkets & high-street chains.`,
      desc: (v) =>
        `Live ${CURRENT_YEAR} UK Supermarket Meal Deal Tracker: compare prices, loyalty card discounts, premium tiers & max savings across Tesco, Sainsbury's, Morrisons, Asda, Co-op, Boots, Waitrose & WHSmith.`,
      colLabel: 'Supermarket / Chain',
    },
  };

  for (const v of venueCategories) {
    if (v.slug === 'venues' && sportsVenues.length > 0) continue;
    const meta = VENUE_META[v.slug];
    if (!meta) continue;
    const canonicalPath = `/${v.slug}/`;

    if (v.slug === 'meal-deals' && mealDealTracker) {
      const chains = mealDealTracker.chains || [];
      const cheapestMember = [...chains].sort((a, b) => a.memberPrice - b.memberPrice)[0];
      const cheapestNoCard = [...chains].sort((a, b) => a.nonMemberPrice - b.nonMemberPrice)[0];
      const biggestSaving = [...chains].sort((a, b) => b.maxSaving - a.maxSaving)[0];
      const avgStd = (chains.reduce((acc, c) => acc + c.memberPrice, 0) / chains.length).toFixed(2);
      const trackerJson = JSON.stringify(chains).replace(/</g, '\\u003c');

      const mdBody = `
      <section class="page-band">
        <div class="container">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="/">MenuFinder</a><span>/</span><span>Meal Deal Tracker</span>
          </nav>
          <div class="badges" style="margin-bottom:12px">
            <span class="badge badge--tier">Live Price Tracker · ${chains.length} UK Chains</span>
            <time class="badge badge--verified" datetime="${esc(mealDealTracker.lastUpdated)}">Prices verified ${formatMonthYear(mealDealTracker.lastUpdated)}</time>
          </div>
          <h1 class="page-band__title">${esc(meta.h1)}</h1>
          <p class="page-band__lead">${esc(meta.lead(v))}</p>

          <div class="kpi-strip">
            <div class="kpi-card">
              <div class="kpi-card__label">Cheapest Member Deal</div>
              <div class="kpi-card__val">£${cheapestMember.memberPrice.toFixed(2)}</div>
              <div class="kpi-card__sub">${esc(cheapestMember.name)} (${esc(cheapestMember.loyaltyName)})</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Cheapest No-Card Deal</div>
              <div class="kpi-card__val">£${cheapestNoCard.nonMemberPrice.toFixed(2)}</div>
              <div class="kpi-card__sub">${esc(cheapestNoCard.name)} (flat price)</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Biggest Max Saving</div>
              <div class="kpi-card__val">£${biggestSaving.maxSaving.toFixed(2)}</div>
              <div class="kpi-card__sub">${esc(biggestSaving.name)} (${biggestSaving.maxSavingPct}% off £${biggestSaving.maxSeparateTotal.toFixed(2)})</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">UK Avg Standard Deal</div>
              <div class="kpi-card__val">£${avgStd}</div>
              <div class="kpi-card__sub">Member baseline across ${chains.length} chains</div>
            </div>
          </div>

          <div class="disclaimer-callout" role="note" aria-label="Meal deal price and allergy disclaimer">
            <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
            <div>
              <span class="disclaimer-callout__label">Price, Store Format &amp; Allergy Disclaimer</span>
              <p class="disclaimer-callout__text">
                Meal deal prices, loyalty discounts, and included items are verified for UK reference and may vary across Express, Local, Central London, motorway service station, rail, and airport stores. Always check product packaging directly for allergens, calories, and dietary suitability before purchasing.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="section" data-meal-deal-tracker>
        <div class="container">
          <script type="application/json" id="mf-meal-deal-data">${trackerJson}</script>

          <div class="spotlight" style="margin-bottom:40px">
            <div>
              <span class="eyebrow" style="color:var(--brand-sage)">Interactive Calculator</span>
              <h2 class="spotlight__title" style="font-size:clamp(24px,3vw,32px)">Meal Deal Savings &amp; Work-Lunch Calculator</h2>
              <p class="spotlight__desc">Pick your supermarket, tier, loyalty card status, and how many days a week you grab lunch to see your instant saving and annual work-lunch spend (46 working weeks/year).</p>
              <div style="display:grid;gap:12px;margin-top:18px;max-width:460px">
                <label style="font-size:13px;color:var(--ink-on-dark-muted)">
                  Supermarket / Chain
                  <select data-md-chain style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
                    ${chains
                      .map(
                        (c) =>
                          `<option value="${esc(c.slug)}">${esc(c.name)} (from £${c.memberPrice.toFixed(2)})</option>`
                      )
                      .join('')}
                  </select>
                </label>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
                  <label style="font-size:13px;color:var(--ink-on-dark-muted)">
                    Tier
                    <select data-md-tier style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
                      <option value="standard" selected>Standard Meal Deal</option>
                      <option value="premium">Premium Tier</option>
                    </select>
                  </label>
                  <label style="font-size:13px;color:var(--ink-on-dark-muted)">
                    Lunches / Week
                    <input type="number" min="1" max="7" value="5" data-md-days style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
                  </label>
                </div>
                <label style="display:flex;align-items:center;gap:10px;font-size:13.5px;color:#fff;cursor:pointer;margin-top:2px">
                  <input type="checkbox" data-md-loyalty checked style="width:18px;height:18px;accent-color:var(--brand-sage)">
                  <span data-md-loyalty-label>I scan a loyalty / member card</span>
                </label>
              </div>
            </div>
            <div class="spotlight__stats">
              <div class="spotlight__stat">
                <div class="spotlight__stat-val" data-md-price>£3.60</div>
                <div class="spotlight__stat-label">Deal Price / Lunch</div>
              </div>
              <div class="spotlight__stat">
                <div class="spotlight__stat-val" data-md-saving>£5.40</div>
                <div class="spotlight__stat-label" data-md-saving-sub>Max Saving (60% off)</div>
              </div>
              <div class="spotlight__stat">
                <div class="spotlight__stat-val" data-md-annual>£828</div>
                <div class="spotlight__stat-label">Annual Spend (46 wks)</div>
              </div>
              <div class="spotlight__stat">
                <div class="spotlight__stat-val" data-md-annual-save>£1,242</div>
                <div class="spotlight__stat-label">Annual Max Saving</div>
              </div>
              <div class="spotlight__stat" style="grid-column:span 2;text-align:left">
                <div style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.06em;color:var(--brand-sage);font-weight:700;margin-bottom:4px">Verified Max-Value Combo</div>
                <div style="font-size:13.5px;color:#fff;line-height:1.45" data-md-combo>${esc(chains[0].topCombo)}</div>
                <a class="btn btn--sage btn--sm" data-md-link href="/restaurants/${esc(chains[0].slug)}/" style="margin-top:12px">View Full ${esc(chains[0].name)} Breakdown →</a>
              </div>
            </div>
          </div>

          <div class="section__head" style="margin-bottom:16px">
            <div>
              <span class="eyebrow">Live Comparison Matrix</span>
              <h2 class="section__title">${CURRENT_YEAR} UK Meal Deal Price Table</h2>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <label style="font-size:13px;font-weight:600;color:var(--ink-secondary)">
                Sort by:
                <select data-md-sort style="margin-left:6px;padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);font-weight:600">
                  <option value="member">Cheapest Member Price</option>
                  <option value="nonmember">Cheapest No-Card Price</option>
                  <option value="saving">Biggest Max Saving</option>
                  <option value="premium">Cheapest Premium Tier</option>
                </select>
              </label>
            </div>
          </div>

          <div class="filter-bar" style="margin-bottom:18px">
            <div class="filter-pills">
              <button class="filter-pill is-active" type="button" data-md-filter="all">All (${chains.length})</button>
              <button class="filter-pill" type="button" data-md-filter="under4">Under £4</button>
              <button class="filter-pill" type="button" data-md-filter="nocard">No Loyalty Card Needed</button>
              <button class="filter-pill" type="button" data-md-filter="premium">Has Premium Tier</button>
              <button class="filter-pill" type="button" data-md-filter="coffee">Includes Hot Coffee</button>
            </div>
          </div>

          <div class="data-table-wrap" style="margin-bottom:40px">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Supermarket</th>
                  <th>Member Price</th>
                  <th>No-Card Price</th>
                  <th>Premium / Tiers</th>
                  <th>Hot Coffee?</th>
                  <th>Max Saving</th>
                  <th>2025–${CURRENT_YEAR} Status</th>
                </tr>
              </thead>
              <tbody data-md-tbody>
                ${chains
                  .map(
                    (c) => `<tr
                      data-md-row
                      data-member="${c.memberPrice}"
                      data-nonmember="${c.nonMemberPrice}"
                      data-saving="${c.maxSaving}"
                      data-premium="${c.premiumMemberPrice ?? 99}"
                      data-nocard="${c.loyaltyRequiredForBest ? '0' : '1'}"
                      data-haspremium="${c.premiumMemberPrice ? '1' : '0'}"
                      data-coffee="${c.hotCoffeeIncluded ? '1' : '0'}">
                      <td>
                        <a href="/restaurants/${esc(c.slug)}/" style="font-weight:700;color:var(--brand-emerald)">${esc(c.name)}</a>
                        <div style="font-size:12px;color:var(--ink-muted)">${esc(c.loyaltyName)}</div>
                      </td>
                      <td class="mono"><strong>£${c.memberPrice.toFixed(2)}</strong></td>
                      <td class="mono">£${c.nonMemberPrice.toFixed(2)}</td>
                      <td style="font-size:13px">${esc(c.premiumLabel)}</td>
                      <td><span class="badge ${c.hotCoffeeIncluded ? 'badge--vg' : 'badge--tag'}">${c.hotCoffeeIncluded ? 'Yes' : 'No'}</span></td>
                      <td class="mono"><strong>£${c.maxSaving.toFixed(2)}</strong> <span style="color:var(--ink-muted);font-size:12px">(${c.maxSavingPct}%)</span></td>
                      <td style="font-size:13px;color:var(--ink-secondary)">${esc(c.latestMove)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>

          <div class="editorial-box" id="price-history" style="margin-bottom:40px">
            <h2>2022–${CURRENT_YEAR} UK Meal Deal Price History &amp; Inflation Tracker</h2>
            <p>How UK supermarket meal deal prices have shifted since the end of the £3.00 era — including Morrisons' surprise September 2026 More Card cut and Waitrose's June 2026 10% rise:</p>
            <div class="data-table-wrap" style="margin-top:16px">
              <table class="data-table">
                <thead>
                  <tr><th>Chain</th><th>2022–${CURRENT_YEAR} Price Timeline</th><th>Best-Value Max Combo</th></tr>
                </thead>
                <tbody>
                  ${chains
                    .map(
                      (c) => `<tr>
                        <td><a href="/restaurants/${esc(c.slug)}/" style="font-weight:700;color:var(--brand-emerald)">${esc(c.name)}</a></td>
                        <td style="font-size:13.5px">${esc(c.priceHistory)}</td>
                        <td style="font-size:13.5px;color:var(--ink-secondary)">${esc(c.topCombo)}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="section__head" style="margin-bottom:20px">
            <div>
              <span class="eyebrow">Full Chain Breakdowns</span>
              <h2 class="section__title">Browse All ${v.count} UK Meal Deal Menus</h2>
            </div>
          </div>
          <div class="cards-grid" style="margin-bottom:36px">
            ${v.restaurants.map(renderRestaurantCard).join('')}
          </div>

          <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;margin-bottom:36px">
            <div>
              <strong style="color:var(--ink-primary)">Spotted a 2027 supermarket meal deal price change?</strong>
              <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(mealDealTracker.lastUpdated)} — flag a price rise or cut in 5 seconds.</span>
            </div>
            <a class="btn btn--outline btn--sm" href="/submit/?chain=tesco-meal-deal&amp;name=UK%20Supermarket%20Meal%20Deal%20Tracker">Flag a Price Change →</a>
          </div>

          <section class="menu-section" id="faqs">
            <div class="menu-section__head">
              <h2 class="menu-section__title">UK Supermarket Meal Deal FAQs</h2>
              <span class="menu-section__count">${mealDealTracker.faqs.length} questions</span>
            </div>
            <div class="faq-list">
              ${mealDealTracker.faqs
                .map(
                  (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                    <summary>${esc(f.question)}</summary>
                    <p>${esc(f.answer)}</p>
                  </details>`
                )
                .join('')}
            </div>
          </section>
        </div>
      </section>`;

      writePage(
        `${v.slug}/index.html`,
        renderLayout({
          title: meta.title,
          description: meta.desc(v),
          canonicalPath,
          activeNav: v.slug,
          modifiedTime: mealDealTracker.lastUpdated,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: meta.title,
              url: `${SITE_URL}${canonicalPath}`,
              inLanguage: 'en-GB',
              dateModified: mealDealTracker.lastUpdated,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: 'Meal Deal Tracker', item: `${SITE_URL}${canonicalPath}` },
              ],
            },
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: mealDealTracker.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ],
          bodyHtml: mdBody,
        })
      );
      continue;
    }

    const cheapestV = [...v.restaurants].filter((r) => r.stats?.avgMainPrice).sort((a, b) => a.stats.avgMainPrice - b.stats.avgMainPrice)[0];
    const vFaqs = [
      {
        q: `How much does food and drink cost at UK ${meta.crumb.toLowerCase()}?`,
        a: `Across the ${v.count} UK ${meta.crumb.toLowerCase()} tracked on MenuFinder (${v.totalDishes} menu items), the average main or combo price is £${v.avgMainPrice?.toFixed(2) ?? '—'}${cheapestV ? `, starting from an average of £${cheapestV.stats.avgMainPrice.toFixed(2)} at ${cheapestV.name}` : ''}.`,
      },
      {
        q: `Why are ${meta.crumb.toLowerCase()} prices higher than the UK high street?`,
        a: `Captive-audience venues such as ${meta.crumb.toLowerCase()} carry higher site rents and franchise fees, so branded outlets and concessions typically sit 15%–40% above standard town-centre prices.`,
      },
      {
        q: `Are vegetarian, vegan, and kids' options listed for UK ${meta.crumb.toLowerCase()}?`,
        a: `Yes — click into any venue above to view itemised prices, kids' meal options, and Vegetarian (V), Vegan (VG), or Gluten-Free (GF) tags. Always confirm allergens on-site before ordering.`,
      },
    ];

    const vBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span><span>${esc(meta.crumb)}</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <span class="badge badge--tier">${esc(meta.crumb)} · ${v.count} UK Venues</span>
          <time class="badge badge--verified" datetime="${esc(latestVerified)}">Prices verified ${formatMonthYear(latestVerified)}</time>
        </div>
        <h1 class="page-band__title">${esc(meta.h1)}</h1>
        <p class="page-band__lead">${esc(meta.lead(v))}</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="cards-grid" style="margin-bottom:44px">
          ${v.restaurants.map(renderRestaurantCard).join('')}
        </div>

        <h2 class="section__title" style="margin-bottom:18px">Side-by-side ${esc(meta.crumb)} comparison</h2>
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>${esc(meta.colLabel)}</th>
                <th>Tier</th>
                <th>Items</th>
                <th>Avg Price</th>
                <th>Vegan</th>
                <th>Gluten-Free</th>
                <th>Verified</th>
              </tr>
            </thead>
            <tbody>
              ${v.restaurants
                .map(
                  (r) => `<tr>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td class="mono">${esc(r.priceTier)}</td>
                    <td class="mono">${r.stats?.totalItems || 0}</td>
                    <td class="mono">${r.stats?.avgMainPrice ? `£${r.stats.avgMainPrice.toFixed(2)}` : '—'}</td>
                    <td class="mono">${r.stats?.veganCount || 0}</td>
                    <td class="mono">${r.stats?.gfCount || 0}</td>
                    <td class="mono">${formatDate(r.lastVerified)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        ${renderFaqSection(`UK ${meta.crumb} Dining & Prices FAQs`, vFaqs)}
      </div>
    </section>`;

    writePage(
      `${v.slug}/index.html`,
      renderLayout({
        title: meta.title,
        description: meta.desc(v),
        canonicalPath,
        activeNav: v.slug,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: meta.crumb, item: `${SITE_URL}${canonicalPath}` },
            ],
          },
          ...makeFaqSchema(vFaqs),
        ],
        bodyHtml: vBody,
      })
    );
  }
}

// =========================================================================
// 6C. UK AIRPORTS HUB & TERMINAL PAGES (/airports/, /airports/<slug>/, /airports/<slug>/<terminal>/)
// =========================================================================
if (airports.length > 0) {
  const renderOutletTable = (outlets, emptyText) => {
    if (!outlets || !outlets.length) {
      return `<p style="color:var(--ink-secondary)">${esc(emptyText)}</p>`;
    }
    return `<div class="data-table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Outlet Name</th>
            <th>Category</th>
            <th>Location / Gate Area</th>
            <th>Dietary</th>
            <th>Tier</th>
            <th>Menu Link</th>
          </tr>
        </thead>
        <tbody>
          ${outlets
            .map((o) => {
              const linkedChain = o.restaurantSlug && restaurantBySlug.has(o.restaurantSlug)
                ? restaurantBySlug.get(o.restaurantSlug)
                : null;
              const dietHtml = (o.dietary || [])
                .filter((d) => d === 'V' || d === 'VE' || d === 'VG')
                .map((d) => {
                  const lbl = d === 'VG' ? 'VE' : d;
                  return `<span class="badge ${lbl === 'VE' ? 'badge--vg' : 'badge--v'}">${lbl}</span>`;
                })
                .join(' ');
              const menuCell = linkedChain
                ? `<a href="/restaurants/${esc(linkedChain.slug)}/" style="font-weight:700;color:var(--brand-emerald)">View Menu →</a><div style="font-size:11.5px;color:var(--ink-muted)">Airport surcharge applies</div>`
                : `<span style="font-size:12.5px;color:var(--ink-muted)">Airport venue</span>`;
              return `<tr>
                <td>
                  <strong>${esc(o.name)}</strong>
                  ${o.note ? `<div style="font-size:12.5px;color:var(--ink-secondary);margin-top:2px">${esc(o.note)}</div>` : ''}
                </td>
                <td><span class="badge badge--tag">${esc(o.category)}</span></td>
                <td style="font-size:13.5px">${esc(o.location)}</td>
                <td>${dietHtml || '<span style="color:var(--ink-muted);font-size:12px">Ask in-store</span>'}</td>
                <td class="mono">${esc(o.priceTier || '££')}</td>
                <td>${menuCell}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>
    </div>`;
  };

  const renderAirportDiningPage = ({
    pageTitle,
    pageDesc,
    h1,
    canonicalPath,
    breadcrumbs,
    badgeLabel,
    lead,
    lastVerified,
    quickFacts,
    airside,
    landside,
    benchmarks,
    satelliteWarning,
    practicalNotes,
    faqs,
    terminalTabsHtml = '',
    flagName,
  }) => {
    const qf = quickFacts || {};
    const verified = lastVerified || latestVerified;
    const bodyHtml = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          ${breadcrumbs
            .map((b, i) =>
              i < breadcrumbs.length - 1
                ? `<a href="${b.href}">${esc(b.name)}</a><span>/</span>`
                : `<span>${esc(b.name)}</span>`
            )
            .join('')}
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <span class="badge badge--tier">${esc(badgeLabel)}</span>
          <time class="badge badge--verified" datetime="${esc(verified)}">Prices verified ${formatMonthYear(verified)}</time>
        </div>
        <h1 class="page-band__title">${esc(h1)}</h1>
        <p class="page-band__lead">${esc(lead)}</p>
        ${terminalTabsHtml}

        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Pint</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.cheapestPint || 'Check bar boards')}</div>
            <div class="kpi-card__sub">Airport pub/bar baseline</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Full Breakfast</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.cheapestBreakfast || 'Check in-terminal')}</div>
            <div class="kpi-card__sub">Hot cooked breakfast</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Meal Deal</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.cheapestMealDeal || 'Boots / WHSmith')}</div>
            <div class="kpi-card__sub"><a class="inline-link" href="/meal-deals/">Compare high-street deals</a></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">24-Hour / Early Options</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.open24h || 'Opens ~4:00am')}</div>
            <div class="kpi-card__sub">First-wave departures</div>
          </div>
        </div>

        <div class="disclaimer-callout" role="note" aria-label="Dietary, allergy and airport pricing disclaimer">
          <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
          <div>
            <span class="disclaimer-callout__label">Airport Pricing, Dietary &amp; Allergy Disclaimer</span>
            <p class="disclaimer-callout__text">
              UK airport branches of high-street chains typically carry a 15–50% surcharge compared with town-centre menus, and outlet line-ups can change at short notice. V (Vegetarian) and VE (Vegan) indicators are for guidance only — we cannot guarantee gluten-free or allergen-free preparation in busy airport kitchens; always verify ingredients directly with staff before ordering.
            </p>
          </div>
        </div>

        <nav class="subpage-tabs" aria-label="Jump to terminal sections">
          <a class="subpage-tab" href="#airside">After Security (Airside)</a>
          <a class="subpage-tab" href="#landside">Before Security (Landside)</a>
          <a class="subpage-tab" href="#benchmarks">Price Benchmarks</a>
          <a class="subpage-tab" href="#practical-notes">Breakfast &amp; Early Flights</a>
          ${satelliteWarning ? `<a class="subpage-tab" href="#satellite-warning">Satellite Gate Warning</a>` : ''}
        </nav>
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${
          satelliteWarning
            ? `<div class="caveat-callout" id="satellite-warning" role="note" style="margin-bottom:32px">
                <h2 class="caveat-callout__title">Satellite Gate Warning</h2>
                <p class="caveat-callout__text">${esc(satelliteWarning)}</p>
              </div>`
            : ''
        }

        <section class="menu-section" id="airside" style="margin-bottom:40px">
          <div class="menu-section__head">
            <h2 class="menu-section__title">After Security (Airside) Restaurants, Pubs &amp; Cafés</h2>
            <span class="menu-section__count">${(airside || []).length} outlets</span>
          </div>
          <p class="menu-section__desc">Food and drink available once you clear security. Linked MenuFinder brand pages show standard UK menus — expect an airport surcharge airside.</p>
          ${renderOutletTable(airside, 'Check terminal departure boards for current airside outlets.')}
        </section>

        <section class="menu-section" id="landside" style="margin-bottom:40px">
          <div class="menu-section__head">
            <h2 class="menu-section__title">Before Security (Landside) Dining &amp; Arrivals</h2>
            <span class="menu-section__count">${(landside || []).length} outlets</span>
          </div>
          <p class="menu-section__desc">Ideal if you arrive before bag-drop opens or are meeting friends and family in Arrivals.</p>
          ${renderOutletTable(landside, 'Limited landside dining — most outlets sit after security.')}
        </section>

        <section class="menu-section" id="benchmarks" style="margin-bottom:40px">
          <div class="menu-section__head">
            <h2 class="menu-section__title">Sample Price Benchmarks (Airport Markup vs. High Street)</h2>
            <span class="menu-section__count">${(benchmarks || []).length} benchmarks</span>
          </div>
          <p class="menu-section__desc">Typical terminal prices compared against our <a class="inline-link" href="/uk-menu-price-index/">UK Menu Price Index</a> and <a class="inline-link" href="/meal-deals/">UK Supermarket Meal Deal Tracker</a>.</p>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Item</th><th>Airport Price</th><th>High-Street Baseline</th><th>Markup / Tip</th></tr>
              </thead>
              <tbody>
                ${(benchmarks || [])
                  .map(
                    (b) => `<tr>
                      <td><strong>${esc(b.item)}</strong></td>
                      <td class="mono"><strong>${esc(b.airportPrice)}</strong></td>
                      <td class="mono">${esc(b.highStreetPrice)}</td>
                      <td style="font-size:13.5px;color:var(--ink-secondary)">${esc(b.markupNote)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <section class="editorial-box" id="practical-notes" style="margin-bottom:36px">
          <h2>Practical Terminal Tips, Early Breakfast &amp; Water Refills</h2>
          <ul>
            ${practicalNotes?.breakfastNotes ? `<li><strong>Breakfast &amp; Early Flights:</strong> ${esc(practicalNotes.breakfastNotes)}</li>` : ''}
            ${practicalNotes?.waterRefill ? `<li><strong>Free Water Refill Fountains:</strong> ${esc(practicalNotes.waterRefill)}</li>` : ''}
            ${practicalNotes?.securityFoodRule ? `<li><strong>Bringing Your Own Food Through Security:</strong> ${esc(practicalNotes.securityFoodRule)}</li>` : ''}
          </ul>
          <p style="margin:14px 0 0;padding-top:12px;border-top:1px solid var(--border-subtle);font-size:14.5px"><strong>Eat in the terminal or buy onboard?</strong> Compare terminal prices against onboard menus in our <a class="inline-link" href="/airlines/uk-inflight-food-drink-price-index/">${CURRENT_YEAR} Airline Price Index →</a></p>
        </section>

        <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;margin-bottom:36px">
          <div>
            <strong style="color:var(--ink-primary)">Spotted a new outlet or pint price change at ${esc(flagName)}?</strong>
            <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(verified)} — flag an update in 5 seconds.</span>
          </div>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=airports&amp;name=${encodeURIComponent(flagName)}">Flag a Price Change →</a>
        </div>

        ${
          faqs?.length
            ? `<section class="menu-section" id="faqs">
                <div class="menu-section__head">
                  <h2 class="menu-section__title">${esc(flagName)} Dining FAQs</h2>
                  <span class="menu-section__count">${faqs.length} questions</span>
                </div>
                <div class="faq-list">
                  ${faqs
                    .map(
                      (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                        <summary>${esc(f.question)}</summary>
                        <p>${esc(f.answer)}</p>
                      </details>`
                    )
                    .join('')}
                </div>
              </section>`
            : ''
        }
      </div>
    </section>`;

    const jsonLd = [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: pageTitle,
        url: `${SITE_URL}${canonicalPath}`,
        inLanguage: 'en-GB',
        dateModified: verified,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: breadcrumbs.map((b, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: b.name,
          item: `${SITE_URL}${b.href}`,
        })),
      },
      ...(faqs?.length
        ? [
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ];

    writePage(
      `${canonicalPath.replace(/^\/|\/$/g, '')}/index.html`,
      renderLayout({
        title: pageTitle,
        description: pageDesc,
        canonicalPath,
        activeNav: 'airports',
        jsonLd,
        bodyHtml,
        modifiedTime: verified,
      })
    );
    airportSitemapEntries.push({ url: canonicalPath, lastmod: verified });
  };

  // Build index rows for the master /airports/ hub Price Index table
  const airportIndexRows = [];

  for (const ap of airports) {
    const verified = ap.lastVerified || latestVerified;
    if (ap.multiTerminal && Array.isArray(ap.terminals)) {
      const parentPath = `/airports/${ap.slug}/`;
      const termTabs = (activeSlug) => `
        <nav class="subpage-tabs" aria-label="${esc(ap.shortName)} terminals">
          <a class="subpage-tab${activeSlug === 'overview' ? ' is-active' : ''}" href="${parentPath}">All Terminals</a>
          ${ap.terminals
            .map(
              (t) =>
                `<a class="subpage-tab${activeSlug === t.slug ? ' is-active' : ''}" href="/airports/${ap.slug}/${t.slug}/">${esc(t.name)}</a>`
            )
            .join('')}
        </nav>`;

      // Parent overview page (/airports/<slug>/)
      const parentTitle = `${ap.name} (${ap.code}) Restaurants, Bars & Food Prices (${CURRENT_YEAR}) | MenuFinder`;
      const parentDesc = `Compare ${ap.shortName} (${ap.code}) airside & landside restaurants, pint prices, breakfast costs & meal deals across ${ap.terminals.map((t) => t.name).join(', ')}.`;
      const parentBody = `
      <section class="page-band">
        <div class="container">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="/">MenuFinder</a><span>/</span><a href="/airports/">Airports</a><span>/</span><span>${esc(ap.shortName)} (${esc(ap.code)})</span>
          </nav>
          <div class="badges" style="margin-bottom:12px">
            <span class="badge badge--tier">${esc(ap.code)} · ${ap.terminals.length} Terminals</span>
            <time class="badge badge--verified" datetime="${esc(verified)}">Prices verified ${formatMonthYear(verified)}</time>
          </div>
          <h1 class="page-band__title">${esc(ap.name)} (${esc(ap.code)}) Food, Pubs &amp; Dining Guide</h1>
          <p class="page-band__lead">${esc(ap.summary)}</p>
          ${termTabs('overview')}
        </div>
      </section>

      <section class="section">
        <div class="container">
          ${
            ap.overviewNote
              ? `<div class="caveat-callout" style="margin-bottom:28px">
                  <h2 class="caveat-callout__title">${esc(ap.shortName)} Terminal Note</h2>
                  <p class="caveat-callout__text">${esc(ap.overviewNote)}</p>
                </div>`
              : ''
          }
          <h2 class="section__title" style="margin-bottom:20px">Choose Your ${esc(ap.shortName)} Departure Terminal</h2>
          <div class="cards-grid" style="margin-bottom:40px">
            ${ap.terminals
              .map(
                (t) => `<a class="restaurant-card" href="/airports/${ap.slug}/${t.slug}/">
                  <div class="restaurant-card__top">
                    <span class="badge badge--tier">${esc(ap.code)} · ${esc(t.name)}</span>
                    <span class="mono" style="font-size:12.5px;color:var(--ink-muted)">${(t.airside || []).length + (t.landside || []).length} outlets</span>
                  </div>
                  <h3 class="restaurant-card__title">${esc(t.fullName || `${ap.shortName} ${t.name}`)}</h3>
                  <p class="restaurant-card__desc">${esc(t.summary)}</p>
                  <div class="restaurant-card__meta">
                    <span>Pint: <strong>${t.quickFacts?.cheapestPintNum ? `from £${t.quickFacts.cheapestPintNum.toFixed(2)}` : 'Varies'}</strong></span>
                    <span>Breakfast: <strong>${t.quickFacts?.cheapestBreakfastNum ? `from £${t.quickFacts.cheapestBreakfastNum.toFixed(2)}` : 'Varies'}</strong></span>
                  </div>
                  <span class="restaurant-card__cta">View ${esc(t.name)} Dining Guide →</span>
                </a>`
              )
              .join('')}
          </div>

          <h2 class="section__title" style="margin-bottom:18px">${esc(ap.shortName)} Terminal Price Comparison</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Terminal</th>
                  <th>Airside Outlets</th>
                  <th>Cheapest Pint</th>
                  <th>Cheapest Breakfast</th>
                  <th>Cheapest Meal Deal</th>
                </tr>
              </thead>
              <tbody>
                ${ap.terminals
                  .map(
                    (t) => `<tr>
                      <td><a href="/airports/${ap.slug}/${t.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(t.name)}</a></td>
                      <td class="mono">${(t.airside || []).length}</td>
                      <td style="font-size:13.5px">${esc(t.quickFacts?.cheapestPint || '—')}</td>
                      <td style="font-size:13.5px">${esc(t.quickFacts?.cheapestBreakfast || '—')}</td>
                      <td style="font-size:13.5px">${esc(t.quickFacts?.cheapestMealDeal || '—')}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          ${(() => {
            const pFaqs = [
              {
                q: `How many terminals does ${ap.shortName} have for dining?`,
                a: `${ap.shortName} (${ap.code}) has ${ap.terminals.length} active passenger terminals covered in our dining guides: ${ap.terminals.map((t) => t.name).join(', ')}. Choose your departure terminal above for full airside and landside menus.`,
              },
              {
                q: `Are restaurant and pub prices higher at ${ap.shortName} than on the high street?`,
                a: `Yes — airport concessions at ${ap.shortName} typically carry a 20%–50% surcharge compared with UK town-centre branches. Airport Wetherspoon pubs, Pret, Boots, and Greggs/grab-and-go counters are usually the best-value options.`,
              },
              {
                q: `Can I bring my own food through security at ${ap.shortName}?`,
                a: `Solid foods (such as sandwiches, crisps, fruit, and bakery items) are allowed through UK airport security, while liquids, yoghurts, sauces, and drinks over 100ml must be bought after security or filled at free airside water fountains.`,
              },
            ];
            return renderFaqSection(`${ap.shortName} Dining & Prices FAQs`, pFaqs);
          })()}
        </div>
      </section>`;

      const parentFaqs = [
        {
          q: `How many terminals does ${ap.shortName} have for dining?`,
          a: `${ap.shortName} (${ap.code}) has ${ap.terminals.length} active passenger terminals covered in our dining guides: ${ap.terminals.map((t) => t.name).join(', ')}. Choose your departure terminal above for full airside and landside menus.`,
        },
        {
          q: `Are restaurant and pub prices higher at ${ap.shortName} than on the high street?`,
          a: `Yes — airport concessions at ${ap.shortName} typically carry a 20%–50% surcharge compared with UK town-centre branches. Airport Wetherspoon pubs, Pret, Boots, and Greggs/grab-and-go counters are usually the best-value options.`,
        },
        {
          q: `Can I bring my own food through security at ${ap.shortName}?`,
          a: `Solid foods (such as sandwiches, crisps, fruit, and bakery items) are allowed through UK airport security, while liquids, yoghurts, sauces, and drinks over 100ml must be bought after security or filled at free airside water fountains.`,
        },
      ];

      writePage(
        `airports/${ap.slug}/index.html`,
        renderLayout({
          title: parentTitle.length <= 68 ? parentTitle : `${ap.shortName} (${ap.code}) Restaurants & Food Prices (${CURRENT_YEAR})`,
          description: parentDesc.slice(0, 160),
          canonicalPath: parentPath,
          activeNav: 'airports',
          modifiedTime: verified,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: 'Airports', item: `${SITE_URL}/airports/` },
                { '@type': 'ListItem', position: 3, name: ap.shortName, item: `${SITE_URL}${parentPath}` },
              ],
            },
            ...makeFaqSchema(parentFaqs),
          ],
          bodyHtml: parentBody,
        })
      );
      airportSitemapEntries.push({ url: parentPath, lastmod: verified });

      // Child terminal pages (/airports/<slug>/<terminal>/)
      for (const t of ap.terminals) {
        const termPath = `/airports/${ap.slug}/${t.slug}/`;
        const fullName = t.fullName || `${ap.shortName} ${t.name}`;
        const tTitleFull = `${fullName} Restaurants, Pubs & Food Prices (${CURRENT_YEAR}) | MenuFinder`;
        const tTitle = tTitleFull.length <= 68 ? tTitleFull : `${fullName} Restaurants & Food Prices (${CURRENT_YEAR})`;
        const tDesc = `${fullName} (${ap.code}) airside & landside restaurants, cheapest pint (${t.quickFacts?.cheapestPintNum ? `from £${t.quickFacts.cheapestPintNum.toFixed(2)}` : 'verified'}), breakfast & meal deal prices.`;

        renderAirportDiningPage({
          pageTitle: tTitle,
          pageDesc: tDesc.slice(0, 160),
          h1: `${fullName} Restaurants, Bars & Food Prices`,
          canonicalPath: termPath,
          breadcrumbs: [
            { name: 'MenuFinder', href: '/' },
            { name: 'Airports', href: '/airports/' },
            { name: ap.shortName, href: parentPath },
            { name: t.name, href: termPath },
          ],
          badgeLabel: `${ap.code} · ${t.name}`,
          lead: t.summary,
          lastVerified: verified,
          quickFacts: t.quickFacts,
          airside: t.airside,
          landside: t.landside,
          benchmarks: t.benchmarks,
          satelliteWarning: t.satelliteWarning,
          practicalNotes: t.practicalNotes,
          faqs: t.faqs,
          terminalTabsHtml: termTabs(t.slug),
          flagName: fullName,
        });

        airportIndexRows.push({
          label: `${ap.shortName} ${t.name}`,
          code: ap.code,
          href: termPath,
          pint: t.quickFacts?.cheapestPintNum ?? 99,
          pintText: t.quickFacts?.cheapestPintNum ? `£${t.quickFacts.cheapestPintNum.toFixed(2)}` : '—',
          breakfast: t.quickFacts?.cheapestBreakfastNum ?? 99,
          breakfastText: t.quickFacts?.cheapestBreakfastNum ? `£${t.quickFacts.cheapestBreakfastNum.toFixed(2)}` : '—',
          hotMeal: t.quickFacts?.cheapestHotMealNum ?? 99,
          hotMealText: t.quickFacts?.cheapestHotMealNum ? `£${t.quickFacts.cheapestHotMealNum.toFixed(2)}` : '—',
          mealDeal: t.quickFacts?.cheapestMealDealNum ?? 99,
          mealDealText: t.quickFacts?.cheapestMealDealNum ? `£${t.quickFacts.cheapestMealDealNum.toFixed(2)}` : '—',
          outlets: (t.airside || []).length + (t.landside || []).length,
        });
      }
    } else {
      // Single-terminal airport page (/airports/<slug>/)
      const apPath = `/airports/${ap.slug}/`;
      const sTitleFull = `${ap.name} (${ap.code}) Restaurants & Food Prices (${CURRENT_YEAR}) | MenuFinder`;
      const sTitle = sTitleFull.length <= 68 ? sTitleFull : `${ap.shortName} Airport (${ap.code}) Food & Pint Prices (${CURRENT_YEAR})`;
      const sDesc = `${ap.name} (${ap.code}) airside & landside restaurants, cheapest pint (${ap.quickFacts?.cheapestPintNum ? `from £${ap.quickFacts.cheapestPintNum.toFixed(2)}` : 'verified'}), breakfast & meal deal prices.`;

      renderAirportDiningPage({
        pageTitle: sTitle,
        pageDesc: sDesc.slice(0, 160),
        h1: `${ap.name} (${ap.code}) Restaurants, Bars & Food Prices`,
        canonicalPath: apPath,
        breadcrumbs: [
          { name: 'MenuFinder', href: '/' },
          { name: 'Airports', href: '/airports/' },
          { name: `${ap.shortName} (${ap.code})`, href: apPath },
        ],
        badgeLabel: `${ap.code} · Single Terminal`,
        lead: ap.summary,
        lastVerified: verified,
        quickFacts: ap.quickFacts,
        airside: ap.airside,
        landside: ap.landside,
        benchmarks: ap.benchmarks,
        satelliteWarning: ap.satelliteWarning,
        practicalNotes: ap.practicalNotes,
        faqs: ap.faqs,
        flagName: ap.name,
      });

      airportIndexRows.push({
        label: ap.shortName,
        code: ap.code,
        href: apPath,
        pint: ap.quickFacts?.cheapestPintNum ?? 99,
        pintText: ap.quickFacts?.cheapestPintNum ? `£${ap.quickFacts.cheapestPintNum.toFixed(2)}` : '—',
        breakfast: ap.quickFacts?.cheapestBreakfastNum ?? 99,
        breakfastText: ap.quickFacts?.cheapestBreakfastNum ? `£${ap.quickFacts.cheapestBreakfastNum.toFixed(2)}` : '—',
        hotMeal: ap.quickFacts?.cheapestHotMealNum ?? 99,
        hotMealText: ap.quickFacts?.cheapestHotMealNum ? `£${ap.quickFacts.cheapestHotMealNum.toFixed(2)}` : '—',
        mealDeal: ap.quickFacts?.cheapestMealDealNum ?? 99,
        mealDealText: ap.quickFacts?.cheapestMealDealNum ? `£${ap.quickFacts.cheapestMealDealNum.toFixed(2)}` : '—',
        outlets: (ap.airside || []).length + (ap.landside || []).length,
      });
    }
  }

  // Master /airports/ Hub Page
  const multiTerminalAirports = airports.filter((a) => a.multiTerminal);
  const singleTerminalAirports = airports.filter((a) => !a.multiTerminal);
  const sortedByPint = [...airportIndexRows].sort((a, b) => a.pint - b.pint);
  const cheapestApPint = sortedByPint[0];
  const cheapestApBreakfast = [...airportIndexRows].sort((a, b) => a.breakfast - b.breakfast)[0];
  const cheapestApDeal = [...airportIndexRows].sort((a, b) => a.mealDeal - b.mealDeal)[0];

  const hubBody = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span><span>UK Airports</span>
      </nav>
      <div class="badges" style="margin-bottom:12px">
        <span class="badge badge--tier">UK Airport Dining Directory · ${airports.length} Airports</span>
        <time class="badge badge--verified" datetime="${esc(latestVerified)}">Prices verified ${formatMonthYear(latestVerified)}</time>
      </div>
      <h1 class="page-band__title">UK Airport Restaurants, Bars &amp; Pint Price Index (${CURRENT_YEAR})</h1>
      <p class="page-band__lead">Compare airside and landside restaurants, cheapest terminal pints, full English breakfasts, satellite gate warnings, and airport markups across ${airports.length} UK airports and ${airportIndexRows.length} terminal guides.</p>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Airport Pint</div>
          <div class="kpi-card__val">${cheapestApPint?.pintText || '—'}</div>
          <div class="kpi-card__sub">${esc(cheapestApPint?.label || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Full Breakfast</div>
          <div class="kpi-card__val">${cheapestApBreakfast?.breakfastText || '—'}</div>
          <div class="kpi-card__sub">${esc(cheapestApBreakfast?.label || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Airside Meal Deal</div>
          <div class="kpi-card__val">${cheapestApDeal?.mealDealText || '—'}</div>
          <div class="kpi-card__sub">Boots vs. WHSmith airside</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Terminal Guides</div>
          <div class="kpi-card__val">${airportIndexRows.length}</div>
          <div class="kpi-card__sub">Across ${airports.length} major UK airports</div>
        </div>
      </div>

      <div class="disclaimer-callout" role="note" aria-label="Airport pricing and dietary disclaimer">
        <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
        <div>
          <span class="disclaimer-callout__label">Airport Markup &amp; Allergen Disclaimer</span>
          <p class="disclaimer-callout__text">
            Airport restaurants, pubs, and grab-and-go stores typically charge 15–50% more than high-street branches. Always verify live prices on terminal boards and confirm allergens directly with staff before ordering.
          </p>
        </div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="section__head" style="margin-bottom:20px">
        <div>
          <span class="eyebrow">Multi-Terminal Majors</span>
          <h2 class="section__title">Heathrow, Gatwick &amp; Manchester Terminal Guides</h2>
        </div>
      </div>
      <div class="cards-grid" style="margin-bottom:44px">
        ${multiTerminalAirports
          .map(
            (ap) => `<article class="deal-card">
              <div class="deal-card__head">
                <h3 class="deal-card__title"><a href="/airports/${ap.slug}/" style="color:var(--ink-primary)">${esc(ap.name)} (${esc(ap.code)})</a></h3>
                <span class="deal-card__price">${ap.terminals.length} Terminals</span>
              </div>
              <p class="deal-card__desc">${esc(ap.summary)}</p>
              <div class="subpage-tabs" style="margin:6px 0 0">
                ${ap.terminals
                  .map((t) => `<a class="subpage-tab" href="/airports/${ap.slug}/${t.slug}/">${esc(t.name)} →</a>`)
                  .join('')}
              </div>
            </article>`
          )
          .join('')}
      </div>

      <div class="section__head" style="margin-bottom:20px">
        <div>
          <span class="eyebrow">UK Regional &amp; Single-Terminal Airports</span>
          <h2 class="section__title">Single-Terminal UK Airport Dining Guides</h2>
        </div>
      </div>
      <div class="cards-grid" style="margin-bottom:48px">
        ${singleTerminalAirports
          .map(
            (ap) => `<a class="restaurant-card" href="/airports/${ap.slug}/">
              <div class="restaurant-card__top">
                <span class="badge badge--tier">${esc(ap.code)} · ${esc(ap.city)}</span>
                <span class="mono" style="font-size:12.5px;color:var(--ink-muted)">${(ap.airside || []).length + (ap.landside || []).length} outlets</span>
              </div>
              <h3 class="restaurant-card__title">${esc(ap.name)}</h3>
              <p class="restaurant-card__desc">${esc(ap.summary)}</p>
              <div class="restaurant-card__meta">
                <span>Pint: <strong>${ap.quickFacts?.cheapestPintNum ? `from £${ap.quickFacts.cheapestPintNum.toFixed(2)}` : 'Varies'}</strong></span>
                <span>Breakfast: <strong>${ap.quickFacts?.cheapestBreakfastNum ? `from £${ap.quickFacts.cheapestBreakfastNum.toFixed(2)}` : 'Varies'}</strong></span>
              </div>
              <span class="restaurant-card__cta">View ${esc(ap.shortName)} Dining Guide →</span>
            </a>`
          )
          .join('')}
      </div>

      <div data-airport-index>
        <div class="section__head" style="margin-bottom:18px">
          <div>
            <span class="eyebrow">UK Airport Price Index</span>
            <h2 class="section__title">Compare UK Airport Pint, Breakfast &amp; Meal Deal Prices</h2>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <input type="search" data-ap-search placeholder="Filter airport or code (e.g. LHR, MAN)..." aria-label="Filter UK airports" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);min-width:220px">
            <select data-ap-sort aria-label="Sort UK airports" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);font-weight:600">
              <option value="pint">Sort: Cheapest Pint</option>
              <option value="breakfast">Sort: Cheapest Breakfast</option>
              <option value="hotmeal">Sort: Cheapest Hot Meal</option>
              <option value="mealdeal">Sort: Cheapest Meal Deal</option>
            </select>
          </div>
        </div>
        <div class="data-table-wrap" style="margin-bottom:40px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Airport / Terminal</th>
                <th>Code</th>
                <th>Cheapest Pint</th>
                <th>Cheapest Breakfast</th>
                <th>Cheapest Hot Meal</th>
                <th>Airside Meal Deal</th>
                <th>Outlets</th>
              </tr>
            </thead>
            <tbody data-ap-tbody>
              ${sortedByPint
                .map(
                  (row) => `<tr
                    data-ap-row
                    data-text="${esc(`${row.label} ${row.code}`)}"
                    data-pint="${row.pint}"
                    data-breakfast="${row.breakfast}"
                    data-hotmeal="${row.hotMeal}"
                    data-mealdeal="${row.mealDeal}">
                    <td><a href="${row.href}" style="font-weight:700;color:var(--brand-emerald)">${esc(row.label)}</a></td>
                    <td class="mono">${esc(row.code)}</td>
                    <td class="mono"><strong>${row.pintText}</strong></td>
                    <td class="mono">${row.breakfastText}</td>
                    <td class="mono">${row.hotMealText}</td>
                    <td class="mono">${row.mealDealText}</td>
                    <td class="mono">${row.outlets}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="editorial-box">
        <h2>Explore More UK Travel &amp; Price Benchmarks</h2>
        <p>Comparing airport markups against other UK travel and high-street options? Check our <a class="inline-link" href="/airlines/">UK Airlines In-Flight Price Index</a>, our <a class="inline-link" href="/travel/">UK Trains &amp; Ferries onboard dining hub</a> (Eurostar, Avanti West Coast, LNER, GWR &amp; ferries), our <a class="inline-link" href="/meal-deals/">UK Supermarket Meal Deal Tracker</a>, and the full <a class="inline-link" href="/uk-menu-price-index/">UK Chain Menu Price Index</a>.</p>
      </div>
      ${(() => {
        const apHubFaqs = [
          {
            q: 'Which UK airport has the cheapest pint?',
            a: 'Airport Wetherspoon pubs (such as at Heathrow, Gatwick, Stansted, Edinburgh, and Birmingham) generally offer the cheapest airside pints, with real ales starting around £4.85–£5.95 and standard lagers £6.20–£7.40 compared with £7.50–£8.50+ at independent airside bars.',
          },
          {
            q: 'Are UK airport meal deals more expensive than on the high street?',
            a: 'Yes — airside WHSmith meal deals can reach £7.99–£8.99 at major terminals, while airside Boots branches are usually cheaper (around £4.99–£5.99 with an Advantage Card) though still above high-street prices.',
          },
          {
            q: 'Can I take my own food through UK airport security?',
            a: 'Yes — solid foods such as sandwiches, wraps, crisps, pastries, and fruit can be taken through security. Liquids, soups, yoghurts, and drinks over 100ml must be purchased airside or topped up at free post-security water refill stations.',
          },
        ];
        return renderFaqSection('UK Airport Dining & Pint Prices FAQs', apHubFaqs);
      })()}
    </div>
  </section>`;

  const airportHubFaqs = [
    {
      q: 'Which UK airport has the cheapest pint?',
      a: 'Airport Wetherspoon pubs (such as at Heathrow, Gatwick, Stansted, Edinburgh, and Birmingham) generally offer the cheapest airside pints, with real ales starting around £4.85–£5.95 and standard lagers £6.20–£7.40 compared with £7.50–£8.50+ at independent airside bars.',
    },
    {
      q: 'Are UK airport meal deals more expensive than on the high street?',
      a: 'Yes — airside WHSmith meal deals can reach £7.99–£8.99 at major terminals, while airside Boots branches are usually cheaper (around £4.99–£5.99 with an Advantage Card) though still above high-street prices.',
    },
    {
      q: 'Can I take my own food through UK airport security?',
      a: 'Yes — solid foods such as sandwiches, wraps, crisps, pastries, and fruit can be taken through security. Liquids, soups, yoghurts, and drinks over 100ml must be purchased airside or topped up at free post-security water refill stations.',
    },
  ];

  writePage(
    'airports/index.html',
    renderLayout({
      title: `UK Airport Restaurants, Bars & Pint Price Index (${CURRENT_YEAR}) | MenuFinder`,
      description: `Compare airside & landside restaurants, cheapest pint prices, breakfasts & satellite gate warnings across ${airports.length} UK airports including Heathrow, Gatwick & Manchester.`,
      canonicalPath: '/airports/',
      activeNav: 'airports',
      modifiedTime: latestVerified,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Airports', item: `${SITE_URL}/airports/` },
          ],
        },
        ...makeFaqSchema(airportHubFaqs),
      ],
      bodyHtml: hubBody,
    })
  );
  airportSitemapEntries.unshift({ url: '/airports/', lastmod: latestVerified });
}

// =========================================================================
// 6D. UK SPORTS & MAJOR EVENTS (/venues/, 5 sub-hubs, and individual venue pages)
// =========================================================================
if (sportsVenues.length > 0) {
  const SPORT_SUBHUBS = [
    {
      slug: 'football',
      name: 'Football Stadiums',
      shortName: 'Football',
      h1: 'Premier League & UK Football Stadium Pint & Pie Price Index',
      title: 'UK Football Stadium Pint & Pie Prices (2026/27) | MenuFinder',
      lead: (n) =>
        `Compare matchday draught pint, pie, burger, tea, and early-bird concourse prices across ${n} UK football stadiums — updated for the 2026/27 season.`,
      desc: (n) =>
        `Compare 2026/27 Premier League & UK football stadium pint, pie, burger & soft drink prices across ${n} grounds including Anfield, Emirates, Old Trafford & Tottenham Hotspur Stadium.`,
      seasonStamp: 'Prices checked for 2026/27 season',
      pieLabel: 'Pie / Main',
    },
    {
      slug: 'horse-racing',
      name: 'Horse Racing',
      shortName: 'Horse Racing',
      h1: 'UK Racecourse Pint, Guinness & Champagne Price Index',
      title: `UK Racecourse Pint, Guinness & Food Prices (${CURRENT_YEAR}) | MenuFinder`,
      lead: (n) =>
        `Compare race-day Guinness, draught lager, Champagne, Pimm's, pie, and picnic rules across ${n} flagship UK racecourses including Cheltenham, Aintree, and Ascot.`,
      desc: (n) =>
        `Compare ${CURRENT_YEAR} UK racecourse Guinness, pint, Champagne & food prices at Cheltenham Festival, Aintree Grand National & Royal Ascot.`,
      seasonStamp: `Prices checked for ${CURRENT_YEAR} racing calendar`,
      pieLabel: 'Pie / Main',
    },
    {
      slug: 'rugby-and-national',
      name: 'Rugby & National Stadiums',
      shortName: 'Rugby & National',
      h1: 'UK Rugby & National Stadium Pint & Food Price Index',
      title: 'Twickenham, Wembley, Principality & Murrayfield Pint & Food Prices | MenuFinder',
      lead: (n) =>
        `Compare matchday pint, pie, burger, wine, and soft drink prices across ${n} iconic UK national & rugby stadiums: Twickenham, Wembley, Principality Stadium, and Murrayfield.`,
      desc: (n) =>
        `Compare ${CURRENT_YEAR} matchday pint, pie, burger & drink prices at Allianz Stadium Twickenham, Wembley Stadium, Principality Stadium & Scottish Gas Murrayfield.`,
      seasonStamp: 'Prices checked for 2026/27 internationals',
      pieLabel: 'Pie / Burger',
    },
    {
      slug: 'cricket',
      name: 'Cricket Grounds',
      shortName: 'Cricket',
      h1: 'UK Test Cricket Ground Pint, Food & BYO Alcohol Price Index',
      title: `UK Cricket Ground Pint, Food & BYO Alcohol Rules (${CURRENT_YEAR}) | MenuFinder`,
      lead: (n) =>
        `Compare Test match & T20 Blast pint prices, pies, street food, and bring-your-own food & alcohol rules across ${n} major UK cricket grounds.`,
      desc: (n) =>
        `Compare ${CURRENT_YEAR} pint, pie, street food & BYO food/alcohol rules at Lord's, The Kia Oval, Emirates Old Trafford, Edgbaston, Headingley & Trent Bridge.`,
      seasonStamp: `Prices checked for ${CURRENT_YEAR} Test & T20 season`,
      pieLabel: 'Pie / Main',
    },
    {
      slug: 'major-events',
      name: 'Major Events',
      shortName: 'Major Events',
      h1: 'UK Major Sporting Events Food & Pint Price Index',
      title: 'Wimbledon, Ally Pally, Crucible & Silverstone Food & Pint Prices | MenuFinder',
      lead: (n) =>
        `Compare event-day pint, Pimm's, strawberries & cream, pitcher, and street-food prices across ${n} iconic annual UK sporting events.`,
      desc: (n) =>
        `Compare ${CURRENT_YEAR} food & drink prices at Wimbledon, Alexandra Palace PDC World Darts, Crucible World Snooker & Silverstone British Grand Prix.`,
      seasonStamp: 'Prices checked for 2026/27 event calendar',
      pieLabel: 'Signature / Main',
    },
  ];

  const subhubMap = new Map(SPORT_SUBHUBS.map((s) => [s.slug, s]));
  const venuesByCat = new Map(SPORT_SUBHUBS.map((s) => [s.slug, []]));
  for (const v of sportsVenues) {
    if (venuesByCat.has(v.category)) venuesByCat.get(v.category).push(v);
  }

  const calcStats = (list) => {
    const withPint = list.filter((v) => typeof v.quickFacts?.pintNum === 'number' && v.quickFacts.pintNum > 0);
    const withPie = list.filter((v) => typeof v.quickFacts?.pieOrMainNum === 'number' && v.quickFacts.pieOrMainNum > 0);
    const cheapestPint = [...withPint].sort((a, b) => a.quickFacts.pintNum - b.quickFacts.pintNum)[0] || null;
    const priciestPint = [...withPint].sort((a, b) => b.quickFacts.pintNum - a.quickFacts.pintNum)[0] || null;
    const avgPint = withPint.length
      ? +(withPint.reduce((acc, v) => acc + v.quickFacts.pintNum, 0) / withPint.length).toFixed(2)
      : null;
    const cheapestPie = [...withPie].sort((a, b) => a.quickFacts.pieOrMainNum - b.quickFacts.pieOrMainNum)[0] || null;
    const avgPie = withPie.length
      ? +(withPie.reduce((acc, v) => acc + v.quickFacts.pieOrMainNum, 0) / withPie.length).toFixed(2)
      : null;
    return { cheapestPint, priciestPint, avgPint, cheapestPie, avgPie };
  };

  const renderVenueIndexTable = (list, pieHeader = 'Pie / Main') => {
    const sorted = [...list].sort((a, b) => (a.quickFacts?.pintNum ?? 99) - (b.quickFacts?.pintNum ?? 99));
    const LEAGUE_ORDER = ['Premier League', 'EFL Championship', 'Scottish Premiership', 'EFL League One', 'EFL League Two', 'WSL'];
    const leagueCounts = LEAGUE_ORDER.map((lg) => ({
      name: lg,
      count: list.filter((v) => v.leagueOrType === lg).length,
    })).filter((x) => x.count > 0);
    const showLeaguePills = leagueCounts.length >= 2;
    return `<div data-venue-index>
      <div class="section__head" style="margin-bottom:16px">
        <div>
          <span class="eyebrow">Sortable Price Index</span>
          <h2 class="section__title">Compare Pint, Food &amp; Tea Prices</h2>
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <input type="search" data-vn-search placeholder="Filter venue, club or city..." aria-label="Filter venues" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);min-width:210px">
          <select data-vn-sort aria-label="Sort venues" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);font-weight:600">
            <option value="pint">Sort: Cheapest Pint</option>
            <option value="pint-desc">Sort: Most Expensive Pint</option>
            <option value="pie">Sort: Cheapest ${esc(pieHeader)}</option>
            <option value="tea">Sort: Cheapest Tea / Soft</option>
          </select>
        </div>
      </div>
      ${
        showLeaguePills
          ? `<div class="filter-bar" style="margin-bottom:16px">
              <div class="filter-pills">
                <button class="filter-pill is-active" type="button" data-vn-league="all">All (${list.length})</button>
                ${leagueCounts
                  .map((lg) => `<button class="filter-pill" type="button" data-vn-league="${esc(lg.name)}">${esc(lg.name)} (${lg.count})</button>`)
                  .join('\n                ')}
              </div>
            </div>`
          : ''
      }
      <div class="data-table-wrap" style="margin-bottom:40px">
        <table class="data-table">
          <thead>
            <tr>
              <th>Venue / Club</th>
              <th>Pint</th>
              <th>${esc(pieHeader)}</th>
              <th>Tea / Soft</th>
              <th>Early-Bird / Deal?</th>
              <th>Verified</th>
            </tr>
          </thead>
          <tbody data-vn-tbody>
            ${sorted
              .map((v) => {
                const qf = v.quickFacts || {};
                const href = `/venues/${v.category}/${v.slug}/`;
                return `<tr
                  data-vn-row
                  data-league="${esc(v.leagueOrType || '')}"
                  data-text="${esc(`${v.name} ${v.clubOrEvent || ''} ${v.city || ''} ${v.leagueOrType || ''}`)}"
                  data-pint="${qf.pintNum ?? 99}"
                  data-pie="${qf.pieOrMainNum ?? 99}"
                  data-tea="${qf.teaOrSoftNum ?? 99}">
                  <td>
                    <a href="${href}" style="font-weight:700;color:var(--brand-emerald)">${esc(v.name)}</a>
                    <div style="font-size:12px;color:var(--ink-muted)">${esc(v.clubOrEvent || v.leagueOrType || '')}${v.city ? ` · ${esc(v.city)}` : ''}</div>
                  </td>
                  <td class="mono"><strong>${typeof qf.pintNum === 'number' ? `£${qf.pintNum.toFixed(2)}` : 'TBC'}</strong></td>
                  <td class="mono">${typeof qf.pieOrMainNum === 'number' ? `£${qf.pieOrMainNum.toFixed(2)}` : 'TBC'}</td>
                  <td class="mono">${typeof qf.teaOrSoftNum === 'number' ? `£${qf.teaOrSoftNum.toFixed(2)}` : 'TBC'}</td>
                  <td style="font-size:13px;color:var(--ink-secondary)">${esc(qf.earlyBirdDeal || 'Standard concourse')}</td>
                  <td class="mono" style="font-size:12.5px">${formatShortMonthYear(v.lastVerified)}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    </div>`;
  };

  // 1. Build each of the 5 Sub-Hubs + their Individual 6-Block Venue Pages
  for (const sh of SPORT_SUBHUBS) {
    const list = venuesByCat.get(sh.slug) || [];
    if (!list.length) continue;
    const stats = calcStats(list);
    const subPath = `/venues/${sh.slug}/`;

    const subBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span><a href="/venues/">Sports &amp; Venues</a><span>/</span><span>${esc(sh.shortName)}</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <span class="badge badge--tier">${esc(sh.name)} · ${list.length} UK Venues</span>
          <time class="badge badge--verified" datetime="${esc(latestVerified)}">${esc(sh.seasonStamp)}</time>
        </div>
        <h1 class="page-band__title">${esc(sh.h1)}</h1>
        <p class="page-band__lead">${esc(sh.lead(list.length))}</p>

        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Pint</div>
            <div class="kpi-card__val">${stats.cheapestPint ? `£${stats.cheapestPint.quickFacts.pintNum.toFixed(2)}` : 'TBC'}</div>
            <div class="kpi-card__sub">${esc(stats.cheapestPint?.name || '')}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Most Expensive Pint</div>
            <div class="kpi-card__val">${stats.priciestPint ? `£${stats.priciestPint.quickFacts.pintNum.toFixed(2)}` : 'TBC'}</div>
            <div class="kpi-card__sub">${esc(stats.priciestPint?.name || '')}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Category Average Pint</div>
            <div class="kpi-card__val">${stats.avgPint ? `£${stats.avgPint.toFixed(2)}` : 'TBC'}</div>
            <div class="kpi-card__sub">Across ${list.length} tracked venues</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest ${esc(sh.pieLabel)}</div>
            <div class="kpi-card__val">${stats.cheapestPie ? `£${stats.cheapestPie.quickFacts.pieOrMainNum.toFixed(2)}` : 'TBC'}</div>
            <div class="kpi-card__sub">${esc(stats.cheapestPie?.name || '')}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${renderVenueIndexTable(list, sh.pieLabel)}

        <div class="editorial-box">
          <h2>Explore Other UK Sports &amp; Venue Price Indexes</h2>
          <div class="subpage-tabs" style="margin-top:12px">
            <a class="subpage-tab" href="/venues/">All Sports &amp; Venues</a>
            ${SPORT_SUBHUBS.filter((x) => x.slug !== sh.slug)
              .map((x) => `<a class="subpage-tab" href="/venues/${x.slug}/">${esc(x.name)} →</a>`)
              .join('')}
          </div>
        </div>
        ${(() => {
          const shFaqs = [
            {
              q: `How much is a pint at UK ${sh.shortName.toLowerCase()} venues in 2026/27?`,
              a: `Across the ${list.length} ${sh.shortName.toLowerCase()} venues tracked on MenuFinder, the average concourse pint is ${stats.avgPint ? `£${stats.avgPint.toFixed(2)}` : 'around £6.00–£7.50'}${stats.cheapestPint ? `, starting from £${stats.cheapestPint.quickFacts.pintNum.toFixed(2)} at ${stats.cheapestPint.name}` : ''}${stats.priciestPint ? ` up to £${stats.priciestPint.quickFacts.pintNum.toFixed(2)} at ${stats.priciestPint.name}` : ''}.`,
            },
            {
              q: `Are UK ${sh.shortName.toLowerCase()} venues cashless?`,
              a: 'Almost all major UK stadiums, racecourses, and national sporting venues operate cashless concourses (contactless card, Apple Pay, and Google Pay only). Check each individual venue page for payment and early-bird deal notes.',
            },
            {
              q: `Can you bring your own food or drink into UK ${sh.shortName.toLowerCase()} grounds?`,
              a: 'Rules vary by sport and venue: football stadiums generally prohibit bringing outside food and alcohol, while several cricket grounds, racecourse picnic enclosures, and Wimbledon allow picnics and sealed soft drinks. Click any venue above for its specific policy.',
            },
          ];
          return renderFaqSection(`${sh.name} Prices FAQs`, shFaqs);
        })()}
      </div>
    </section>`;

    const shFaqsSchema = [
      {
        q: `How much is a pint at UK ${sh.shortName.toLowerCase()} venues in 2026/27?`,
        a: `Across the ${list.length} ${sh.shortName.toLowerCase()} venues tracked on MenuFinder, the average concourse pint is ${stats.avgPint ? `£${stats.avgPint.toFixed(2)}` : 'around £6.00–£7.50'}${stats.cheapestPint ? `, starting from £${stats.cheapestPint.quickFacts.pintNum.toFixed(2)} at ${stats.cheapestPint.name}` : ''}${stats.priciestPint ? ` up to £${stats.priciestPint.quickFacts.pintNum.toFixed(2)} at ${stats.priciestPint.name}` : ''}.`,
      },
      {
        q: `Are UK ${sh.shortName.toLowerCase()} venues cashless?`,
        a: 'Almost all major UK stadiums, racecourses, and national sporting venues operate cashless concourses (contactless card, Apple Pay, and Google Pay only). Check each individual venue page for payment and early-bird deal notes.',
      },
      {
        q: `Can you bring your own food or drink into UK ${sh.shortName.toLowerCase()} grounds?`,
        a: 'Rules vary by sport and venue: football stadiums generally prohibit bringing outside food and alcohol, while several cricket grounds, racecourse picnic enclosures, and Wimbledon allow picnics and sealed soft drinks. Click any venue above for its specific policy.',
      },
    ];

    writePage(
      `venues/${sh.slug}/index.html`,
      renderLayout({
        title: sh.title,
        description: sh.desc(list.length),
        canonicalPath: subPath,
        activeNav: 'venues',
        modifiedTime: latestVerified,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Sports & Venues', item: `${SITE_URL}/venues/` },
              { '@type': 'ListItem', position: 3, name: sh.shortName, item: `${SITE_URL}${subPath}` },
            ],
          },
          ...makeFaqSchema(shFaqsSchema),
        ],
        bodyHtml: subBody,
      })
    );
    venueSitemapEntries.push({ url: subPath, lastmod: latestVerified });

    // Individual 6-Block Venue Pages (/venues/<cat>/<slug>/)
    for (const v of list) {
      const vPath = `/venues/${sh.slug}/${v.slug}/`;
      const qf = v.quickFacts || {};
      const verified = v.lastVerified || latestVerified;
      const pintDiff =
        typeof qf.pintNum === 'number' && typeof stats.avgPint === 'number'
          ? +(qf.pintNum - stats.avgPint).toFixed(2)
          : null;
      const diffSentence =
        pintDiff !== null
          ? pintDiff < 0
            ? `At £${qf.pintNum.toFixed(2)}, a draught pint at ${v.name} is £${Math.abs(pintDiff).toFixed(2)} cheaper than the ${sh.shortName} average (£${stats.avgPint.toFixed(2)}).`
            : pintDiff > 0
              ? `At £${qf.pintNum.toFixed(2)}, a draught pint at ${v.name} is £${pintDiff.toFixed(2)} above the ${sh.shortName} average (£${stats.avgPint.toFixed(2)}).`
              : `At £${qf.pintNum.toFixed(2)}, a draught pint at ${v.name} sits right on the ${sh.shortName} average (£${stats.avgPint.toFixed(2)}).`
          : `Compare ${v.name} concourse prices against the rest of our ${sh.name} index.`;

      const validNearby = (v.nearbyChains || []).filter((n) => n.slug && restaurantBySlug.has(n.slug));

      const vBody = `
      <section class="page-band">
        <div class="container">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="/">MenuFinder</a><span>/</span>
            <a href="/venues/">Sports &amp; Venues</a><span>/</span>
            <a href="${subPath}">${esc(sh.shortName)}</a><span>/</span>
            <span>${esc(v.name)}</span>
          </nav>
          <div class="badges" style="margin-bottom:12px">
            <a class="badge badge--tier" href="${subPath}">${esc(v.leagueOrType || sh.shortName)}${v.clubOrEvent ? ` · ${esc(v.clubOrEvent)}` : ''}</a>
            <time class="badge badge--verified" datetime="${esc(verified)}">Prices verified ${formatMonthYear(verified)}</time>
          </div>
          <h1 class="page-band__title">${esc(v.name)} Food &amp; Drink Prices (Pint, Pie &amp; Concourse Guide)</h1>
          <p class="page-band__lead">${esc(v.summary)}</p>

          <!-- Block 1: Quick-Fact Summary Strip -->
          <div class="kpi-strip">
            <div class="kpi-card">
              <div class="kpi-card__label">Draught Pint</div>
              <div class="kpi-card__val kpi-card__val--sm">${esc(qf.pint || 'TBC')}</div>
              <div class="kpi-card__sub">Concourse bar baseline</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">${esc(sh.pieLabel)}</div>
              <div class="kpi-card__val kpi-card__val--sm">${esc(qf.pieOrMain || 'TBC')}</div>
              <div class="kpi-card__sub">Standard kiosk food</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Tea / Coffee / Soft Drink</div>
              <div class="kpi-card__val kpi-card__val--sm">${esc(qf.teaOrSoft || 'TBC')}</div>
              <div class="kpi-card__sub">Hot &amp; soft drink baseline</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-card__label">Payment &amp; Rules</div>
              <div class="kpi-card__val kpi-card__val--sm">${esc(qf.paymentAndRules || 'Card Only')}</div>
              <div class="kpi-card__sub">${esc(qf.earlyBirdDeal || 'Check gate times')}</div>
            </div>
          </div>

          <div class="disclaimer-callout" role="note" aria-label="Venue pricing and allergy disclaimer">
            <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
            <div>
              <span class="disclaimer-callout__label">Matchday Pricing, Dietary &amp; Allergy Disclaimer</span>
              <p class="disclaimer-callout__text">
                ${esc(v.dataSourceNote || 'Prices are compiled from current-season concourse boards, press surveys, and fan reports for reference only.')} Kiosk availability varies by stand and event. V/VE options cannot be guaranteed allergen-free or gluten-free in busy concourse kitchens — always confirm directly with kiosk staff before ordering.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container" style="max-width:960px">
          <!-- Block 2: Core Concourse Price Table -->
          <section class="menu-section" id="concourse-prices" style="margin-bottom:32px">
            <div class="menu-section__head">
              <h2 class="menu-section__title">${esc(v.name)} Concourse Food &amp; Drink Price Table</h2>
              <span class="menu-section__count">${(v.prices || []).length} baseline items</span>
            </div>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Item</th><th>Price</th><th>Notes / Serving Size</th></tr>
                </thead>
                <tbody>
                  ${(v.prices || [])
                    .map(
                      (row) => `<tr>
                        <td><strong>${esc(row.item)}</strong></td>
                        <td class="mono"><strong>${esc(row.price)}</strong></td>
                        <td style="font-size:13.5px;color:var(--ink-secondary)">${esc(row.notes || '—')}</td>
                      </tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <!-- Block 3: Price vs. Average Comparison Callout -->
          <div class="caveat-callout" style="background:var(--brand-emerald-soft);border-color:rgba(27,94,63,0.28);border-left-color:var(--brand-emerald);margin-bottom:32px">
            <h2 class="caveat-callout__title" style="color:var(--brand-emerald)">How ${esc(v.name)} Compares to the ${esc(sh.shortName)} Average</h2>
            <p class="caveat-callout__text" style="color:var(--ink-primary)">
              ${esc(diffSentence)} See the full <a class="inline-link" href="${subPath}">${esc(sh.name)} Pint &amp; Pie Price Index</a> or compare against high-street chains in our <a class="inline-link" href="/uk-menu-price-index/">UK Menu Price Index</a>.
            </p>
          </div>

          <!-- Block 4: Matchday / Event-Day Practical Tips -->
          ${
            v.practicalTips?.length
              ? `<section class="editorial-box" id="practical-tips" style="margin-bottom:32px">
                  <h2>Matchday &amp; Event-Day Practical Tips at ${esc(v.name)}</h2>
                  <ul>${v.practicalTips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
                </section>`
              : ''
          }

          <!-- Block 5: Nearby Pre-Match / Pre-Event Chain Links -->
          ${
            validNearby.length
              ? `<section class="editorial-box" id="nearby-chains" style="margin-bottom:32px">
                  <h2>Cheaper Pre-Match &amp; Pre-Event Chains Nearby</h2>
                  <p>Want to beat stadium concourse prices before heading in? Check verified UK high-street menus for popular chains nearby:</p>
                  <div class="deal-grid" style="margin-top:14px;margin-bottom:0">
                    ${validNearby
                      .map((n) => {
                        const r = restaurantBySlug.get(n.slug);
                        return `<a class="deal-card" href="/restaurants/${esc(r.slug)}/">
                          <div class="deal-card__head">
                            <h3 class="deal-card__title">${esc(r.name)}</h3>
                            <span class="deal-card__price">${esc(r.typicalSpend)}</span>
                          </div>
                          <p class="deal-card__desc">${esc(n.note)}</p>
                        </a>`;
                      })
                      .join('')}
                  </div>
                </section>`
              : ''
          }

          <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;margin-bottom:32px">
            <div>
              <strong style="color:var(--ink-primary)">Spotted a pint or pie price change at ${esc(v.name)}?</strong>
              <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(verified)} — flag an update in 5 seconds.</span>
            </div>
            <a class="btn btn--outline btn--sm" href="/submit/?chain=venues&amp;name=${encodeURIComponent(v.name)}">Flag a Price Change →</a>
          </div>

          <!-- Block 6: FAQ Block -->
          ${
            v.faqs?.length
              ? `<section class="menu-section" id="faqs">
                  <div class="menu-section__head">
                    <h2 class="menu-section__title">${esc(v.name)} Food &amp; Drink FAQs</h2>
                    <span class="menu-section__count">${v.faqs.length} questions</span>
                  </div>
                  <div class="faq-list">
                    ${v.faqs
                      .map(
                        (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                          <summary>${esc(f.question)}</summary>
                          <p>${esc(f.answer)}</p>
                        </details>`
                      )
                      .join('')}
                  </div>
                </section>`
              : ''
          }
        </div>
      </section>`;

      const vTitleFull = `${v.name} Pint, Pie & Food Prices (2026/27) | MenuFinder`;
      const vTitle = vTitleFull.length <= 68 ? vTitleFull : `${v.name} Food & Pint Prices (2026/27)`;
      const vDesc = `${v.name}${v.clubOrEvent ? ` (${v.clubOrEvent})` : ''} concourse food & drink prices. Verified ${formatShortMonthYear(verified)}: pints ${qf.pint || 'TBC'}, ${sh.pieLabel.toLowerCase()} ${qf.pieOrMain || 'TBC'}, cashless & BYO rules.`;

      writePage(
        `venues/${sh.slug}/${v.slug}/index.html`,
        renderLayout({
          title: vTitle,
          description: vDesc.slice(0, 160),
          canonicalPath: vPath,
          activeNav: 'venues',
          modifiedTime: verified,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: vTitle,
              url: `${SITE_URL}${vPath}`,
              inLanguage: 'en-GB',
              dateModified: verified,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: 'Sports & Venues', item: `${SITE_URL}/venues/` },
                { '@type': 'ListItem', position: 3, name: sh.shortName, item: `${SITE_URL}${subPath}` },
                { '@type': 'ListItem', position: 4, name: v.name, item: `${SITE_URL}${vPath}` },
              ],
            },
            ...(v.faqs?.length
              ? [
                  {
                    '@context': 'https://schema.org',
                    '@type': 'FAQPage',
                    mainEntity: v.faqs.map((f) => ({
                      '@type': 'Question',
                      name: f.question,
                      acceptedAnswer: { '@type': 'Answer', text: f.answer },
                    })),
                  },
                ]
              : []),
          ],
          bodyHtml: vBody,
        })
      );
      venueSitemapEntries.push({ url: vPath, lastmod: verified });
    }
  }

  // 2. Master /venues/ Hub Page (Cross-Sport Price Index + 5 Sub-Hubs + Peak Calendar + Music Arenas)
  const overallStats = calcStats(sportsVenues);
  const musicArenas = restaurants.filter((r) => r.cuisineSlug === 'venues');
  const peakEventsCalendar = [
    { window: 'Dec – Jan', event: 'PDC World Darts Championship', venue: 'Alexandra Palace', href: '/venues/major-events/alexandra-palace/' },
    { window: 'Feb – Mar', event: 'Six Nations Rugby', venue: 'Twickenham, Principality & Murrayfield', href: '/venues/rugby-and-national/' },
    { window: 'Mar', event: 'Cheltenham Festival', venue: 'Cheltenham Racecourse', href: '/venues/horse-racing/cheltenham/' },
    { window: 'Apr', event: 'Grand National', venue: 'Aintree Racecourse', href: '/venues/horse-racing/aintree/' },
    { window: 'Apr – May', event: 'World Snooker Championship', venue: 'Crucible Theatre, Sheffield', href: '/venues/major-events/crucible-theatre/' },
    { window: 'Jun', event: 'Royal Ascot', venue: 'Ascot Racecourse', href: '/venues/horse-racing/ascot/' },
    { window: 'Jun – Jul', event: 'Wimbledon Championships', venue: 'All England Club', href: '/venues/major-events/wimbledon/' },
    { window: 'Jul', event: 'British Grand Prix', venue: 'Silverstone Circuit', href: '/venues/major-events/silverstone/' },
    { window: 'May – Sep', event: 'Test Cricket & T20 Blast', venue: "Lord's, Oval, Edgbaston & more", href: '/venues/cricket/' },
    { window: 'Aug – May', event: 'Premier League Season', venue: 'All 20 Premier League Stadiums', href: '/venues/football/' },
  ];

  const masterVenuesBody = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span><span>Sports &amp; Venues</span>
      </nav>
      <div class="badges" style="margin-bottom:12px">
        <span class="badge badge--tier">UK Sports &amp; Events Price Index · ${sportsVenues.length + musicArenas.length} Venues</span>
        <time class="badge badge--verified" datetime="${esc(latestVerified)}">Updated for 2026/27 season</time>
      </div>
      <h1 class="page-band__title">UK Sports Stadium, Racecourse &amp; Event Food &amp; Pint Prices</h1>
      <p class="page-band__lead">Compare matchday, race-day, and event-day pint, pie, Guinness, Pimm's, and burger prices across ${sportsVenues.length} UK football stadiums, racecourses, rugby/cricket grounds, and major sporting events — plus ${musicArenas.length} UK music arenas.</p>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Stadium Pint</div>
          <div class="kpi-card__val">${overallStats.cheapestPint ? `£${overallStats.cheapestPint.quickFacts.pintNum.toFixed(2)}` : 'TBC'}</div>
          <div class="kpi-card__sub">${esc(overallStats.cheapestPint?.name || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Most Expensive Pint</div>
          <div class="kpi-card__val">${overallStats.priciestPint ? `£${overallStats.priciestPint.quickFacts.pintNum.toFixed(2)}` : 'TBC'}</div>
          <div class="kpi-card__sub">${esc(overallStats.priciestPint?.name || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">UK Sports Venue Avg Pint</div>
          <div class="kpi-card__val">${overallStats.avgPint ? `£${overallStats.avgPint.toFixed(2)}` : 'TBC'}</div>
          <div class="kpi-card__sub">Across ${sportsVenues.length} sports venues</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Pie / Signature</div>
          <div class="kpi-card__val">${overallStats.cheapestPie ? `£${overallStats.cheapestPie.quickFacts.pieOrMainNum.toFixed(2)}` : 'TBC'}</div>
          <div class="kpi-card__sub">${esc(overallStats.cheapestPie?.name || '')}</div>
        </div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="section__head" style="margin-bottom:20px">
        <div>
          <span class="eyebrow">Browse by Sport &amp; Event</span>
          <h2 class="section__title">UK Sports &amp; Major Event Price Hubs</h2>
        </div>
      </div>
      <div class="cuisine-grid" style="margin-bottom:44px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">
        ${SPORT_SUBHUBS.map((sh) => {
          const list = venuesByCat.get(sh.slug) || [];
          const st = calcStats(list);
          return `<a class="cuisine-card" href="/venues/${sh.slug}/">
            <div class="cuisine-card__top"><span class="cuisine-card__count">${list.length} UK venues</span></div>
            <div>
              <h3 class="cuisine-card__title">${esc(sh.name)}</h3>
              <div class="cuisine-card__meta">Avg pint ${st.avgPint ? `£${st.avgPint.toFixed(2)}` : 'TBC'} · from ${st.cheapestPint ? `£${st.cheapestPint.quickFacts.pintNum.toFixed(2)}` : 'TBC'}</div>
            </div>
            <span class="cuisine-card__arrow">View ${esc(sh.shortName)} Index →</span>
          </a>`;
        }).join('')}
      </div>

      ${renderVenueIndexTable(sportsVenues, 'Pie / Main')}

      <div class="editorial-box" style="margin-bottom:44px">
        <h2>UK Peak Sporting Calendar — When Event Food Prices Spike</h2>
        <div class="data-table-wrap" style="margin-top:14px">
          <table class="data-table">
            <thead>
              <tr><th>Peak Window</th><th>Major Event / Season</th><th>Venue(s)</th><th>Price Guide</th></tr>
            </thead>
            <tbody>
              ${peakEventsCalendar
                .map(
                  (ev) => `<tr>
                    <td class="mono"><strong>${esc(ev.window)}</strong></td>
                    <td><strong>${esc(ev.event)}</strong></td>
                    <td>${esc(ev.venue)}</td>
                    <td><a href="${ev.href}" style="font-weight:700;color:var(--brand-emerald)">View Prices →</a></td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${
        musicArenas.length
          ? `<div class="section__head" style="margin-bottom:20px">
              <div>
                <span class="eyebrow">Concert &amp; Live Entertainment</span>
                <h2 class="section__title">UK Music Arena Concourse Pint &amp; Food Prices</h2>
              </div>
            </div>
            <div class="cards-grid">${musicArenas.map(renderRestaurantCard).join('')}</div>`
          : ''
      }
      ${(() => {
        const vnHubFaqs = [
          {
            q: 'Which UK sports stadiums and events are covered on MenuFinder?',
            a: `MenuFinder tracks concourse pint, pie, burger, Guinness, and signature food prices across ${sportsVenues.length} UK football stadiums (all 20 Premier League and 24 EFL Championship clubs), horse racing courses, rugby and national grounds, cricket grounds, and major annual events like Wimbledon, Cheltenham, Ally Pally, and Silverstone — plus ${musicArenas.length} major UK music arenas.`,
          },
          {
            q: 'Where is the cheapest pint at a UK sports stadium?',
            a: 'Among Premier League and EFL Championship stadiums, early-bird concourse deals (often 30–60 minutes after turnstiles open) and select northern grounds offer pints around £4.50–£5.50, while London stadiums, racecourses, and national venues typically range from £6.80 to £8.50+.',
          },
          {
            q: 'How often are UK stadium and event food prices updated?',
            a: 'Prices are checked ahead of each football season (2026/27) and before peak annual events such as Cheltenham Festival, the Grand National, Royal Ascot, Wimbledon, and the PDC World Darts Championship.',
          },
        ];
        return renderFaqSection('UK Sports Stadiums & Major Events FAQs', vnHubFaqs);
      })()}
    </div>
  </section>`;

  const venuesHubFaqs = [
    {
      q: 'Which UK sports stadiums and events are covered on MenuFinder?',
      a: `MenuFinder tracks concourse pint, pie, burger, Guinness, and signature food prices across ${sportsVenues.length} UK football stadiums (all 20 Premier League and 24 EFL Championship clubs), horse racing courses, rugby and national grounds, cricket grounds, and major annual events like Wimbledon, Cheltenham, Ally Pally, and Silverstone — plus ${musicArenas.length} major UK music arenas.`,
    },
    {
      q: 'Where is the cheapest pint at a UK sports stadium?',
      a: 'Among Premier League and EFL Championship stadiums, early-bird concourse deals (often 30–60 minutes after turnstiles open) and select northern grounds offer pints around £4.50–£5.50, while London stadiums, racecourses, and national venues typically range from £6.80 to £8.50+.',
    },
    {
      q: 'How often are UK stadium and event food prices updated?',
      a: 'Prices are checked ahead of each football season (2026/27) and before peak annual events such as Cheltenham Festival, the Grand National, Royal Ascot, Wimbledon, and the PDC World Darts Championship.',
    },
  ];

  writePage(
    'venues/index.html',
    renderLayout({
      title: 'UK Sports Stadium, Racecourse & Event Food & Pint Prices (2026/27) | MenuFinder',
      description: `Compare 2026/27 pint, pie, Guinness, Pimm's & burger prices across ${sportsVenues.length} UK football stadiums, racecourses, rugby/cricket grounds, major events & ${musicArenas.length} music arenas.`,
      canonicalPath: '/venues/',
      activeNav: 'venues',
      modifiedTime: latestVerified,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Sports & Venues', item: `${SITE_URL}/venues/` },
          ],
        },
        ...makeFaqSchema(venuesHubFaqs),
      ],
      bodyHtml: masterVenuesBody,
    })
  );
  venueSitemapEntries.unshift({ url: '/venues/', lastmod: latestVerified });
}

// =========================================================================
// 6E. UK TRAIN STATIONS (/train-stations/ and /train-stations/<slug>/)
// =========================================================================
if (trainStations.length > 0) {
  const renderStationTable = (outlets) => `<div class="data-table-wrap">
    <table class="data-table">
      <thead>
        <tr>
          <th>Outlet Name</th>
          <th>Category</th>
          <th>Concourse Location</th>
          <th>Tier</th>
          <th>Menu Link</th>
          <th>V / VE</th>
        </tr>
      </thead>
      <tbody>
        ${outlets
          .map((o) => {
            const linked = o.restaurantSlug && restaurantBySlug.has(o.restaurantSlug)
              ? restaurantBySlug.get(o.restaurantSlug)
              : null;
            const dietHtml = (o.dietary || [])
              .filter((d) => d === 'V' || d === 'VE' || d === 'VG')
              .map((d) => {
                const lbl = d === 'VG' ? 'VE' : d;
                return `<span class="badge ${lbl === 'VE' ? 'badge--vg' : 'badge--v'}">${lbl}</span>`;
              })
              .join(' ');
            const menuCell = linked
              ? `<a href="/restaurants/${esc(linked.slug)}/" style="font-weight:700;color:var(--brand-emerald)">View Menu →</a><div style="font-size:11.5px;color:var(--ink-muted)">Station surcharge applies</div>`
              : `<span style="font-size:12.5px;color:var(--ink-muted)">Station venue</span>`;
            return `<tr>
              <td>
                <strong>${esc(o.name)}</strong>
                ${o.note ? `<div style="font-size:12.5px;color:var(--ink-secondary);margin-top:2px">${esc(o.note)}</div>` : ''}
              </td>
              <td><span class="badge badge--tag">${esc(o.category)}</span></td>
              <td style="font-size:13.5px">${esc(o.location)}</td>
              <td class="mono">${esc(o.priceTier || '££')}</td>
              <td>${menuCell}</td>
              <td>${dietHtml || '<span style="color:var(--ink-muted);font-size:12px">Ask in-store</span>'}</td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>
  </div>`;

  for (const st of trainStations) {
    const stPath = `/train-stations/${st.slug}/`;
    const qf = st.quickFacts || {};
    const verified = st.lastVerified || latestVerified;
    const allOutlets = st.outlets || [];
    const grabOutlets = allOutlets.filter((o) => /grab|fast food/i.test(o.category || ''));
    const coffeeOutlets = allOutlets.filter((o) => /coffee|bakery/i.test(o.category || ''));
    const sitDownOutlets = allOutlets.filter((o) => /pub|sit-down|bar|restaurant/i.test(o.category || ''));
    const otherOutlets = allOutlets.filter(
      (o) => !grabOutlets.includes(o) && !coffeeOutlets.includes(o) && !sitDownOutlets.includes(o)
    );
    const mergedGrab = [...grabOutlets, ...otherOutlets];

    const validOnboard = (st.onboardOperators || [])
      .filter((slug) => restaurantBySlug.has(slug))
      .map((slug) => restaurantBySlug.get(slug));

    const stBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span>
          <a href="/train-stations/">Train Stations</a><span>/</span>
          <span>${esc(st.shortName || st.name)}</span>
        </nav>
        <div class="badges" style="margin-bottom:12px">
          <span class="badge badge--tier">${esc(st.city)} · ${allOutlets.length} Station Outlets</span>
          <time class="badge badge--verified" datetime="${esc(verified)}">Prices verified ${formatMonthYear(verified)}</time>
        </div>
        <h1 class="page-band__title">${esc(st.name)} Restaurants, Coffee &amp; Food Guide</h1>
        <p class="page-band__lead">${esc(st.summary)}</p>

        <!-- Block 1: Quick-Fact Summary Strip -->
        <div class="kpi-strip">
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Coffee</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.cheapestCoffee || 'Check concourse')}</div>
            <div class="kpi-card__sub">Regular coffee baseline</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Cheapest Hot Breakfast / Grab-and-Go</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.cheapestBreakfast || 'Greggs / M&S')}</div>
            <div class="kpi-card__sub">Quick platform pick</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Best Sit-Down / Bar</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.bestSitDown || 'Station pub / café')}</div>
            <div class="kpi-card__sub">Pre-train food &amp; pints</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Early-Morning &amp; Late-Night</div>
            <div class="kpi-card__val kpi-card__val--sm">${esc(qf.lateEarlyNotes || 'Opens pre-6:00am')}</div>
            <div class="kpi-card__sub">Commuter opening hours</div>
          </div>
        </div>

        <div class="disclaimer-callout" role="note" aria-label="Station markup, dietary and allergy disclaimer">
          <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
          <div>
            <span class="disclaimer-callout__label">Station Pricing, Dietary &amp; Allergy Disclaimer</span>
            <p class="disclaimer-callout__text">
              Franchise stores inside major UK railway stations (including Greggs, Upper Crust, Costa, Pret, and WHSmith) routinely sit on higher travel-hub pricing tiers than standard high-street branches. V (Vegetarian) and VE (Vegan) tags are compiled for reference only — we cannot guarantee gluten-free or allergen-free preparation; always verify ingredients directly in-store before ordering.
            </p>
          </div>
        </div>

        <!-- Block 2: Jump Navigation Bar -->
        <nav class="subpage-tabs" aria-label="Jump to station dining sections">
          ${mergedGrab.length ? `<a class="subpage-tab" href="#grab-and-go">Grab &amp; Go (${mergedGrab.length})</a>` : ''}
          ${coffeeOutlets.length ? `<a class="subpage-tab" href="#coffee-and-bakery">Coffee &amp; Bakery (${coffeeOutlets.length})</a>` : ''}
          ${sitDownOutlets.length ? `<a class="subpage-tab" href="#sit-down-and-pubs">Sit-Down &amp; Pubs (${sitDownOutlets.length})</a>` : ''}
          <a class="subpage-tab" href="#station-benchmarks">Station vs. High Street Prices</a>
          <a class="subpage-tab" href="#platform-tips">Platform Tips</a>
        </nav>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <!-- Block 3: Structured Station Dining Tables -->
        ${
          mergedGrab.length
            ? `<section class="menu-section" id="grab-and-go" style="margin-bottom:36px">
                <div class="menu-section__head">
                  <h2 class="menu-section__title">Grab &amp; Go and Fast Food at ${esc(st.shortName || st.name)}</h2>
                  <span class="menu-section__count">${mergedGrab.length} outlets</span>
                </div>
                ${renderStationTable(mergedGrab)}
              </section>`
            : ''
        }

        ${
          coffeeOutlets.length
            ? `<section class="menu-section" id="coffee-and-bakery" style="margin-bottom:36px">
                <div class="menu-section__head">
                  <h2 class="menu-section__title">Coffee Shops &amp; Bakeries at ${esc(st.shortName || st.name)}</h2>
                  <span class="menu-section__count">${coffeeOutlets.length} outlets</span>
                </div>
                ${renderStationTable(coffeeOutlets)}
              </section>`
            : ''
        }

        ${
          sitDownOutlets.length
            ? `<section class="menu-section" id="sit-down-and-pubs" style="margin-bottom:36px">
                <div class="menu-section__head">
                  <h2 class="menu-section__title">Sit-Down Restaurants &amp; Station Pubs at ${esc(st.shortName || st.name)}</h2>
                  <span class="menu-section__count">${sitDownOutlets.length} outlets</span>
                </div>
                ${renderStationTable(sitDownOutlets)}
              </section>`
            : ''
        }

        <!-- Block 4: Station Markup Benchmark Table -->
        <section class="menu-section" id="station-benchmarks" style="margin-bottom:36px">
          <div class="menu-section__head">
            <h2 class="menu-section__title">${esc(st.shortName || st.name)} vs. High Street Price Benchmarks</h2>
            <span class="menu-section__count">${(st.benchmarks || []).length} benchmarks</span>
          </div>
          <p class="menu-section__desc">Compare station concourse prices against our <a class="inline-link" href="/uk-menu-price-index/">UK Menu Price Index</a> and <a class="inline-link" href="/meal-deals/">UK Supermarket Meal Deal Tracker</a>.</p>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Item</th><th>Station Price</th><th>High-Street Baseline</th><th>Markup / Tip</th></tr>
              </thead>
              <tbody>
                ${(st.benchmarks || [])
                  .map(
                    (b) => `<tr>
                      <td><strong>${esc(b.item)}</strong></td>
                      <td class="mono"><strong>${esc(b.stationPrice)}</strong></td>
                      <td class="mono">${esc(b.highStreetPrice)}</td>
                      <td style="font-size:13.5px;color:var(--ink-secondary)">${esc(b.markupNote)}</td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Block 5: Practical Station Notes & Onboard Crossover -->
        <section class="editorial-box" id="platform-tips" style="margin-bottom:36px">
          <h2>Platform Tips, Barriers &amp; Onboard Train Dining</h2>
          <ul>
            ${st.practicalNotes?.beyondBarriers ? `<li><strong>Beyond the Ticket Barriers:</strong> ${esc(st.practicalNotes.beyondBarriers)}</li>` : ''}
            ${st.practicalNotes?.quickDash ? `<li><strong>Best 2-Minute Platform Dash:</strong> ${esc(st.practicalNotes.quickDash)}</li>` : ''}
            ${st.practicalNotes?.onboardNote ? `<li><strong>Station vs. Onboard Train Food:</strong> ${esc(st.practicalNotes.onboardNote)}</li>` : ''}
          </ul>
          ${
            validOnboard.length
              ? `<div style="margin-top:16px">
                  <strong style="font-size:13.5px;color:var(--ink-primary)">Compare Onboard Train Menus Departing ${esc(st.shortName || st.name)}:</strong>
                  <div class="subpage-tabs" style="margin-top:10px">
                    ${validOnboard
                      .map((op) => `<a class="subpage-tab" href="/restaurants/${esc(op.slug)}/">${esc(op.name)} Onboard Menu →</a>`)
                      .join('')}
                    <a class="subpage-tab" href="/travel/">All UK Train &amp; Ferry Menus →</a>
                  </div>
                </div>`
              : `<p style="margin-top:12px"><a class="inline-link" href="/travel/">Compare UK onboard train &amp; ferry menus →</a></p>`
          }
        </section>

        <div class="editorial-box" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding:18px 22px;margin-bottom:36px">
          <div>
            <strong style="color:var(--ink-primary)">Spotted a new opening or price change inside ${esc(st.shortName || st.name)}?</strong>
            <span style="color:var(--ink-secondary);font-size:14px"> Verified ${formatDate(verified)} — flag an update in 5 seconds.</span>
          </div>
          <a class="btn btn--outline btn--sm" href="/submit/?chain=train-stations&amp;name=${encodeURIComponent(st.name)}">Flag a Price Change →</a>
        </div>

        <!-- Block 6: FAQ Block -->
        ${
          st.faqs?.length
            ? `<section class="menu-section" id="faqs">
                <div class="menu-section__head">
                  <h2 class="menu-section__title">${esc(st.shortName || st.name)} Food &amp; Dining FAQs</h2>
                  <span class="menu-section__count">${st.faqs.length} questions</span>
                </div>
                <div class="faq-list">
                  ${st.faqs
                    .map(
                      (f, idx) => `<details class="faq-item"${idx === 0 ? ' open' : ''}>
                        <summary>${esc(f.question)}</summary>
                        <p>${esc(f.answer)}</p>
                      </details>`
                    )
                    .join('')}
                </div>
              </section>`
            : ''
        }
      </div>
    </section>`;

    const stTitleFull = `${st.name} Restaurants, Coffee & Food Prices (${CURRENT_YEAR}) | MenuFinder`;
    const stTitle = stTitleFull.length <= 68 ? stTitleFull : `${st.shortName || st.name} Food, Pubs & Prices (${CURRENT_YEAR})`;
    const stDesc = `${st.name} dining guide (${allOutlets.length} outlets): cheapest coffee, Greggs/Pret/M&S station markups, pubs inside the station & onboard train menus. Verified ${formatShortMonthYear(verified)}.`;

    writePage(
      `train-stations/${st.slug}/index.html`,
      renderLayout({
        title: stTitle,
        description: stDesc.slice(0, 160),
        canonicalPath: stPath,
        activeNav: 'train-stations',
        modifiedTime: verified,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: stTitle,
            url: `${SITE_URL}${stPath}`,
            inLanguage: 'en-GB',
            dateModified: verified,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Train Stations', item: `${SITE_URL}/train-stations/` },
              { '@type': 'ListItem', position: 3, name: st.shortName || st.name, item: `${SITE_URL}${stPath}` },
            ],
          },
          ...(st.faqs?.length
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'FAQPage',
                  mainEntity: st.faqs.map((f) => ({
                    '@type': 'Question',
                    name: f.question,
                    acceptedAnswer: { '@type': 'Answer', text: f.answer },
                  })),
                },
              ]
            : []),
        ],
        bodyHtml: stBody,
      })
    );
    stationSitemapEntries.push({ url: stPath, lastmod: verified });
  }

  // Master /train-stations/ Hub Page
  const londonStations = trainStations.filter((s) => s.group === 'london');
  const regionalHubs = trainStations.filter((s) => s.group === 'regional-hub');
  const interchanges = trainStations.filter((s) => s.group !== 'london' && s.group !== 'regional-hub');
  const sortedByCoffee = [...trainStations].sort(
    (a, b) => (a.quickFacts?.cheapestCoffeeNum ?? 99) - (b.quickFacts?.cheapestCoffeeNum ?? 99)
  );
  const cheapestCoffeeSt = sortedByCoffee[0];
  const cheapestMealDealSt = [...trainStations].sort(
    (a, b) => (a.quickFacts?.cheapestMealDealNum ?? 99) - (b.quickFacts?.cheapestMealDealNum ?? 99)
  )[0];
  const pubsCount = trainStations.filter((s) => (s.outlets || []).some((o) => /pub|bar/i.test(o.category || ''))).length;

  const renderStationCard = (st) => `<a class="restaurant-card" href="/train-stations/${st.slug}/">
    <div class="restaurant-card__top">
      <span class="badge badge--tier">${esc(st.city)}</span>
      <span class="mono" style="font-size:12.5px;color:var(--ink-muted)">${(st.outlets || []).length} outlets</span>
    </div>
    <h3 class="restaurant-card__title">${esc(st.name)}</h3>
    <p class="restaurant-card__desc">${esc(st.summary)}</p>
    <div class="restaurant-card__meta">
      <span>Coffee: <strong>${st.quickFacts?.cheapestCoffeeNum ? `from £${st.quickFacts.cheapestCoffeeNum.toFixed(2)}` : 'Varies'}</strong></span>
      <span>Meal Deal: <strong>${st.quickFacts?.cheapestMealDealNum ? `from £${st.quickFacts.cheapestMealDealNum.toFixed(2)}` : 'Varies'}</strong></span>
    </div>
    <span class="restaurant-card__cta">View ${esc(st.shortName || st.name)} Food Guide →</span>
  </a>`;

  const hubStationsBody = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="/">MenuFinder</a><span>/</span><span>Train Stations</span>
      </nav>
      <div class="badges" style="margin-bottom:12px">
        <span class="badge badge--tier">UK Railway Station Dining · ${trainStations.length} Major Stations</span>
        <time class="badge badge--verified" datetime="${esc(latestVerified)}">Prices verified ${formatMonthYear(latestVerified)}</time>
      </div>
      <h1 class="page-band__title">UK Train Station Restaurants, Pubs &amp; Food Price Index (${CURRENT_YEAR})</h1>
      <p class="page-band__lead">Compare concourse coffee shops, Greggs &amp; Upper Crust station markups, supermarket meal deals, and platform pubs across ${trainStations.length} major UK railway stations — plus direct links to onboard rail menus.</p>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Station Coffee</div>
          <div class="kpi-card__val">${cheapestCoffeeSt?.quickFacts?.cheapestCoffeeNum ? `£${cheapestCoffeeSt.quickFacts.cheapestCoffeeNum.toFixed(2)}` : '—'}</div>
          <div class="kpi-card__sub">${esc(cheapestCoffeeSt?.shortName || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest Station Meal Deal</div>
          <div class="kpi-card__val">${cheapestMealDealSt?.quickFacts?.cheapestMealDealNum ? `£${cheapestMealDealSt.quickFacts.cheapestMealDealNum.toFixed(2)}` : '—'}</div>
          <div class="kpi-card__sub">${esc(cheapestMealDealSt?.shortName || '')}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Stations with Pubs Inside</div>
          <div class="kpi-card__val">${pubsCount} / ${trainStations.length}</div>
          <div class="kpi-card__sub">Pre-train pints &amp; sit-down</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">UK Stations Tracked</div>
          <div class="kpi-card__val">${trainStations.length}</div>
          <div class="kpi-card__sub">London termini &amp; regional hubs</div>
        </div>
      </div>

      <div class="disclaimer-callout" role="note" aria-label="Station markup and allergy disclaimer">
        <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
        <div>
          <span class="disclaimer-callout__label">Station Markup &amp; Allergen Disclaimer</span>
          <p class="disclaimer-callout__text">
            Major Network Rail stations often operate higher travel-hub pricing tiers than standard high-street stores. Always verify live prices on concourse boards and confirm allergens directly in-store.
          </p>
        </div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      ${
        londonStations.length
          ? `<div class="section__head" style="margin-bottom:20px">
              <div>
                <span class="eyebrow">London Termini</span>
                <h2 class="section__title">London Train Station Dining Guides (${londonStations.length})</h2>
              </div>
            </div>
            <div class="cards-grid" style="margin-bottom:44px">${londonStations.map(renderStationCard).join('')}</div>`
          : ''
      }

      ${
        regionalHubs.length
          ? `<div class="section__head" style="margin-bottom:20px">
              <div>
                <span class="eyebrow">Major Regional Hubs</span>
                <h2 class="section__title">UK City-Centre Station Guides (${regionalHubs.length})</h2>
              </div>
            </div>
            <div class="cards-grid" style="margin-bottom:44px">${regionalHubs.map(renderStationCard).join('')}</div>`
          : ''
      }

      ${
        interchanges.length
          ? `<div class="section__head" style="margin-bottom:20px">
              <div>
                <span class="eyebrow">Regional Interchanges</span>
                <h2 class="section__title">High-Traffic UK Interchange Stations (${interchanges.length})</h2>
              </div>
            </div>
            <div class="cards-grid" style="margin-bottom:48px">${interchanges.map(renderStationCard).join('')}</div>`
          : ''
      }

      <div data-station-index>
        <div class="section__head" style="margin-bottom:18px">
          <div>
            <span class="eyebrow">UK Station Price Index</span>
            <h2 class="section__title">Compare Station Coffee, Breakfast &amp; Meal Deal Prices</h2>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <input type="search" data-st-search placeholder="Filter station or city (e.g. Euston, York)..." aria-label="Filter train stations" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);min-width:220px">
            <select data-st-sort aria-label="Sort train stations" style="padding:8px 12px;border-radius:10px;border:1px solid var(--border-strong);background:var(--bg-card);font-weight:600">
              <option value="coffee">Sort: Cheapest Coffee</option>
              <option value="breakfast">Sort: Cheapest Grab-and-Go</option>
              <option value="mealdeal">Sort: Cheapest Meal Deal</option>
            </select>
          </div>
        </div>
        <div class="data-table-wrap" style="margin-bottom:40px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Station</th>
                <th>City</th>
                <th>Cheapest Coffee</th>
                <th>Cheapest Grab-and-Go</th>
                <th>Meal Deal</th>
                <th>Best Sit-Down / Pub</th>
                <th>Outlets</th>
              </tr>
            </thead>
            <tbody data-st-tbody>
              ${sortedByCoffee
                .map((st) => {
                  const qf = st.quickFacts || {};
                  return `<tr
                    data-st-row
                    data-text="${esc(`${st.name} ${st.city}`)}"
                    data-coffee="${qf.cheapestCoffeeNum ?? 99}"
                    data-breakfast="${qf.cheapestBreakfastNum ?? 99}"
                    data-mealdeal="${qf.cheapestMealDealNum ?? 99}">
                    <td><a href="/train-stations/${st.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(st.shortName || st.name)}</a></td>
                    <td>${esc(st.city)}</td>
                    <td class="mono"><strong>${typeof qf.cheapestCoffeeNum === 'number' ? `£${qf.cheapestCoffeeNum.toFixed(2)}` : '—'}</strong></td>
                    <td class="mono">${typeof qf.cheapestBreakfastNum === 'number' ? `£${qf.cheapestBreakfastNum.toFixed(2)}` : '—'}</td>
                    <td class="mono">${typeof qf.cheapestMealDealNum === 'number' ? `£${qf.cheapestMealDealNum.toFixed(2)}` : '—'}</td>
                    <td style="font-size:13px;color:var(--ink-secondary)">${esc(qf.bestSitDown || '—')}</td>
                    <td class="mono">${(st.outlets || []).length}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="editorial-box">
        <h2>Buying Before You Board vs. Onboard Train Catering</h2>
        <p>Not sure whether to grab food on the concourse or wait for the onboard trolley? Compare station prices against our <a class="inline-link" href="/travel/">UK Trains &amp; Ferries onboard dining hub</a> (Avanti West Coast, LNER, GWR, Eurostar, TransPennine Express, CrossCountry &amp; Caledonian Sleeper) and our <a class="inline-link" href="/meal-deals/">UK Supermarket Meal Deal Tracker</a>.</p>
      </div>
      ${renderFaqSection('UK Train Station Dining & Prices FAQs', [
        {
          q: 'Are Greggs, Costa, and Pret prices higher inside UK train stations?',
          a: 'Yes — franchised outlets inside Network Rail managed stations typically sit on higher travel-hub pricing tiers, adding roughly 15%–30% compared with standard high-street branches (for example, Greggs sausage rolls and Costa lattes cost more on major London and regional concourses).',
        },
        {
          q: 'Which UK train stations have the best supermarket meal deals?',
          a: 'Stations with an M&S Simply Food, Sainsbury\'s Local, Tesco Express, or Boots (such as London Euston, Waterloo, Paddington, Victoria, Manchester Piccadilly, and Birmingham New Street) usually offer much better value than airside or travel-hub WHSmith branches.',
        },
        {
          q: 'Are food outlets located before or after the ticket barriers?',
          a: 'At most major UK railway termini, the widest choice of pubs, coffee shops, and supermarkets sits on the main concourse before the ticket barriers, with only limited coffee kiosks past the gates. Each station guide above flags barrier access and early/late opening hours.',
        },
      ])}
    </div>
  </section>`;

  const stationHubFaqs = [
    {
      q: 'Are Greggs, Costa, and Pret prices higher inside UK train stations?',
      a: 'Yes — franchised outlets inside Network Rail managed stations typically sit on higher travel-hub pricing tiers, adding roughly 15%–30% compared with standard high-street branches (for example, Greggs sausage rolls and Costa lattes cost more on major London and regional concourses).',
    },
    {
      q: 'Which UK train stations have the best supermarket meal deals?',
      a: 'Stations with an M&S Simply Food, Sainsbury\'s Local, Tesco Express, or Boots (such as London Euston, Waterloo, Paddington, Victoria, Manchester Piccadilly, and Birmingham New Street) usually offer much better value than airside or travel-hub WHSmith branches.',
    },
    {
      q: 'Are food outlets located before or after the ticket barriers?',
      a: 'At most major UK railway termini, the widest choice of pubs, coffee shops, and supermarkets sits on the main concourse before the ticket barriers, with only limited coffee kiosks past the gates. Each station guide above flags barrier access and early/late opening hours.',
    },
  ];

  writePage(
    'train-stations/index.html',
    renderLayout({
      title: `UK Train Station Restaurants, Pubs & Food Prices (${CURRENT_YEAR}) | MenuFinder`,
      description: `Compare food options, coffee & Greggs station markups, supermarket meal deals & platform pubs across ${trainStations.length} major UK train stations including St Pancras, Euston & Manchester Piccadilly.`,
      canonicalPath: '/train-stations/',
      activeNav: 'train-stations',
      modifiedTime: latestVerified,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Train Stations', item: `${SITE_URL}/train-stations/` },
          ],
        },
        ...makeFaqSchema(stationHubFaqs),
      ],
      bodyHtml: hubStationsBody,
    })
  );
  stationSitemapEntries.unshift({ url: '/train-stations/', lastmod: latestVerified });
}

// =========================================================================
// 6F. UK AIRLINES IN-FLIGHT MENUS (/airlines/, /airlines/<slug>/, BA short/long-haul)
// =========================================================================
if (airlines.length > 0) {
  const airportBySlug = new Map(airports.map((a) => [a.slug, a]));

  const REGION_META = [
    { key: 'uk-flagship', title: 'UK Flagship Airlines', desc: 'British Airways (Short-Haul & Long-Haul) and Virgin Atlantic in-flight menus and cabin guides.' },
    { key: 'uk-short-haul', title: 'UK Budget & Leisure Airlines', desc: 'Buy-on-board cafés, meal deals, and pre-order options on easyJet, Ryanair, Jet2, TUI, and Wizz Air UK.' },
    { key: 'europe-regional', title: 'European & UK Regional Carriers', desc: 'Short-haul buy-on-board cafés and hybrid European carriers flying from UK airports.' },
    { key: 'transatlantic', title: 'Transatlantic Airlines', desc: 'North American carriers flying between the UK, US, and Canada with complimentary long-haul dining.' },
    { key: 'middle-east-africa', title: 'Middle East & Africa Airlines', desc: 'Full-service Gulf, Middle East, and African carriers operating long-haul routes from UK hubs.' },
    { key: 'asia-pacific', title: 'Asia-Pacific Airlines', desc: 'Complimentary multi-course long-haul dining on UK flights to Asia and Australia.' },
    { key: 'latin-caribbean', title: 'Caribbean & Latin America Airlines', desc: 'Full-service long-haul catering on direct flights from London to Latin America and the Caribbean.' },
  ];

  function cateringBadgeStyle(type) {
    if (type === 'Complimentary') return 'background:#ecfdf5;color:#065f46;border-color:#a7f3d0';
    if (type === 'Hybrid') return 'background:#eff6ff;color:#1e40af;border-color:#bfdbfe';
    return 'background:#fffbeb;color:#92400e;border-color:#fde68a';
  }

  function renderAirlineDisclaimer(airlineName, isIndexStudy = false) {
    const compareStrip =
      !isIndexStudy && airlineName !== 'UK Airlines'
        ? `<div class="pr-spoke-callout">
            <span><strong>How does ${esc(airlineName)} compare?</strong> See tea, beer, Pringles &amp; family meal deal rankings across all 68 UK airlines.</span>
            <a class="pr-spoke-callout__link" href="/airlines/uk-inflight-food-drink-price-index/">UK Airline Food &amp; Drink Price Index →</a>
          </div>`
        : !isIndexStudy && airlineName === 'UK Airlines'
          ? `<div class="pr-spoke-callout pr-spoke-callout--dark">
              <span><strong>New ${CURRENT_YEAR} Study:</strong> Cheapest &amp; most expensive tea, 330ml beer, Pringles &amp; family baskets in the sky + interactive Buy Before You Fly calculator &amp; CSV dataset.</span>
              <a class="btn btn--sage btn--sm" href="/airlines/uk-inflight-food-drink-price-index/">Read the ${CURRENT_YEAR} Price Index Study →</a>
            </div>`
          : '';
    return `<div class="disclaimer-callout" role="note" aria-label="In-flight pricing, dietary and allergy disclaimer">
      <div class="disclaimer-callout__label">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
        In-Flight Pricing, Dietary &amp; Allergy Disclaimer
      </div>
      <p><strong><em>${esc(airlineName)} in-flight menus, buy-on-board prices, Avios rates, and cabin inclusions vary by route, aircraft, and season and may sell out onboard. Dietary tags (V / VE / GF) are for guidance only — always check onboard packaging and confirm allergens directly with cabin crew before eating, and pre-order special meals at least 24–48 hours before departure.</em></strong></p>
    </div>${compareStrip}`;
  }

  function renderAirportLinksSection(airlineName, airportSlugs, extraTerminalLinks = []) {
    const links = [];
    for (const tl of extraTerminalLinks) {
      links.push(`<a class="tag-pill" href="${tl.href}" style="text-decoration:none">${esc(tl.label)} →</a>`);
    }
    const seen = new Set(extraTerminalLinks.map((t) => t.airportSlug).filter(Boolean));
    for (const slug of airportSlugs || []) {
      if (seen.has(slug)) continue;
      const ap = airportBySlug.get(slug);
      if (!ap) continue;
      links.push(`<a class="tag-pill" href="/airports/${ap.slug}/" style="text-decoration:none">${esc(ap.shortName || ap.name)} (${esc(ap.iata || '')}) →</a>`);
    }
    if (!links.length) return '';
    return `<div class="editorial-box" style="margin-top:28px">
      <h2>Compare UK Airport Food Before You Fly ${esc(airlineName)}</h2>
      <p>Deciding whether to eat in the terminal or buy onboard? Compare airside pint, breakfast, and meal deal prices at ${esc(airlineName)}'s main UK departure airports, or check the full <a class="inline-link" href="/airlines/">UK Airlines In-Flight Price Index</a>.</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
        ${links.join('\n        ')}
      </div>
    </div>`;
  }

  function renderMenuTables(tables = []) {
    if (!tables || !tables.length) return '';
    return tables
      .map((t, idx) => {
        const hasDietaryTags = (t.rows || []).some((row) =>
          row.some((cell) => /\b(V|VE|GF)\b/.test(String(cell || '')))
        );
        return `<div style="margin-bottom:32px" id="table-${idx + 1}">
          <h2 style="font-size:21px;margin-bottom:12px">${esc(t.title)}</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>${(t.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${(t.rows || [])
                  .map(
                    (row) => `<tr>${row
                      .map((cell, ci) =>
                        ci === 0
                          ? `<td><strong>${esc(cell)}</strong></td>`
                          : ci === 1
                            ? `<td class="mono"><strong>${esc(cell)}</strong></td>`
                            : `<td style="font-size:13.5px;color:var(--ink-secondary)">${esc(cell)}</td>`
                      )
                      .join('')}</tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
          ${
            hasDietaryTags
              ? `<p style="font-size:12.5px;color:var(--ink-muted);margin-top:8px"><em>Dietary note: V = Vegetarian, VE = Vegan, GF = Gluten-Free as listed on the airline menu. Always verify ingredients and allergens on onboard packaging or with cabin crew before consuming.</em></p>`
              : ''
          }
        </div>`;
      })
      .join('\n');
  }

  function renderCabinTable(cabins = []) {
    if (!cabins || !cabins.length) return '';
    return `<div style="margin-bottom:32px" id="cabin-guide">
      <h2 style="font-size:21px;margin-bottom:12px">In-Flight Dining by Cabin Class</h2>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:28%">Cabin Class</th>
              <th>What's Included</th>
            </tr>
          </thead>
          <tbody>
            ${cabins
              .map(
                (c) => `<tr>
                  <td><strong>${esc(c.cabin)}</strong></td>
                  <td style="font-size:14px;color:var(--ink-secondary);line-height:1.55">${esc(c.included)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
      <p style="font-size:12.5px;color:var(--ink-muted);margin-top:8px"><em>Menu dishes rotate by route and season. Special dietary meals (Vegetarian, Vegan, Halal, Kosher, Gluten Intolerant, Child) should be requested via Manage My Booking at least 24–48 hours before departure.</em></p>
    </div>`;
  }

  function renderAirlineFaqs(faqs = []) {
    return renderFaqSection('Frequently Asked Questions', faqs);
  }

  function trimMeta(str, maxLen = 158) {
    let s = String(str || '').replace(/\s+/g, ' ').trim();
    if (esc(s).length <= maxLen) return s;
    while (s.length > 40 && esc(`${s}…`).length > maxLen) {
      s = s.slice(0, s.lastIndexOf(' ') > 30 ? s.lastIndexOf(' ') : s.length - 1);
    }
    return `${s.replace(/[.,;:\-–]+$/, '')}…`;
  }

  const BA_TERMINAL_LINKS = [
    { href: '/airports/heathrow/terminal-5/', label: 'Heathrow Terminal 5 (BA Main Hub)', airportSlug: 'heathrow' },
    { href: '/airports/heathrow/terminal-3/', label: 'Heathrow Terminal 3', airportSlug: 'heathrow' },
    { href: '/airports/gatwick/south-terminal/', label: 'Gatwick South Terminal', airportSlug: 'gatwick' },
    { href: '/airports/london-city/', label: 'London City Airport (LCY)', airportSlug: 'london-city' },
  ];

  // Build each airline page
  for (const al of airlines) {
    const verifiedMonth = formatMonthYear(al.lastVerified || latestVerified);

    if (al.isParentHub && al.slug === 'british-airways') {
      // British Airways Parent Hub (/airlines/british-airways/)
      const baBody = `
      <section class="page-band">
        <div class="container">
          <nav class="breadcrumb">
            <a href="/">MenuFinder</a><span>/</span><a href="/airlines/">Airlines</a><span>/</span><span>${esc(al.name)}</span>
          </nav>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">
            <span class="tag-pill" style="${cateringBadgeStyle(al.cateringType)};font-weight:700">${esc(al.cateringType)}</span>
            <span class="verified-badge">Prices verified ${esc(verifiedMonth)}</span>
          </div>
          <h1 class="page-band__title">${esc(al.name)} In-Flight Menu &amp; Prices (${CURRENT_YEAR})</h1>
          <p class="page-band__lead">${esc(al.summary)}</p>

          <div class="subpage-tabs" role="navigation" aria-label="British Airways menu sections" style="margin:18px 0 22px">
            <a class="subpage-tab is-active" href="/airlines/british-airways/">Overview</a>
            <a class="subpage-tab" href="/airlines/british-airways/short-haul/">Short-Haul (High Life Café)</a>
            <a class="subpage-tab" href="/airlines/british-airways/long-haul/">Long-Haul Cabin Dining</a>
          </div>

          ${renderAirlineDisclaimer(al.name)}

          <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-bottom:32px">
            ${(al.children || [])
              .map(
                (ch) => `<a class="cuisine-card" href="/airlines/british-airways/${ch.slug}/">
                <div class="cuisine-card__top">
                  <span class="cuisine-card__count">${esc(ch.cateringType)}</span>
                </div>
                <div>
                  <h2 class="cuisine-card__title" style="font-size:20px">${esc(ch.name)}</h2>
                  <p class="cuisine-card__meta" style="margin-top:8px;line-height:1.5">${esc(ch.cardSummary)}</p>
                </div>
                <span class="cuisine-card__arrow">View ${esc(ch.shortName)} Menu &amp; Prices →</span>
              </a>`
              )
              .join('')}
          </div>

          <div style="margin-bottom:28px">
            <h2 style="font-size:21px;margin-bottom:12px">British Airways Catering at a Glance (${CURRENT_YEAR})</h2>
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Route &amp; Cabin</th>
                    <th>Catering Policy</th>
                    <th>Typical Cost / Avios</th>
                    <th>Full Guide</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Short-Haul Euro Traveller (Economy)</strong></td>
                    <td>Free water + light snack; paid High Life Café</td>
                    <td class="mono">Rolls £5.50–£6.50 · Spirits £6.50–£7.00 (from 575 Avios)</td>
                    <td><a class="inline-link" href="/airlines/british-airways/short-haul/">High Life Café Menu →</a></td>
                  </tr>
                  <tr>
                    <td><strong>Short-Haul Club Europe (Business)</strong></td>
                    <td>Complimentary breakfast, lunch, afternoon tea or dinner + bar</td>
                    <td class="mono">Included</td>
                    <td><a class="inline-link" href="/airlines/british-airways/short-haul/">Short-Haul Guide →</a></td>
                  </tr>
                  <tr>
                    <td><strong>Long-Haul World Traveller &amp; Plus</strong></td>
                    <td>Complimentary 3-course meal, second meal/snack &amp; full bar</td>
                    <td class="mono">Included</td>
                    <td><a class="inline-link" href="/airlines/british-airways/long-haul/">Long-Haul Guide →</a></td>
                  </tr>
                  <tr>
                    <td><strong>Long-Haul Club World &amp; First</strong></td>
                    <td>Multi-course dining, afternoon tea, Champagne &amp; Dine Anytime (First)</td>
                    <td class="mono">Included</td>
                    <td><a class="inline-link" href="/airlines/british-airways/long-haul/">Long-Haul Guide →</a></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          ${
            al.routeExceptions?.length
              ? `<div class="editorial-box" style="margin-bottom:24px;border-left:4px solid #d97706">
                  <h2>Key Route Exceptions to Know</h2>
                  <ul style="margin:10px 0 0 18px;line-height:1.65;color:var(--ink-secondary)">
                    ${al.routeExceptions.map((ex) => `<li>${esc(ex)}</li>`).join('')}
                  </ul>
                </div>`
              : ''
          }

          ${
            al.specialMeals
              ? `<div class="editorial-box" style="margin-bottom:24px">
                  <h2>Special &amp; Dietary Meals Pre-Order</h2>
                  <p>${esc(al.specialMeals)}</p>
                </div>`
              : ''
          }

          ${renderAirportLinksSection(al.name, al.ukAirports, BA_TERMINAL_LINKS)}
          ${renderAirlineFaqs(al.faqs)}

          <div class="editorial-box" style="margin-top:28px">
            <h2>Spotted an Updated In-Flight Price?</h2>
            <p>Airline buy-on-board menus rotate seasonally. <a class="inline-link" href="/submit/?chain=airlines&amp;name=${encodeURIComponent(al.name)}">Flag a price or menu update in 5 seconds →</a></p>
          </div>
        </div>
      </section>`;

      writePage(
        `airlines/${al.slug}/index.html`,
        renderLayout({
          title: `${al.name} In-Flight Menu & High Life Café Prices (${CURRENT_YEAR}) | MenuFinder`,
          description: trimMeta(`${al.name} UK in-flight menu guide for ${CURRENT_YEAR}: compare Short-Haul High Life Café GBP & Avios prices, Long-Haul cabin meals, route exceptions & special meals.`),
          canonicalPath: `/airlines/${al.slug}/`,
          activeNav: 'airlines',
          modifiedTime: al.lastVerified || latestVerified,
          jsonLd: [
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: `${al.name} In-Flight Menu & Prices (${CURRENT_YEAR})`,
              url: `${SITE_URL}/airlines/${al.slug}/`,
              dateModified: al.lastVerified || latestVerified,
            },
            {
              '@context': 'https://schema.org',
              '@type': 'BreadcrumbList',
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
                { '@type': 'ListItem', position: 2, name: 'Airlines', item: `${SITE_URL}/airlines/` },
                { '@type': 'ListItem', position: 3, name: al.name, item: `${SITE_URL}/airlines/${al.slug}/` },
              ],
            },
            ...makeFaqSchema(al.faqs),
          ],
          bodyHtml: baBody,
        })
      );
      airlineSitemapEntries.push({ url: `/airlines/${al.slug}/`, lastmod: al.lastVerified || latestVerified });

      // Build BA Child Pages (short-haul & long-haul)
      for (const ch of al.children || []) {
        const chPath = `/airlines/${al.slug}/${ch.slug}/`;
        const chBody = `
        <section class="page-band">
          <div class="container">
            <nav class="breadcrumb">
              <a href="/">MenuFinder</a><span>/</span><a href="/airlines/">Airlines</a><span>/</span><a href="/airlines/british-airways/">British Airways</a><span>/</span><span>${esc(ch.shortName)}</span>
            </nav>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">
              <span class="tag-pill" style="${cateringBadgeStyle(ch.cateringType)};font-weight:700">${esc(ch.cateringType)}</span>
              <span class="verified-badge">Prices verified ${esc(verifiedMonth)}</span>
            </div>
            <h1 class="page-band__title">${esc(ch.name)} Menu &amp; Prices (${CURRENT_YEAR})</h1>
            <p class="page-band__lead">${esc(ch.summary)}</p>

            <div class="subpage-tabs" role="navigation" aria-label="British Airways menu sections" style="margin:18px 0 22px">
              <a class="subpage-tab" href="/airlines/british-airways/">Overview</a>
              <a class="subpage-tab${ch.slug === 'short-haul' ? ' is-active' : ''}" href="/airlines/british-airways/short-haul/">Short-Haul (High Life Café)</a>
              <a class="subpage-tab${ch.slug === 'long-haul' ? ' is-active' : ''}" href="/airlines/british-airways/long-haul/">Long-Haul Cabin Dining</a>
            </div>

            ${renderAirlineDisclaimer(ch.name)}

            ${
              ch.policyNote
                ? `<div class="editorial-box" style="margin-bottom:28px">
                    <h2>Payment, Pre-Order &amp; Service Notes</h2>
                    <p>${esc(ch.policyNote)}</p>
                  </div>`
                : ''
            }

            ${renderMenuTables(ch.tables)}
            ${renderCabinTable(ch.cabins)}

            ${
              al.specialMeals
                ? `<div class="editorial-box" style="margin-bottom:24px">
                    <h2>Special &amp; Dietary Meals Pre-Order</h2>
                    <p>${esc(al.specialMeals)}</p>
                  </div>`
                : ''
            }

            ${renderAirportLinksSection(al.name, al.ukAirports, BA_TERMINAL_LINKS)}
            ${renderAirlineFaqs(ch.faqs)}

            <div class="editorial-box" style="margin-top:28px">
              <h2>Spotted an Updated In-Flight Price?</h2>
              <p>High Life Café items and seasonal menus change through the year. <a class="inline-link" href="/submit/?chain=airlines&amp;name=${encodeURIComponent(ch.name)}">Flag a price or menu update in 5 seconds →</a></p>
            </div>
          </div>
        </section>`;

        writePage(
          `airlines/${al.slug}/${ch.slug}/index.html`,
          renderLayout({
            title: `${ch.name} Menu & Prices (${CURRENT_YEAR}) | MenuFinder`,
            description: trimMeta(`${ch.name} ${CURRENT_YEAR} menu guide: ${ch.cardSummary}`),
            canonicalPath: chPath,
            activeNav: 'airlines',
            modifiedTime: al.lastVerified || latestVerified,
            jsonLd: [
              {
                '@context': 'https://schema.org',
                '@type': 'WebPage',
                name: `${ch.name} Menu & Prices (${CURRENT_YEAR})`,
                url: `${SITE_URL}${chPath}`,
                dateModified: al.lastVerified || latestVerified,
              },
              {
                '@context': 'https://schema.org',
                '@type': 'BreadcrumbList',
                itemListElement: [
                  { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
                  { '@type': 'ListItem', position: 2, name: 'Airlines', item: `${SITE_URL}/airlines/` },
                  { '@type': 'ListItem', position: 3, name: al.name, item: `${SITE_URL}/airlines/${al.slug}/` },
                  { '@type': 'ListItem', position: 4, name: ch.shortName, item: `${SITE_URL}${chPath}` },
                ],
              },
              ...makeFaqSchema(ch.faqs),
            ],
            bodyHtml: chBody,
          })
        );
        airlineSitemapEntries.push({ url: chPath, lastmod: al.lastVerified || latestVerified });
      }
      continue;
    }

    // Standard Airline Page (/airlines/<slug>/)
    const extraTerminals = [];
    if (al.slug === 'virgin-atlantic') {
      extraTerminals.push(
        { href: '/airports/heathrow/terminal-3/', label: 'Heathrow Terminal 3 (Virgin Hub)', airportSlug: 'heathrow' },
        { href: '/airports/manchester/terminal-2/', label: 'Manchester Terminal 2', airportSlug: 'manchester' }
      );
    } else if (al.slug === 'easyjet') {
      extraTerminals.push(
        { href: '/airports/gatwick/north-terminal/', label: 'Gatwick North Terminal', airportSlug: 'gatwick' },
        { href: '/airports/gatwick/south-terminal/', label: 'Gatwick South Terminal', airportSlug: 'gatwick' }
      );
    } else if (al.slug === 'emirates') {
      extraTerminals.push(
        { href: '/airports/heathrow/terminal-3/', label: 'Heathrow Terminal 3', airportSlug: 'heathrow' },
        { href: '/airports/gatwick/north-terminal/', label: 'Gatwick North Terminal', airportSlug: 'gatwick' }
      );
    }

    const alBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb">
          <a href="/">MenuFinder</a><span>/</span><a href="/airlines/">Airlines</a><span>/</span><span>${esc(al.name)}</span>
        </nav>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">
          <span class="tag-pill" style="${cateringBadgeStyle(al.cateringType)};font-weight:700">${esc(al.cateringType)}</span>
          ${al.currency ? `<span class="tag-pill">Currency: ${esc(al.currency)}</span>` : ''}
          <span class="verified-badge">Prices verified ${esc(verifiedMonth)}</span>
        </div>
        <h1 class="page-band__title">${esc(al.name)} In-Flight Menu &amp; Prices (${CURRENT_YEAR})</h1>
        <p class="page-band__lead">${esc(al.summary)}</p>

        <div class="kpi-strip" style="margin:20px 0 24px">
          <div class="kpi-card">
            <div class="kpi-card__label">Catering Type</div>
            <div class="kpi-card__val" style="font-size:20px">${esc(al.cateringType)}</div>
            <div class="kpi-card__sub">${esc(al.currency || 'Included / Card')}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Meal Deal / Meals</div>
            <div class="kpi-card__val" style="font-size:20px">${esc(al.mealDealText || 'See Menu')}</div>
            <div class="kpi-card__sub">Onboard benchmark</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">Coffee / Hot Drink</div>
            <div class="kpi-card__val" style="font-size:20px">${esc(al.coffeeText || 'See Menu')}</div>
            <div class="kpi-card__sub">Standard cup</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-card__label">UK Departure Hubs</div>
            <div class="kpi-card__val" style="font-size:20px">${(al.ukAirports || []).length || 'UK'}</div>
            <div class="kpi-card__sub">Linked to terminal guides</div>
          </div>
        </div>

        ${renderAirlineDisclaimer(al.name)}

        ${
          al.policyNote
            ? `<div class="editorial-box" style="margin-bottom:28px">
                <h2>Onboard Policy, Payment &amp; Pre-Order Notes</h2>
                <p>${esc(al.policyNote)}</p>
              </div>`
            : ''
        }

        ${renderMenuTables(al.tables)}
        ${renderCabinTable(al.cabins)}

        ${
          al.specialMeals
            ? `<div class="editorial-box" style="margin-bottom:24px">
                <h2>Special &amp; Dietary Meals</h2>
                <p>${esc(al.specialMeals)}</p>
              </div>`
            : ''
        }

        ${renderAirportLinksSection(al.name, al.ukAirports, extraTerminals)}
        ${renderAirlineFaqs(al.faqs)}

        <div class="editorial-box" style="margin-top:28px">
          <h2>Spotted an Updated In-Flight Price?</h2>
          <p>Airline onboard cafés and bar lists change seasonally. <a class="inline-link" href="/submit/?chain=airlines&amp;name=${encodeURIComponent(al.name)}">Flag a price or menu update in 5 seconds →</a></p>
        </div>
      </div>
    </section>`;

    writePage(
      `airlines/${al.slug}/index.html`,
      renderLayout({
        title: `${al.name} In-Flight Menu & Prices (${CURRENT_YEAR}) | MenuFinder`,
        description: trimMeta(`${al.name} ${CURRENT_YEAR} in-flight menu & prices (${al.cateringType}): ${al.mealDealText ? `meal deal ${al.mealDealText}, ` : ''}${al.summary}`),
        canonicalPath: `/airlines/${al.slug}/`,
        activeNav: 'airlines',
        modifiedTime: al.lastVerified || latestVerified,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: `${al.name} In-Flight Menu & Prices (${CURRENT_YEAR})`,
            url: `${SITE_URL}/airlines/${al.slug}/`,
            dateModified: al.lastVerified || latestVerified,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Airlines', item: `${SITE_URL}/airlines/` },
              { '@type': 'ListItem', position: 3, name: al.name, item: `${SITE_URL}/airlines/${al.slug}/` },
            ],
          },
          ...makeFaqSchema(al.faqs),
        ],
        bodyHtml: alBody,
      })
    );
    airlineSitemapEntries.push({ url: `/airlines/${al.slug}/`, lastmod: al.lastVerified || latestVerified });
  }

  // Master /airlines/ Hub Page
  const bobCount = airlines.filter((a) => a.cateringType === 'Buy-on-Board').length;
  const hybridCount = airlines.filter((a) => a.cateringType === 'Hybrid').length;
  const compCount = airlines.filter((a) => a.cateringType === 'Complimentary').length;
  const gbpDeals = airlines.filter((a) => typeof a.mealDealNum === 'number' && String(a.mealDealText || '').startsWith('£'));
  const cheapestGbpDeal = gbpDeals.sort((a, b) => a.mealDealNum - b.mealDealNum)[0];

  const hubAirlinesBody = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Airlines</span></nav>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">
        <span class="eyebrow" style="margin-bottom:0">In-Flight Dining &amp; Buy-on-Board Price Index</span>
        <span class="verified-badge">Prices verified ${esc(formatMonthYear(latestVerified))}</span>
      </div>
      <h1 class="page-band__title">UK Airlines In-Flight Menus &amp; Prices (${CURRENT_YEAR})</h1>
      <p class="page-band__lead">Compare buy-on-board cafés, meal deal prices, coffee &amp; bar lists, and complimentary long-haul cabin dining across ${airlines.length} airlines flying from UK airports.</p>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">UK-Departing Airlines</div>
          <div class="kpi-card__val">${airlines.length}</div>
          <div class="kpi-card__sub">${airlineSitemapEntries.length + 1} total in-flight guides</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Buy-on-Board / Hybrid</div>
          <div class="kpi-card__val">${bobCount + hybridCount}</div>
          <div class="kpi-card__sub">${bobCount} BoB · ${hybridCount} Hybrid</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Complimentary Long-Haul</div>
          <div class="kpi-card__val">${compCount}</div>
          <div class="kpi-card__sub">Meals &amp; drinks included</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Cheapest UK Meal Deal</div>
          <div class="kpi-card__val">${cheapestGbpDeal ? esc(cheapestGbpDeal.mealDealText) : '£9.50'}</div>
          <div class="kpi-card__sub">${cheapestGbpDeal ? esc(cheapestGbpDeal.name) : 'TUI & Wizz Air UK'}</div>
        </div>
      </div>

      ${renderAirlineDisclaimer('UK Airlines')}

      <div data-airline-index style="margin-top:28px">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:14px;margin-bottom:16px">
          <div>
            <h2 style="font-size:22px;margin-bottom:4px">UK Airline In-Flight Price Index</h2>
            <p style="font-size:14px;color:var(--ink-secondary);margin:0">Filter by catering policy, search by airline or UK airport, and sort by meal deal or coffee price.</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
            <input type="search" data-al-search placeholder="Search airline or airport…" aria-label="Search airlines" style="padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;min-width:210px">
            <select data-al-sort aria-label="Sort airlines" style="padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;background:#fff">
              <option value="featured">Sort: Featured</option>
              <option value="mealdeal">Sort: Cheapest Meal Deal</option>
              <option value="coffee">Sort: Cheapest Coffee</option>
              <option value="name">Sort: A–Z</option>
            </select>
          </div>
        </div>

        <div class="filter-bar" style="margin-bottom:16px;display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="filter-pill is-active" data-al-type="all">All (${airlines.length})</button>
          <button type="button" class="filter-pill" data-al-type="Buy-on-Board">Buy-on-Board (${bobCount})</button>
          <button type="button" class="filter-pill" data-al-type="Hybrid">Hybrid (${hybridCount})</button>
          <button type="button" class="filter-pill" data-al-type="Complimentary">Complimentary (${compCount})</button>
        </div>

        <div class="data-table-wrap" style="margin-bottom:40px">
          <table class="data-table">
            <thead>
              <tr>
                <th>Airline</th>
                <th>Catering</th>
                <th>Meal Deal / Meals</th>
                <th>Coffee / Tea</th>
                <th>Currency</th>
                <th>Main UK Departure Hubs</th>
              </tr>
            </thead>
            <tbody data-al-tbody>
              ${airlines
                .map((al, idx) => {
                  const apLinks = (al.ukAirports || [])
                    .slice(0, 3)
                    .map((slug) => {
                      const ap = airportBySlug.get(slug);
                      return ap ? `<a href="/airports/${ap.slug}/" style="color:var(--ink-secondary);text-decoration:underline">${esc(ap.shortName || ap.name)}</a>` : '';
                    })
                    .filter(Boolean)
                    .join(', ');
                  const apSearch = (al.ukAirports || [])
                    .map((slug) => {
                      const ap = airportBySlug.get(slug);
                      return ap ? `${ap.name} ${ap.iata || ''}` : slug;
                    })
                    .join(' ');
                  return `<tr
                    data-al-row
                    data-order="${idx}"
                    data-type="${esc(al.cateringType)}"
                    data-name="${esc(al.name.toLowerCase())}"
                    data-text="${esc(`${al.name} ${al.cateringType} ${apSearch}`)}"
                    data-mealdeal="${typeof al.mealDealNum === 'number' ? al.mealDealNum : 99}"
                    data-coffee="${typeof al.coffeeNum === 'number' ? al.coffeeNum : 99}">
                    <td><a href="/airlines/${al.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(al.name)}</a></td>
                    <td><span class="tag-pill" style="${cateringBadgeStyle(al.cateringType)};font-size:12px">${esc(al.cateringType)}</span></td>
                    <td class="mono"><strong>${esc(al.mealDealText || '—')}</strong></td>
                    <td class="mono">${esc(al.coffeeText || '—')}</td>
                    <td class="mono" style="font-size:13px">${esc(al.currency || '—')}</td>
                    <td style="font-size:13px">${apLinks || 'UK Airports'}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${REGION_META.map((reg) => {
        const items = airlines.filter((a) => a.region === reg.key);
        if (!items.length) return '';
        return `<section style="margin-bottom:36px">
          <h2 style="font-size:22px;margin-bottom:4px">${esc(reg.title)}</h2>
          <p style="font-size:14px;color:var(--ink-secondary);margin-bottom:16px">${esc(reg.desc)}</p>
          <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">
            ${items
              .map(
                (al) => `<a class="cuisine-card" href="/airlines/${al.slug}/">
                <div class="cuisine-card__top">
                  <span class="cuisine-card__count">${esc(al.cateringType)}</span>
                </div>
                <div>
                  <h3 class="cuisine-card__title">${esc(al.name)}</h3>
                  <div class="cuisine-card__meta">${esc(al.mealDealText || 'In-flight menu')} · ${esc(al.coffeeText || 'Drinks')}</div>
                </div>
                <span class="cuisine-card__arrow">View ${esc(al.name)} Menu →</span>
              </a>`
              )
              .join('')}
          </div>
        </section>`;
      }).join('\n')}

      <div class="editorial-box">
        <h2>Eat in the Terminal or Buy Onboard?</h2>
        <p>Compare onboard buy-on-board cafés against airside terminal dining in our <a class="inline-link" href="/airports/">UK Airports Dining Guide</a>, check <a class="inline-link" href="/meal-deals/">UK Supermarket &amp; Boots/WHSmith Meal Deals</a> before boarding, or compare rail &amp; ferry menus in our <a class="inline-link" href="/travel/">UK Trains &amp; Ferries Hub</a>.</p>
      </div>
      ${renderFaqSection('UK Airlines In-Flight Menus & Prices FAQs', [
        {
          q: 'Which UK budget airline has the cheapest in-flight meal deal?',
          a: 'TUI Airways and Wizz Air UK currently tie for the lowest GBP onboard meal deal at £9.50 (sandwich/roll + drink + snack), closely followed by easyJet at £9.75 and Jet2 at £11.00 (which includes both Pringles and a sweet treat). Ryanair prices in euros (€12.50 standard / €14.00 hot meal deal).',
        },
        {
          q: 'Which airlines flying from the UK still include free meals and alcohol?',
          a: 'Long-haul full-service carriers — including British Airways (long-haul), Virgin Atlantic, Emirates, Qatar Airways, Etihad, Singapore Airlines, Delta, United, American, and JetBlue — still include complimentary meals and drinks in Economy (note Saudia is strictly alcohol-free). On short-haul European flights from the UK, Aegean Airlines and Turkish Airlines still serve full complimentary meals.',
        },
        {
          q: `Can I pay with cash on UK flights in ${CURRENT_YEAR}?`,
          a: 'No — almost all UK-departing airlines (including British Airways, easyJet, Ryanair, Jet2, TUI, Wizz Air, and Aer Lingus) operate cashless cabins accepting contactless card and chip & PIN. Note that some long-haul aircraft (such as TUI flights over 7 hours) require a physical card rather than Apple Pay or Google Pay.',
        },
        {
          q: 'How far in advance must I pre-order special dietary meals on flights?',
          a: 'Most full-service airlines require at least 24 hours\' notice for standard special meals (Vegetarian, Vegan, Halal, Gluten Intolerant, Child) and 48 hours\' notice for Kosher meals. On buy-on-board airlines, always check onboard packaging and confirm allergens directly with cabin crew.',
        },
      ])}
    </div>
  </section>`;

  const airlineHubFaqs = [
    {
      q: 'Which UK budget airline has the cheapest in-flight meal deal?',
      a: 'TUI Airways and Wizz Air UK currently tie for the lowest GBP onboard meal deal at £9.50 (sandwich/roll + drink + snack), closely followed by easyJet at £9.75 and Jet2 at £11.00 (which includes both Pringles and a sweet treat). Ryanair prices in euros (€12.50 standard / €14.00 hot meal deal).',
    },
    {
      q: 'Which airlines flying from the UK still include free meals and alcohol?',
      a: 'Long-haul full-service carriers — including British Airways (long-haul), Virgin Atlantic, Emirates, Qatar Airways, Etihad, Singapore Airlines, Delta, United, American, and JetBlue — still include complimentary meals and drinks in Economy (note Saudia is strictly alcohol-free). On short-haul European flights from the UK, Aegean Airlines and Turkish Airlines still serve full complimentary meals.',
    },
    {
      q: `Can I pay with cash on UK flights in ${CURRENT_YEAR}?`,
      a: 'No — almost all UK-departing airlines (including British Airways, easyJet, Ryanair, Jet2, TUI, Wizz Air, and Aer Lingus) operate cashless cabins accepting contactless card and chip & PIN. Note that some long-haul aircraft (such as TUI flights over 7 hours) require a physical card rather than Apple Pay or Google Pay.',
    },
    {
      q: 'How far in advance must I pre-order special dietary meals on flights?',
      a: 'Most full-service airlines require at least 24 hours\' notice for standard special meals (Vegetarian, Vegan, Halal, Gluten Intolerant, Child) and 48 hours\' notice for Kosher meals. On buy-on-board airlines, always check onboard packaging and confirm allergens directly with cabin crew.',
    },
  ];

  writePage(
    'airlines/index.html',
    renderLayout({
      title: `UK Airlines In-Flight Menus, Buy-on-Board Prices & Cabin Guides (${CURRENT_YEAR}) | MenuFinder`,
      description: `Compare ${CURRENT_YEAR} in-flight menus, buy-on-board meal deals, coffee & bar prices, and complimentary cabin dining across ${airlines.length} UK-departing airlines.`,
      canonicalPath: '/airlines/',
      activeNav: 'airlines',
      modifiedTime: latestVerified,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: `UK Airlines In-Flight Menus & Prices (${CURRENT_YEAR})`,
          url: `${SITE_URL}/airlines/`,
          dateModified: latestVerified,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Airlines', item: `${SITE_URL}/airlines/` },
          ],
        },
        ...makeFaqSchema(airlineHubFaqs),
      ],
      bodyHtml: hubAirlinesBody,
    })
  );
  airlineSitemapEntries.unshift({ url: '/airlines/', lastmod: latestVerified });

  // =========================================================================
  // 6F-2. OUTREACH PR LANDING PAGE (/airlines/uk-inflight-food-drink-price-index/)
  // =========================================================================
  {
    const FX_TO_GBP = { '£': 1, '€': 0.84, CHF: 0.89, '$': 0.78 };
    const DEAL_SKIP_RE = /\b(deal|combo|bundle|2 for|3 |mix & match|upgrade|box|platter|\+ )\b/i;

    const parseGbp = (str) => {
      if (!str) return null;
      const s = String(str);
      let m;
      if ((m = s.match(/£\s*(\d+(?:\.\d{1,2})?)/))) return parseFloat(m[1]);
      if ((m = s.match(/€\s*(\d+(?:\.\d{1,2})?)/))) return +(parseFloat(m[1]) * FX_TO_GBP['€']).toFixed(2);
      if ((m = s.match(/CHF\s*(\d+(?:\.\d{1,2})?)/i))) return +(parseFloat(m[1]) * FX_TO_GBP.CHF).toFixed(2);
      if ((m = s.match(/\$\s*(\d+(?:\.\d{1,2})?)/))) return +(parseFloat(m[1]) * FX_TO_GBP['$']).toFixed(2);
      return null;
    };

    const findStandalone = (al, nameRe) => {
      const tables = al.isParentHub ? al.children?.[0]?.tables || [] : al.tables || [];
      for (const t of tables) {
        for (const row of t.rows || []) {
          const name = String(row[0] || '');
          if (DEAL_SKIP_RE.test(name)) continue;
          if (nameRe.test(name)) {
            const gbp = parseGbp(row[1]);
            if (gbp !== null) return gbp;
          }
        }
      }
      return null;
    };

    // Curated overrides where standalone menu figures are verified outside combo rows
    const VERIFIED_OVERRIDES = {
      'wizz-air': { tea: 4.0, beer: 6.0, pringles: 3.0, sandwich: 7.0, mealDeal: 9.5 },
      vueling: { tea: 2.52, beer: 4.2, pringles: 2.94, sandwich: 6.3, mealDeal: 9.24 },
      jet2: { tea: 3.6, beer: 5.5, pringles: 2.85, sandwich: 5.6, mealDeal: 11.0 },
      easyjet: { tea: 3.5, beer: 5.85, pringles: 2.85, sandwich: 5.75, mealDeal: 9.75 },
      ryanair: { tea: 3.15, beer: 5.46, pringles: 2.73, sandwich: 5.67, mealDeal: 10.5 },
      tui: { tea: 3.5, beer: 5.85, pringles: 2.85, sandwich: 5.85, mealDeal: 9.5 },
      'british-airways': { tea: 3.2, beer: 5.5, pringles: 2.5, sandwich: 5.5, mealDeal: null },
      aurigny: { tea: 3.0, beer: 5.0, pringles: 2.5, sandwich: null, mealDeal: 5.5 },
    };

    const prRows = airlines.map((al) => {
      if (al.cateringType === 'Complimentary') {
        return {
          slug: al.slug,
          name: al.name,
          cateringType: al.cateringType,
          currency: al.currency || 'Complimentary',
          tea: 0,
          beer: 0,
          pringles: 0,
          sandwich: 0,
          mealDeal: 0,
          isComplimentary: true,
        };
      }
      const ov = VERIFIED_OVERRIDES[al.slug] || {};
      const tea =
        ov.tea !== undefined
          ? ov.tea
          : findStandalone(al, /\b(tea|twinings|yorkshire|bewley|clipper|brodies)\b/i) ??
            findStandalone(al, /\b(coffee|americano|latte|lavazza|costa|nescaf|illy|dallmayr|segafredo|miró|delta coffee|turkish coffee)\b/i) ??
            parseGbp(al.coffeeText);
      const beer =
        ov.beer !== undefined
          ? ov.beer
          : findStandalone(al, /\b(beer|lager|heineken|moretti|budweiser|mahou|san miguel|bavaria|carlsberg|efes|sagres|mikkeller|ipa|cider|pilsner|gull|ringnes|warsteiner|stella)\b/i);
      const pringles =
        ov.pringles !== undefined
          ? ov.pringles
          : findStandalone(al, /\b(pringles)\b/i) ?? findStandalone(al, /\b(crisps|chips|nuts|pretzels|popcorn)\b/i);
      const sandwich =
        ov.sandwich !== undefined
          ? ov.sandwich
          : findStandalone(al, /\b(sandwich|toastie|panini|baguette|wrap|roll|ciabatta|croissant|focaccia|burger|smørrebrød|bun)\b/i);
      const mealDeal = ov.mealDeal !== undefined ? ov.mealDeal : parseGbp(al.mealDealText);
      return {
        slug: al.slug,
        name: al.name,
        cateringType: al.cateringType,
        currency: al.currency || 'GBP / EUR',
        tea,
        beer,
        pringles,
        sandwich,
        mealDeal,
        isComplimentary: false,
      };
    });

    // Sort Buy-on-Board & Hybrid first (highest visibility for journalists), then Complimentary A-Z
    const prRowsSorted = [
      ...prRows.filter((r) => !r.isComplimentary).sort((a, b) => (b.beer || 0) - (a.beer || 0) || a.name.localeCompare(b.name)),
      ...prRows.filter((r) => r.isComplimentary).sort((a, b) => a.name.localeCompare(b.name)),
    ];

    // Write downloadable CSV dataset to dist/data/uk-airline-food-drink-price-index.csv
    const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const fmtCsvPrice = (r, val) => (r.isComplimentary ? 'Complimentary' : typeof val === 'number' ? val.toFixed(2) : '');
    const csvLines = [
      ['Airline', 'Catering Type', 'Original Currency', 'Tea / Hot Drink (GBP)', 'Beer 330ml (GBP)', 'Pringles / Crisps 40g (GBP)', 'Sandwich / Roll (GBP)', 'Meal Deal (GBP)', 'MenuFinder URL'].map(csvCell).join(','),
      ...prRowsSorted.map((r) =>
        [
          r.name,
          r.cateringType,
          r.currency,
          fmtCsvPrice(r, r.tea),
          fmtCsvPrice(r, r.beer),
          fmtCsvPrice(r, r.pringles),
          fmtCsvPrice(r, r.sandwich),
          fmtCsvPrice(r, r.mealDeal),
          `${SITE_URL}/airlines/${r.slug}/`,
        ]
          .map(csvCell)
          .join(',')
      ),
    ];
    writePage('data/uk-airline-food-drink-price-index.csv', csvLines.join('\n') + '\n');

    const fmtCell = (r, val) =>
      r.isComplimentary
        ? '<span class="pr-inc">Included</span>'
        : typeof val === 'number'
          ? `<strong>£${val.toFixed(2)}</strong>`
          : '<span style="color:var(--ink-muted)">—</span>';

    const top6Hubs = [
      { slug: 'manchester', label: 'Manchester Airport (MAN)', sub: 'T2 & T3 airside pints & Boots vs WHSmith' },
      { slug: 'liverpool', label: 'Liverpool Airport (LPL)', sub: 'Regional terminal markup & meal deal guide' },
      { slug: 'gatwick', label: 'London Gatwick (LGW)', sub: 'North & South Terminal food & pubs' },
      { slug: 'stansted', label: 'London Stansted (STN)', sub: 'Ryanair hub airside Wetherspoon & cafés' },
      { slug: 'heathrow', label: 'London Heathrow (LHR)', sub: 'T2, T3, T4 & T5 dining & satellite warnings' },
      { slug: 'luton', label: 'London Luton (LTN)', sub: 'easyJet & Wizz Air hub terminal prices' },
    ];

    const beerChartItems = [
      { name: 'Wizz Air UK', price: 6.0, brand: 'Birra Moretti / Bavaria 330ml', slug: 'wizz-air' },
      { name: 'easyJet', price: 5.85, brand: 'Heineken / Birra Moretti 330ml', slug: 'easyjet' },
      { name: 'TUI Airways', price: 5.85, brand: 'Budweiser / Cider Can', slug: 'tui' },
      { name: 'Jet2', price: 5.5, brand: '2 for £11.00 deal (£5.50 each)', slug: 'jet2' },
      { name: 'Ryanair', price: 5.46, brand: 'Heineken / Birra Moretti (€6.50)', slug: 'ryanair' },
      { name: 'Aer Lingus', price: 5.46, brand: 'Heineken 330ml (€6.50)', slug: 'aer-lingus' },
      { name: 'Vueling', price: 4.2, brand: 'San Miguel 330ml (€5.00)', slug: 'vueling' },
      { name: 'Lufthansa', price: 3.78, brand: 'Warsteiner / Beer (€4.50)', slug: 'lufthansa' },
    ];

    const prFaqs = [
      {
        q: 'Which UK airline has the most expensive beer in the sky?',
        a: 'Wizz Air UK tops our index at £6.00 for a 330ml beer — nearly 43% more expensive than Vueling (£4.20 for a 330ml San Miguel) and ahead of easyJet and TUI Airways (£5.85).',
      },
      {
        q: 'Which UK budget airline offers the best-value onboard meal deal?',
        a: 'Jet2\'s £11.00 meal deal includes a sandwich/toastie, Pringles, a sweet treat, AND a hot or soft drink — outperforming several rival combos that only include a sandwich, drink, and single snack. TUI and Wizz Air UK offer the lowest headline meal deal price at £9.50, followed by easyJet at £9.75.',
      },
      {
        q: 'How much can a family of 4 save by buying food before flying?',
        a: 'Buying four £3.85 Tesco Clubcard meal deals on the high street costs £15.40 vs ~£44.00 onboard a buy-on-board carrier — saving £28.60 one-way or £57.20 on a return holiday flight.',
      },
      {
        q: 'Can you bring supermarket sandwiches and snacks through UK airport security?',
        a: 'Yes — solid foods such as supermarket sandwiches, wraps, crisps, pastries, and fruit are permitted through UK airport security. Liquids and drinks over 100ml must be purchased after security or filled at free airside water refill fountains.',
      },
      {
        q: 'Can journalists and bloggers republish charts or data from this index?',
        a: 'Yes — our tables, findings, and downloadable CSV dataset are free to cite and republish with attribution and a link to https://menufinder.co.uk/airlines/uk-inflight-food-drink-price-index/. For custom cuts or commentary, email info@menufinder.co.uk.',
      },
    ];

    const prCanonical = '/airlines/uk-inflight-food-drink-price-index/';
    const prBody = `
    <section class="pr-hero">
      <div class="container">
        <nav class="breadcrumb breadcrumb--dark" aria-label="Breadcrumb">
          <a href="/">MenuFinder</a><span>/</span><a href="/airlines/">Airlines</a><span>/</span><span>UK In-Flight Price Index</span>
        </nav>
        <div class="pr-hero__eyebrow">MenuFinder UK Research Study · ${CURRENT_YEAR} Edition</div>
        <h1 class="pr-hero__title">UK Airline Food &amp; Drink Price Index (${CURRENT_YEAR})</h1>
        <p class="pr-hero__lead">We analysed onboard menus across <strong>${airlines.length} airlines</strong> flying from UK airports to find the cheapest—and priciest—cup of tea, beer, Pringles, and family meal deal in the sky.</p>
        <div class="pr-meta-bar">
          <span>Data last verified: <strong>${esc(formatMonthYear(latestVerified))}</strong></span>
          <span class="pr-meta-sep">·</span>
          <span>Currency: <strong>GBP (£)</strong></span>
          <span class="pr-meta-sep">·</span>
          <a href="#methodology">Jump to Methodology</a>
          <span class="pr-meta-sep">·</span>
          <a href="#calculator">Buy Before You Fly Calculator</a>
          <span class="pr-meta-sep">·</span>
          <a class="pr-csv-btn" href="/data/uk-airline-food-drink-price-index.csv" download>↓ Download CSV Dataset (68 Airlines)</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        ${renderAirlineDisclaimer('UK Airlines', true)}

        <!-- KEY FINDINGS AT A GLANCE -->
        <div class="section__head" style="margin-top:28px;margin-bottom:20px">
          <div>
            <span class="eyebrow">Headline Findings</span>
            <h2 class="section__title">Key Findings at a Glance</h2>
          </div>
          <a class="btn btn--outline btn--sm" href="#data">Jump to Full 68-Airline Table ↓</a>
        </div>

        <div class="pr-findings-grid">
          <article class="pr-finding-card">
            <div class="pr-finding-card__kicker">Most Expensive Beer in the Sky</div>
            <div class="pr-finding-card__stat">£6.00 <span class="pr-finding-card__delta">+43% vs Vueling</span></div>
            <p><strong>Wizz Air</strong> charges £6.00 for a 330ml beer—nearly 43% more than <strong>Vueling</strong> (£4.20 for a 330ml San Miguel) and ahead of easyJet &amp; TUI (£5.85).</p>
            <a class="inline-link" href="/airlines/wizz-air/">See Wizz Air full menu →</a>
          </article>

          <article class="pr-finding-card">
            <div class="pr-finding-card__kicker">Priciest Brew at 35,000 ft</div>
            <div class="pr-finding-card__stat">£2.52 – £4.00</div>
            <p>A cup of tea or coffee ranges from <strong>£2.52</strong> on <strong>Vueling</strong> (and £2.52 on Finnair/TAP) up to <strong>£4.00</strong> on <strong>Wizz Air</strong>—a 59% spread across European routes.</p>
            <a class="inline-link" href="/airlines/vueling/">See Vueling full menu →</a>
          </article>

          <article class="pr-finding-card pr-finding-card--accent">
            <div class="pr-finding-card__kicker">The Onboard Markup</div>
            <div class="pr-finding-card__stat">2.5× <span class="pr-finding-card__delta">£27.57 vs £11.05</span></div>
            <p>Buying a standard basket of 7 snacks and drinks onboard averages <strong>£27.57</strong>—almost <strong>2.5×</strong> the <strong>£11.05</strong> Tesco high-street price.</p>
            <a class="inline-link" href="/meal-deals/">Compare UK Supermarket Meal Deals →</a>
          </article>

          <article class="pr-finding-card">
            <div class="pr-finding-card__kicker">Best-Value Onboard Meal Deal</div>
            <div class="pr-finding-card__stat">£11.00 <span class="pr-finding-card__delta">4 items incl.</span></div>
            <p><strong>Jet2's £11.00 meal deal</strong> (sandwich/toastie, Pringles, sweet treat, and hot/soft drink) delivers 4 items and undercuts several rival sandwich-and-drink combos.</p>
            <a class="inline-link" href="/airlines/jet2/">See Jet2café full menu →</a>
          </article>
        </div>

        <!-- VISUAL DATA CHARTS -->
        <div class="pr-charts-grid">
          <div class="pr-chart-card">
            <div class="pr-chart-card__eyebrow">Visual Comparison · Family of 4</div>
            <h2 class="pr-chart-card__title">Lunch for a Family of 4: High Street vs Terminal vs Sky</h2>
            <p class="pr-chart-card__sub">Standard meal deal (main, snack &amp; drink) × 4 passengers, one-way flight.</p>
            <div class="pr-bars">
              <div class="pr-bar-row">
                <div class="pr-bar-row__meta"><span><strong>High Street (Tesco Clubcard)</strong> · £3.85 pp</span><strong class="mono">£15.40</strong></div>
                <div class="pr-bar-track"><div class="pr-bar-fill pr-bar-fill--best" style="width:35%"></div></div>
              </div>
              <div class="pr-bar-row">
                <div class="pr-bar-row__meta"><span><strong>UK Airport Airside (Boots)</strong> · ~£5.49 pp</span><strong class="mono">£21.96</strong></div>
                <div class="pr-bar-track"><div class="pr-bar-fill pr-bar-fill--mid" style="width:50%"></div></div>
              </div>
              <div class="pr-bar-row">
                <div class="pr-bar-row__meta"><span><strong>UK Airport Airside (WHSmith)</strong> · ~£7.99 pp</span><strong class="mono">£31.96</strong></div>
                <div class="pr-bar-track"><div class="pr-bar-fill pr-bar-fill--warn" style="width:73%"></div></div>
              </div>
              <div class="pr-bar-row">
                <div class="pr-bar-row__meta"><span><strong>In-Flight Buy-on-Board</strong> · ~£11.00 pp</span><strong class="mono">£44.00</strong></div>
                <div class="pr-bar-track"><div class="pr-bar-fill pr-bar-fill--high" style="width:100%"></div></div>
              </div>
            </div>
            <p class="pr-chart-card__foot">Source: MenuFinder UK (${CURRENT_YEAR}) · <a class="inline-link" href="/meal-deals/">Live Meal Deal Tracker</a> &amp; <a class="inline-link" href="/airports/">UK Airport Price Index</a>.</p>
          </div>

          <div class="pr-chart-card">
            <div class="pr-chart-card__eyebrow">Visual Comparison · 330ml Beer / Lager</div>
            <h2 class="pr-chart-card__title">Most &amp; Least Expensive 330ml Beer in the Sky (GBP)</h2>
            <p class="pr-chart-card__sub">EUR menu prices converted at prevailing GBP rate (€1 = £0.84).</p>
            <div class="pr-bars">
              ${beerChartItems
                .map((b, i) => {
                  const pct = Math.round((b.price / 6.0) * 100);
                  const cls = i === 0 ? 'pr-bar-fill--high' : i < 3 ? 'pr-bar-fill--warn' : i < 6 ? 'pr-bar-fill--mid' : 'pr-bar-fill--best';
                  return `<div class="pr-bar-row">
                    <div class="pr-bar-row__meta"><span><a href="/airlines/${b.slug}/" style="font-weight:700;color:var(--ink-primary)">${esc(b.name)}</a> <span style="color:var(--ink-muted);font-size:12px">(${esc(b.brand)})</span></span><strong class="mono">£${b.price.toFixed(2)}</strong></div>
                    <div class="pr-bar-track"><div class="pr-bar-fill ${cls}" style="width:${pct}%"></div></div>
                  </div>`;
                })
                .join('')}
            </div>
            <p class="pr-chart-card__foot">41 full-service long-haul carriers include complimentary beer &amp; wine in Economy (excluding dry airlines such as Saudia &amp; EgyptAir).</p>
          </div>
        </div>

        <!-- INTERACTIVE 68-AIRLINE COMPARISON TABLE -->
        <section id="data" data-pr-airline-table style="margin-top:44px">
          <div class="section__head" style="margin-bottom:14px">
            <div>
              <span class="eyebrow">Full 68-Airline Dataset</span>
              <h2 class="section__title">Interactive UK Airline Food &amp; Drink Price Table</h2>
            </div>
            <a class="btn btn--dark btn--sm" href="/data/uk-airline-food-drink-price-index.csv" download>↓ Download CSV</a>
          </div>

          <!-- Zero-radius filter tabs -->
          <div class="pr-tabs" role="tablist" aria-label="Filter price columns">
            <button type="button" class="pr-tab is-active" role="tab" aria-selected="true" data-pr-tab="all">All</button>
            <button type="button" class="pr-tab" role="tab" aria-selected="false" data-pr-tab="tea">Tea &amp; Coffee</button>
            <button type="button" class="pr-tab" role="tab" aria-selected="false" data-pr-tab="beer">Beer &amp; Wine</button>
            <button type="button" class="pr-tab" role="tab" aria-selected="false" data-pr-tab="snacks">Snacks</button>
            <button type="button" class="pr-tab" role="tab" aria-selected="false" data-pr-tab="mealdeal">Meal Deals</button>
          </div>

          <div class="pr-table-controls">
            <div class="filter-pills">
              <button type="button" class="filter-pill is-active" data-pr-catering="all">All (${prRowsSorted.length})</button>
              <button type="button" class="filter-pill" data-pr-catering="Buy-on-Board">Buy-on-Board (${bobCount})</button>
              <button type="button" class="filter-pill" data-pr-catering="Hybrid">Hybrid (${hybridCount})</button>
              <button type="button" class="filter-pill" data-pr-catering="Complimentary">Complimentary (${compCount})</button>
            </div>
            <input type="search" data-pr-search placeholder="Search any of the 68 airlines…" aria-label="Search airlines" style="padding:8px 12px;border:1px solid var(--border-strong);border-radius:0;font-size:14px;min-width:220px;background:#fff">
          </div>

          <div class="data-table-wrap" style="border-radius:0">
            <table class="data-table pr-data-table">
              <thead>
                <tr>
                  <th>Airline</th>
                  <th>Catering Type</th>
                  <th data-col="tea">Tea (£)</th>
                  <th data-col="beer">Beer 330ml (£)</th>
                  <th data-col="snacks">Pringles 40g (£)</th>
                  <th data-col="mealdeal">Sandwich (£)</th>
                  <th data-col="mealdeal">Meal Deal (£)</th>
                  <th>Full Menu</th>
                </tr>
              </thead>
              <tbody data-pr-tbody>
                ${prRowsSorted
                  .map(
                    (r, idx) => `<tr
                      data-pr-row
                      data-order="${idx}"
                      data-catering="${esc(r.cateringType)}"
                      data-name="${esc(r.name.toLowerCase())}"
                      data-tea="${r.isComplimentary ? 0 : typeof r.tea === 'number' ? r.tea : 99}"
                      data-beer="${r.isComplimentary ? 0 : typeof r.beer === 'number' ? r.beer : 99}"
                      data-snacks="${r.isComplimentary ? 0 : typeof r.pringles === 'number' ? r.pringles : 99}"
                      data-mealdeal="${r.isComplimentary ? 0 : typeof r.mealDeal === 'number' ? r.mealDeal : 99}">
                      <td><a href="/airlines/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                      <td><span class="tag-pill" style="${cateringBadgeStyle(r.cateringType)};font-size:12px">${esc(r.cateringType)}</span></td>
                      <td class="mono" data-col="tea">${fmtCell(r, r.tea)}</td>
                      <td class="mono" data-col="beer">${fmtCell(r, r.beer)}</td>
                      <td class="mono" data-col="snacks">${fmtCell(r, r.pringles)}</td>
                      <td class="mono" data-col="mealdeal">${fmtCell(r, r.sandwich)}</td>
                      <td class="mono" data-col="mealdeal">${fmtCell(r, r.mealDeal)}</td>
                      <td><a class="inline-link" href="/airlines/${r.slug}/" style="white-space:nowrap;font-size:13px">View Full Menu →</a></td>
                    </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>

        <!-- INTERACTIVE "BUY BEFORE YOU FLY" CALCULATOR -->
        <section id="calculator" class="pr-calc" data-pr-calc>
          <div class="pr-calc__head">
            <div>
              <span class="eyebrow" style="color:var(--brand-sage)">Interactive Family Savings Tool</span>
              <h2 class="pr-calc__title">The "Buy Before You Fly" Calculator: Supermarket vs. Terminal vs. Onboard</h2>
              <p class="pr-calc__lead">Compare buying a standard meal deal &amp; drink on the high street, airside at a UK airport terminal (such as <a href="/airports/liverpool/" style="color:var(--brand-sage);text-decoration:underline">Liverpool Airport</a>), or onboard a buy-on-board flight.</p>
            </div>
            <div class="pr-calc__controls">
              <div>
                <div class="pr-calc__label">Travellers</div>
                <div class="pr-calc__btn-group">
                  ${[1, 2, 3, 4, 5, 6]
                    .map((n) => `<button type="button" class="pr-calc__btn${n === 4 ? ' is-active' : ''}" data-calc-pax="${n}">${n}</button>`)
                    .join('')}
                </div>
              </div>
              <div>
                <div class="pr-calc__label">Journey</div>
                <div class="pr-calc__btn-group">
                  <button type="button" class="pr-calc__btn is-active" data-calc-legs="1">One-Way</button>
                  <button type="button" class="pr-calc__btn" data-calc-legs="2">Return (×2)</button>
                </div>
              </div>
            </div>
          </div>

          <div class="pr-calc__grid">
            <div class="pr-calc__card pr-calc__card--best">
              <div class="pr-calc__tier">1. High Street / Supermarket</div>
              <div class="pr-calc__price mono" data-calc-out="supermarket">£15.40</div>
              <div class="pr-calc__unit">~£3.85 per person (Tesco Clubcard meal deal)</div>
              <p class="pr-calc__note">Pack solid sandwiches, wraps &amp; crisps in hand luggage before security + fill empty bottles at free airside water fountains.</p>
              <a class="pr-calc__link" href="/meal-deals/">Compare all 8 UK Supermarket Meal Deals →</a>
            </div>

            <div class="pr-calc__card">
              <div class="pr-calc__tier">2. UK Airport Airside (Boots vs WHSmith)</div>
              <div class="pr-calc__price mono" data-calc-out="airport">£21.96 – £31.96</div>
              <div class="pr-calc__unit">Boots £4.99–£5.99 vs WHSmith £6.49–£8.99 pp</div>
              <p class="pr-calc__note">Regional hubs like <a href="/airports/liverpool/" style="color:var(--brand-sage);text-decoration:underline">Liverpool</a> &amp; <a href="/airports/manchester/" style="color:var(--brand-sage);text-decoration:underline">Manchester</a> show a £2–£3/person gap between airside Boots and WHSmith.</p>
              <a class="pr-calc__link" href="/airports/">Check all 18 UK Airport Dining Guides →</a>
            </div>

            <div class="pr-calc__card pr-calc__card--high">
              <div class="pr-calc__tier">3. In-Flight Buy-on-Board</div>
              <div class="pr-calc__price mono" data-calc-out="inflight">£44.00</div>
              <div class="pr-calc__unit">~£11.00+ per person (sandwich, snack &amp; drink)</div>
              <p class="pr-calc__note">Convenience at 35,000 ft carries the highest markup—and hot items frequently sell out before the rear cabin.</p>
              <a class="pr-calc__link" href="/airlines/">Browse all 68 UK Airline Menus →</a>
            </div>
          </div>

          <div class="pr-calc__savings" data-calc-savings>
            Packing a supermarket meal deal saves a <strong>family of 4</strong> roughly <strong>£28.60</strong> on a one-way flight (or <strong>£57.20</strong> return) compared with buying onboard.
          </div>
        </section>

        <!-- DEPARTING FROM A UK HUB? (TOP 6 AIRPORTS) -->
        <section style="margin-top:44px">
          <div class="section__head" style="margin-bottom:18px">
            <div>
              <span class="eyebrow">Airport Terminal Guides</span>
              <h2 class="section__title">Departing from a UK Hub?</h2>
            </div>
            <a class="btn btn--outline btn--sm" href="/airports/">All 18 UK Airports →</a>
          </div>
          <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">
            ${top6Hubs
              .map(
                (h) => `<a class="cuisine-card" href="/airports/${h.slug}/">
                <div>
                  <h3 class="cuisine-card__title">${esc(h.label)}</h3>
                  <div class="cuisine-card__meta">${esc(h.sub)}</div>
                </div>
                <span class="cuisine-card__arrow">View Terminal Prices →</span>
              </a>`
              )
              .join('')}
          </div>
        </section>

        <!-- METHODOLOGY & MEDIA KIT -->
        <section id="methodology" class="pr-methodology">
          <div class="pr-methodology__grid">
            <div>
              <span class="eyebrow">Transparency &amp; Sources</span>
              <h2 style="font-size:24px;margin:0 0 14px">Methodology &amp; Media Kit</h2>
              <ul class="pr-meth-list">
                <li><strong>Sample:</strong> ${airlines.length} airlines operating from UK airports (${bobCount} Buy-on-Board, ${hybridCount} Hybrid, and ${compCount} Complimentary full-service carriers).</li>
                <li><strong>Pricing &amp; Currency Conversion:</strong> Official UK onboard menus priced in GBP (£). Where airlines price strictly in EUR (€), CHF, or USD ($) on board, values are converted to GBP at prevailing exchange rates on the date of verification (€1 = £0.84, CHF 1 = £0.89, $1 = £0.78).</li>
                <li><strong>High-Street &amp; Terminal Baselines:</strong> Supermarket meal deal benchmarks pull directly from our live <a class="inline-link" href="/meal-deals/">UK Supermarket Meal Deal Tracker</a>; airport terminal prices pull from our <a class="inline-link" href="/airports/">18-airport dining dataset</a>.</li>
                <li><strong>Full Directory:</strong> Explore every individual carrier menu, cabin breakdown, and route exception in our <a class="inline-link" href="/airlines/">68-Airline In-Flight Directory</a>.</li>
              </ul>
            </div>
            <div class="pr-press-box">
              <div class="pr-press-box__title">Press, Journalists &amp; Attribution</div>
              <p>Free to cite, quote, and republish tables or charts with attribution and a link to <code>menufinder.co.uk/airlines/uk-inflight-food-drink-price-index/</code>.</p>
              <p><strong>Direct press &amp; custom data requests:</strong><br><a class="inline-link" href="mailto:info@menufinder.co.uk">info@menufinder.co.uk</a></p>
              <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px">
                <a class="btn btn--dark btn--sm" href="/data/uk-airline-food-drink-price-index.csv" download>↓ Download Full CSV Dataset</a>
                <button type="button" class="btn btn--outline btn--sm" data-copy-citation>Copy Citation HTML</button>
              </div>
              <div class="pr-cite-status" data-copy-status aria-live="polite"></div>
            </div>
          </div>
        </section>

        ${renderFaqSection('UK Airline Food & Drink Price Index FAQs', prFaqs)}
      </div>
    </section>`;

    writePage(
      'airlines/uk-inflight-food-drink-price-index/index.html',
      renderLayout({
        title: `UK Airline Food & Drink Price Index (${CURRENT_YEAR}): Cheapest & Most Expensive Onboard Menus`,
        description: `Compare tea, beer, Pringles, meal deals, and family baskets across ${airlines.length} airlines flying from the UK. See who's cheapest in the sky vs. airport terminals and the high street.`,
        canonicalPath: prCanonical,
        activeNav: 'airlines',
        modifiedTime: latestVerified,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: `UK Airline Food & Drink Price Index (${CURRENT_YEAR}): Cheapest & Most Expensive Onboard Menus`,
            description: `Compare tea, beer, Pringles, meal deals, and family baskets across ${airlines.length} airlines flying from the UK.`,
            datePublished: '2026-12-30T00:00:00Z',
            dateModified: `${latestVerified}T00:00:00Z`,
            author: { '@type': 'Organization', name: 'MenuFinder UK', url: SITE_URL },
            publisher: { '@type': 'Organization', name: 'MenuFinder UK', url: SITE_URL },
            mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE_URL}${prCanonical}` },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'Dataset',
            name: `UK Airline Food & Drink Price Index (${CURRENT_YEAR})`,
            description: `Verified onboard tea, 330ml beer, Pringles 40g, sandwich, and meal deal prices in GBP across ${airlines.length} airlines departing UK airports.`,
            url: `${SITE_URL}${prCanonical}`,
            creator: { '@type': 'Organization', name: 'MenuFinder UK', url: SITE_URL },
            license: 'https://creativecommons.org/licenses/by/4.0/',
            distribution: [
              {
                '@type': 'DataDownload',
                encodingFormat: 'text/csv',
                contentUrl: `${SITE_URL}/data/uk-airline-food-drink-price-index.csv`,
              },
            ],
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Airlines', item: `${SITE_URL}/airlines/` },
              { '@type': 'ListItem', position: 3, name: 'UK In-Flight Price Index', item: `${SITE_URL}${prCanonical}` },
            ],
          },
          ...makeFaqSchema(prFaqs),
        ],
        bodyHtml: prBody,
      })
    );
    airlineSitemapEntries.splice(1, 0, { url: prCanonical, lastmod: latestVerified });
  }
}

// =========================================================================
// 7. UK MENU PRICE & CALORIE INDEX (/uk-menu-price-index/)
// =========================================================================
{
  const sortedByPrice = [...restaurants].sort((a, b) => (a.stats?.avgMainPrice || 99) - (b.stats?.avgMainPrice || 99));
  const maxAvg = Math.max(...sortedByPrice.map((r) => r.stats?.avgMainPrice || 15));

  const bodyHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>UK Menu Price Index</span></nav>
      <span class="eyebrow">${CURRENT_YEAR} Live Dataset</span>
      <h1 class="page-band__title">UK Chain Menu Price &amp; Calorie Index</h1>
      <p class="page-band__lead">Every average below is computed directly from ${totalDishes.toLocaleString()} verified dishes across ${restaurants.length} UK restaurant chains.</p>

      <div class="kpi-strip">
        <div class="kpi-card">
          <div class="kpi-card__label">UK Avg Main</div>
          <div class="kpi-card__val">£${ukAvgMain.toFixed(2)}</div>
          <div class="kpi-card__sub">Across ${restaurants.length} chains</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Best Value Chain</div>
          <div class="kpi-card__val">${esc(cheapestChain.name)}</div>
          <div class="kpi-card__sub">£${cheapestChain.stats.avgMainPrice.toFixed(2)} avg main</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Deepest Vegan Menu</div>
          <div class="kpi-card__val">${esc(mostVeganChain.name)}</div>
          <div class="kpi-card__sub">${mostVeganChain.stats.veganCount} vegan-tagged dishes</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-card__label">Total Dishes Tracked</div>
          <div class="kpi-card__val">${totalDishes.toLocaleString()}</div>
          <div class="kpi-card__sub">Updated ${formatShortMonthYear(latestVerified)}</div>
        </div>
      </div>
    </div>
  </section>

  <section class="section" data-price-index>
    <div class="container">
      <div class="spotlight" style="margin-bottom:44px">
        <div>
          <span class="eyebrow eyebrow--light">Interactive Estimator</span>
          <h2 class="spotlight__title">Dining Out Bill &amp; Calorie Estimator</h2>
          <p class="spotlight__lead">Pick a UK chain, party size, and meal style to estimate your spend before heading out.</p>
          <div style="display:grid;gap:12px;max-width:440px">
            <label style="font-size:13px;color:var(--ink-on-dark-muted)">
              Restaurant Chain
              <select data-calc-chain style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
                ${sortedByPrice
                  .map(
                    (r) =>
                      `<option value="${r.stats?.avgMainPrice ?? 12}" data-kcal="${r.stats?.avgCalories ?? 600}">${esc(r.name)} (avg £${(r.stats?.avgMainPrice ?? 12).toFixed(2)})</option>`
                  )
                  .join('')}
              </select>
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <label style="font-size:13px;color:var(--ink-on-dark-muted)">
                Diners
                <input type="number" min="1" max="20" value="2" data-calc-diners style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
              </label>
              <label style="font-size:13px;color:var(--ink-on-dark-muted)">
                Meal Style
                <select data-calc-courses style="width:100%;margin-top:6px;padding:10px 14px;border-radius:10px;border:0;font-weight:600">
                  <option value="1">Main only</option>
                  <option value="1.35" selected>Main + Drink / Side</option>
                  <option value="1.85">2 Courses + Drink</option>
                </select>
              </label>
            </div>
          </div>
        </div>
        <div class="spotlight__stats">
          <div class="spotlight__stat">
            <div class="spotlight__stat-val" data-calc-total>£21.63</div>
            <div class="spotlight__stat-label">Estimated Group Bill</div>
          </div>
          <div class="spotlight__stat">
            <div class="spotlight__stat-val" data-calc-per>£10.81</div>
            <div class="spotlight__stat-label">Estimated Spend / Person</div>
          </div>
          <div class="spotlight__stat" style="grid-column:span 2">
            <div class="spotlight__stat-val" data-calc-kcal>~650 kcal</div>
            <div class="spotlight__stat-label">Typical Calorie Estimate / Person (varies by dish)</div>
          </div>
        </div>
      </div>

      <div class="editorial-box" id="low-cost-benchmarks" style="margin-bottom:28px">
        <h2>UK Low-Cost Meal Benchmarks (Under £6)</h2>
        <p>Before comparing full high-street restaurant chains below, benchmark them against the UK's lowest-cost everyday meal anchors — from £1.50 warehouse hot dogs to £3.60–£5.50 supermarket meal deals:</p>
        <div class="deal-grid" style="margin-top:16px;margin-bottom:0;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
          <a class="deal-card" href="/restaurants/costco-uk-food-court/">
            <div class="deal-card__head">
              <h3 class="deal-card__title">Costco UK Food Court</h3>
              <span class="deal-card__price">£1.50 combo</span>
            </div>
            <p class="deal-card__desc">Iconic all-beef hot dog &amp; refillable soft drink (£1.50), giant pizza slices, chicken bakes, and Deli party platters.</p>
          </a>
          <a class="deal-card" href="/restaurants/ikea-uk-restaurant/">
            <div class="deal-card__head">
              <h3 class="deal-card__title">IKEA UK Restaurant &amp; Bistro</h3>
              <span class="deal-card__price">From £0.85</span>
            </div>
            <p class="deal-card__desc">Bistro hot dogs, £1.50 kids' pasta &amp; soft drink meals, and Swedish meatballs or plant balls in-store.</p>
          </a>
          <a class="deal-card" href="/meal-deals/">
            <div class="deal-card__head">
              <h3 class="deal-card__title">UK Supermarket Meal Deals</h3>
              <span class="deal-card__price">£3.50 – £5.50</span>
            </div>
            <p class="deal-card__desc">Compare Standard vs. Premium tiers, Clubcard/Nectar member discounts, and max savings at Tesco, Sainsbury's, Morrisons, Asda, Co-op, Boots, Waitrose &amp; WHSmith.</p>
          </a>
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-pills">
          <button class="filter-pill is-active" type="button" data-idx-cuisine="all">All (${restaurants.length})</button>
          ${cuisines
            .map((c) => `<button class="filter-pill" type="button" data-idx-cuisine="${c.slug}">${esc(c.name)}</button>`)
            .join('')}
        </div>
      </div>

      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Chain</th>
              <th>Cuisine</th>
              <th>Avg Main Price</th>
              <th>Dishes</th>
              <th>Avg kcal</th>
              <th>Vegan</th>
              <th>Gluten-Free</th>
            </tr>
          </thead>
          <tbody>
            ${sortedByPrice
              .map((r) => {
                const avg = r.stats?.avgMainPrice || 0;
                const pct = Math.round((avg / maxAvg) * 100);
                return `<tr data-idx-row data-cuisine="${r.cuisineSlug}">
                  <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                  <td><a class="badge badge--cuisine" href="${categoryUrl(r.cuisineSlug)}">${esc(r.cuisine)}</a></td>
                  <td class="mono"><span class="bar-track"><span class="bar-fill" style="width:${pct}%"></span></span>£${avg.toFixed(2)}</td>
                  <td class="mono">${r.stats?.totalItems || 0}</td>
                  <td class="mono">${r.stats?.avgCalories ? `${r.stats.avgCalories} kcal` : '—'}</td>
                  <td class="mono">${r.stats?.veganCount || 0}</td>
                  <td class="mono">${r.stats?.gfCount || 0}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
      ${renderFaqSection('UK Chain Menu Price & Calorie Index FAQs', [
        {
          q: 'How is the average main price calculated in the UK Menu Price Index?',
          a: `Each chain's average main price is computed directly from its core main-course dishes across our live dataset of ${totalDishes.toLocaleString()} verified items (${restaurants.length} UK chains), excluding sharing platters, multi-box packs, and standalone drinks to prevent skewed averages.`,
        },
        {
          q: `What is the average main course price at a UK restaurant chain in ${CURRENT_YEAR}?`,
          a: `Across all ${restaurants.length} UK chains tracked on MenuFinder, the overall average main price is £${ukAvgMain.toFixed(2)}, ranging from budget grab-and-go and supermarket cafés under £5 up to premium steakhouses above £25.`,
        },
        {
          q: 'How are average calories calculated per chain?',
          a: 'Average calories are calculated strictly from dishes with published kcal values (excluding zero-calorie drinks and missing placeholders), based on mandatory UK calorie labelling for chains with 250+ employees.',
        },
      ])}
    </div>
  </section>`;

  const idxFaqs = [
    {
      q: 'How is the average main price calculated in the UK Menu Price Index?',
      a: `Each chain's average main price is computed directly from its core main-course dishes across our live dataset of ${totalDishes.toLocaleString()} verified items (${restaurants.length} UK chains), excluding sharing platters, multi-box packs, and standalone drinks to prevent skewed averages.`,
    },
    {
      q: `What is the average main course price at a UK restaurant chain in ${CURRENT_YEAR}?`,
      a: `Across all ${restaurants.length} UK chains tracked on MenuFinder, the overall average main price is £${ukAvgMain.toFixed(2)}, ranging from budget grab-and-go and supermarket cafés under £5 up to premium steakhouses above £25.`,
    },
    {
      q: 'How are average calories calculated per chain?',
      a: 'Average calories are calculated strictly from dishes with published kcal values (excluding zero-calorie drinks and missing placeholders), based on mandatory UK calorie labelling for chains with 250+ employees.',
    },
  ];

  writePage(
    'uk-menu-price-index/index.html',
    renderLayout({
      title: `UK Chain Menu Price & Calorie Index (${CURRENT_YEAR}) | MenuFinder`,
      description: `Compare average main prices, calorie counts, and vegan/gluten-free menu depth across ${restaurants.length} UK restaurant chains.`,
      canonicalPath: '/uk-menu-price-index/',
      activeNav: 'index',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'UK Menu Price Index', item: `${SITE_URL}/uk-menu-price-index/` },
          ],
        },
        ...makeFaqSchema(idxFaqs),
      ],
      bodyHtml,
    })
  );
}

// =========================================================================
// 8. EDITORIAL GUIDES (/guides/ and /guides/<slug>/)
// =========================================================================
{
  const guidesHubFaqs = [
    {
      q: 'Are MenuFinder dining guides updated automatically when new chains are added?',
      a: `Yes — our cornerstone value and dietary guides pull live counts and rankings directly from our ${restaurants.length}-chain, ${totalDishes.toLocaleString()}-dish dataset on every build.`,
    },
    {
      q: 'Which UK restaurant chains are best for vegan and gluten-free diners?',
      a: 'Read our Best UK Chain Menus for Vegan & Gluten-Free Diners guide above for live rankings of the chains with the highest verified VG and GF dish counts.',
    },
    {
      q: 'How do UK calorie-labelling rules work in restaurants?',
      a: 'In England, large out-of-home food businesses with 250 or more employees must display calorie information (kcal) on menus, online ordering apps, and delivery platforms alongside the adult daily reference intake of 2,000 kcal.',
    },
  ];

  const guidesIndexHtml = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Guides</span></nav>
      <h1 class="page-band__title">UK Dining &amp; Menu Guides</h1>
      <p class="page-band__lead">Data-backed guides to UK restaurant pricing, calorie labelling, and dietary-friendly high-street chains.</p>
    </div>
  </section>
  <section class="section">
    <div class="container">
      <div class="cards-grid">
        ${guides
          .map(
            (g) => `<a class="guide-card" href="/guides/${g.slug}/">
            <div>
              <div class="guide-card__meta">${esc(g.category)} · ${formatDate(g.published)} · ${esc(g.readTime)}</div>
              <h2 class="guide-card__title" style="margin-top:10px">${esc(g.title)}</h2>
              <p class="guide-card__excerpt" style="margin-top:8px">${esc(g.excerpt)}</p>
            </div>
            <span class="restaurant-card__cta">Read Guide →</span>
          </a>`
          )
          .join('')}
      </div>
      ${renderFaqSection('UK Dining & Menu Guides FAQs', guidesHubFaqs)}
    </div>
  </section>`;

  writePage(
    'guides/index.html',
    renderLayout({
      title: 'UK Restaurant & Menu Guides | MenuFinder',
      description: 'Independent guides on UK chain menu prices, calorie labelling rules, and vegan & gluten-free dining.',
      canonicalPath: '/guides/',
      activeNav: 'guides',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Guides', item: `${SITE_URL}/guides/` },
          ],
        },
        ...makeFaqSchema(guidesHubFaqs),
      ],
      bodyHtml: guidesIndexHtml,
    })
  );

  function renderGuideLeaderboard(kind) {
    if (kind === 'value') {
      const top15 = topValueDiningChains.slice(0, 15);
      const bestByCuisine = cuisines
        .map((c) => {
          const best = [...c.restaurants]
            .filter((r) => typeof r.stats?.avgMainPrice === 'number' && r.stats.avgMainPrice > 0)
            .sort((a, b) => a.stats.avgMainPrice - b.stats.avgMainPrice)[0];
          return best ? { c, best } : null;
        })
        .filter(Boolean);
      return `<h2 id="live-rankings">Top 15 Best-Value UK Dining Chains (Live Data)</h2>
        <p>Ranked automatically by lowest average main price across our ${restaurants.length} tracked UK chains (excluding coffee-only, bakery, bubble tea, and dessert chains).</p>
        <div class="data-table-wrap" style="margin:18px 0 28px">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Chain</th><th>Category</th><th>Avg Main</th><th>Typical Spend</th><th>Dishes</th></tr>
            </thead>
            <tbody>
              ${top15
                .map(
                  (r, i) => `<tr>
                    <td class="mono">${i + 1}</td>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td><a class="badge badge--cuisine" href="${categoryUrl(r.cuisineSlug)}">${esc(r.cuisine)}</a></td>
                    <td class="mono">£${r.stats.avgMainPrice.toFixed(2)}</td>
                    <td class="mono">${esc(r.typicalSpend)}</td>
                    <td class="mono">${r.stats.totalItems}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <h3>Best-Value Chain in Every UK Category</h3>
        <div class="data-table-wrap" style="margin:14px 0 28px">
          <table class="data-table">
            <thead>
              <tr><th>Category</th><th>Best-Value Chain</th><th>Avg Price</th><th>Typical Spend</th></tr>
            </thead>
            <tbody>
              ${bestByCuisine
                .map(
                  ({ c, best }) => `<tr>
                    <td><a class="badge badge--cuisine" href="${categoryUrl(c.slug)}">${esc(c.name)}</a></td>
                    <td><a href="/restaurants/${best.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(best.name)}</a></td>
                    <td class="mono">£${best.stats.avgMainPrice.toFixed(2)}</td>
                    <td class="mono">${esc(best.typicalSpend)}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
    if (kind === 'calories') {
      const top15 = chainLightStats.slice(0, 15);
      return `<h2 id="live-rankings">Top 15 UK Chains for Lighter Options (≤ 600 kcal)</h2>
        <p>Automatically ranked from ${kcalDishCount.toLocaleString('en-GB')} calorie-labelled dishes across ${restaurants.length} chains.</p>
        <div class="data-table-wrap" style="margin:18px 0 28px">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Chain</th><th>Category</th><th>≤ 600 kcal</th><th>Labelled Items</th><th>Avg kcal</th></tr>
            </thead>
            <tbody>
              ${top15
                .map(
                  ({ r, rKcal, rUnder600 }, i) => `<tr>
                    <td class="mono">${i + 1}</td>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td><a class="badge badge--cuisine" href="${categoryUrl(r.cuisineSlug)}">${esc(r.cuisine)}</a></td>
                    <td class="mono"><strong>${rUnder600}</strong></td>
                    <td class="mono">${rKcal}</td>
                    <td class="mono">${r.stats.avgCalories ? `${r.stats.avgCalories} kcal` : '—'}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
    if (kind === 'dietary') {
      const topVegan = topVeganChains.slice(0, 15);
      const topGf = topGfChains.slice(0, 15);
      return `<h2 id="live-rankings">Live Top 15 Vegan &amp; Gluten-Free UK Chains</h2>
        <p>Automatically ranked from ${totalVeganDishes.toLocaleString('en-GB')} vegan-tagged dishes and ${totalGfDishes.toLocaleString('en-GB')} gluten-free-tagged dishes across ${restaurants.length} UK chains.</p>
        <h3>Top 15 Chains for Vegan Dishes</h3>
        <div class="data-table-wrap" style="margin:14px 0 28px">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Chain</th><th>Category</th><th>Vegan Dishes</th><th>Total Dishes</th><th>Avg Main</th></tr>
            </thead>
            <tbody>
              ${topVegan
                .map(
                  (r, i) => `<tr>
                    <td class="mono">${i + 1}</td>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td><a class="badge badge--cuisine" href="${categoryUrl(r.cuisineSlug)}">${esc(r.cuisine)}</a></td>
                    <td class="mono"><strong>${r.stats.veganCount}</strong></td>
                    <td class="mono">${r.stats.totalItems}</td>
                    <td class="mono">${r.stats.avgMainPrice ? `£${r.stats.avgMainPrice.toFixed(2)}` : '—'}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
        <h3>Top 15 Chains for Gluten-Free Dishes</h3>
        <div class="data-table-wrap" style="margin:14px 0 28px">
          <table class="data-table">
            <thead>
              <tr><th>#</th><th>Chain</th><th>Category</th><th>GF Dishes</th><th>Total Dishes</th><th>Avg Main</th></tr>
            </thead>
            <tbody>
              ${topGf
                .map(
                  (r, i) => `<tr>
                    <td class="mono">${i + 1}</td>
                    <td><a href="/restaurants/${r.slug}/" style="font-weight:700;color:var(--brand-emerald)">${esc(r.name)}</a></td>
                    <td><a class="badge badge--cuisine" href="${categoryUrl(r.cuisineSlug)}">${esc(r.cuisine)}</a></td>
                    <td class="mono"><strong>${r.stats.gfCount}</strong></td>
                    <td class="mono">${r.stats.totalItems}</td>
                    <td class="mono">${r.stats.avgMainPrice ? `£${r.stats.avgMainPrice.toFixed(2)}` : '—'}</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    }
    return '';
  }

  for (const g of guides) {
    const guideUsedUrls = new Set([`/guides/${g.slug}/`]);
    const leaderboardHtml = renderGuideLeaderboard(g.leaderboard);
    const guideFaqs = g.faqs?.length
      ? g.faqs
      : g.slug === 'best-value-uk-restaurant-chains'
        ? [
            {
              q: `Which UK restaurant chain offers the cheapest main meals in ${CURRENT_YEAR}?`,
              a: `Based on our live ${restaurants.length}-chain dataset, budget cafés, bakery chains, supermarket cafés, and pubs like JD Wetherspoon consistently sit at the bottom of the price index, with core mains well below the £${ukAvgMain.toFixed(2)} UK average.`,
            },
            {
              q: 'Are kids eat free and weekday meal deals included in this value guide?',
              a: 'Our core rankings compare standard menu prices for a fair apples-to-apples benchmark, while individual chain /deals/ pages (such as Wetherspoon, Harvester, Toby Carvery, Greggs, and McDonald\'s) highlight weekday clubs, saver menus, and app offers.',
            },
            {
              q: 'How often are the Best-Value UK chain rankings refreshed?',
              a: `Rankings recompute automatically from MenuFinder's live ${totalDishes.toLocaleString()}-dish dataset whenever chains are added or prices are verified (latest update ${formatMonthYear(latestVerified)}).`,
            },
          ]
        : g.slug === 'vegan-gluten-free-uk-chain-menus'
          ? [
              {
                q: 'Which UK restaurant chains have the most vegan menu options?',
                a: 'Chains such as Wagamama, PizzaExpress, Zizzi, Las Iguanas, Loungers, and Pret A Manger consistently rank among the UK leaders for dedicated plant-based mains and sides. See the live leaderboard above for current dish counts.',
              },
              {
                q: 'Which UK chains are best for gluten-free dining?',
                a: 'Several major UK chains hold Coeliac UK accreditation or maintain dedicated gluten-free menus (including Pho, PizzaExpress, Honest Burgers, Loungers, and Côte). Always inform your server about coeliac disease or severe allergies before ordering.',
              },
              {
                q: 'Are vegan and gluten-free tags on MenuFinder guaranteed allergen-free?',
                a: 'No — dietary tags reflect published brand menus for planning purposes only. Shared fryers, grills, and kitchen prep areas vary by branch, so always verify the restaurant\'s live allergen matrix before eating.',
              },
            ]
          : [
              {
                q: 'Which UK restaurants are legally required to show calories on menus?',
                a: 'In England, out-of-home food businesses with 250 or more employees (including restaurant chains, cafés, pubs, cinemas, and delivery platforms) must display kcal figures alongside the statement that adults need around 2,000 kcal a day.',
              },
              {
                q: 'Can you ask for a calorie-free menu at UK chain restaurants?',
                a: 'Yes — under the regulations, businesses may provide menus without calorie information on request for diners who prefer not to see kcal counts.',
              },
              {
                q: 'Why do some menu items not show calories?',
                a: 'Temporary specials on the menu for under 30 days, alcoholic drinks over 1.2% ABV, condiments, and items from smaller independent businesses with fewer than 250 staff are exempt from mandatory calorie labelling.',
              },
            ];

    const gBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><a href="/guides/">Guides</a><span>/</span><span>${esc(g.category)}</span></nav>
        <div class="guide-card__meta" style="margin-bottom:10px">${esc(g.category)} · Updated ${formatDate(g.published)} · ${esc(g.readTime)}</div>
        <h1 class="page-band__title">${esc(g.title)}</h1>
        <p class="page-band__lead">${linkText(g.excerpt, guideUsedUrls)}</p>
      </div>
    </section>
    <div class="container prose-layout">
      <article class="prose">
        <div class="callout">
          <div class="callout__title">Quickfire Summary</div>
          <ul style="margin:0">${g.quickSummary.map((s) => `<li>${linkText(s, guideUsedUrls)}</li>`).join('')}</ul>
        </div>
        ${g.sections
          .map(
            (sec, i) => `<h2 id="sec-${i}">${esc(sec.heading)}</h2>
            ${(sec.paragraphs || []).map((p) => `<p>${linkText(p, guideUsedUrls)}</p>`).join('')}
            ${sec.bullets?.length ? `<ul>${sec.bullets.map((b) => `<li>${linkText(b, guideUsedUrls)}</li>`).join('')}</ul>` : ''}`
          )
          .join('')}
        ${leaderboardHtml}
        ${renderFaqSection(`${g.title} — FAQs`, guideFaqs)}
      </article>
      <aside class="sidebar">
        <div class="sidebar-card">
          <div class="sidebar-card__title">In This Guide</div>
          <ul class="toc-list">
            ${g.sections.map((sec, i) => `<li><a href="#sec-${i}">${esc(sec.heading)}</a></li>`).join('')}
            ${leaderboardHtml ? `<li><a href="#live-rankings">Live Top 10 Rankings</a></li>` : ''}
            <li><a href="#faqs">Frequently Asked Questions</a></li>
          </ul>
        </div>
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Compare Live Prices</div>
          <p style="font-size:14px;color:var(--ink-on-dark-muted);margin:0 0 14px">Explore all ${restaurants.length} UK chains side by side in our Price Index.</p>
          <a class="btn btn--sage btn--sm" href="/uk-menu-price-index/" style="width:100%">Open Price Index →</a>
        </div>
      </aside>
    </div>`;

    writePage(
      `guides/${g.slug}/index.html`,
      renderLayout({
        title: `${g.title} | MenuFinder UK`,
        description: g.excerpt,
        canonicalPath: `/guides/${g.slug}/`,
        activeNav: 'guides',
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'Guides', item: `${SITE_URL}/guides/` },
              { '@type': 'ListItem', position: 3, name: g.title, item: `${SITE_URL}/guides/${g.slug}/` },
            ],
          },
          ...makeFaqSchema(guideFaqs),
        ],
        bodyHtml: gBody,
      })
    );
  }
}

// =========================================================================
// 8B. UK MENU NEWS & LAUNCHES (/news/ and /news/<slug>/)
// =========================================================================
if (newsArticles.length > 0) {
  const newsCategories = [...new Map(newsArticles.map((n) => [n.categorySlug, n.category])).entries()];

  const newsHubFaqs = [
    {
      q: 'What does MenuFinder News cover?',
      a: 'MenuFinder News tracks upcoming UK restaurant menu launches, seasonal drops (like Veganuary, winter coffee ranges, and limited-time comebacks), January sales, and major price or subscription changes across UK chains.',
    },
    {
      q: 'When are the main MenuFinder restaurant menu pages updated after a news announcement?',
      a: 'We publish upcoming menu announcements and confirmed launch dates here in MenuFinder News first, then update each chain\'s evergreen menu, breakfast, vegan, and deals pages as soon as the new items and GBP prices go live in UK branches.',
    },
    {
      q: 'How can I tip off MenuFinder about a new UK menu launch or price change?',
      a: 'Spotted a new menu board, seasonal launch, or price change? Use our Request / Update a Menu page to flag it in 5 seconds.',
    },
  ];

  const newsHubBody = `
  <section class="page-band">
    <div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>News</span></nav>
      <span class="eyebrow">UK Food &amp; Drink Newsroom</span>
      <h1 class="page-band__title">UK Restaurant Menu News, Launches &amp; Deals</h1>
      <p class="page-band__lead">Upcoming UK chain menu drops, seasonal launches, January sales, and subscription price changes — linked straight to our verified evergreen menu pages.</p>
    </div>
  </section>

  <section class="section" data-news-index>
    <div class="container">
      <div class="filter-bar" style="margin-bottom:24px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
        <div class="filter-pills">
          <button type="button" class="filter-pill is-active" data-news-cat="all">All Stories (${newsArticles.length})</button>
          ${newsCategories
            .map(([slug, label]) => {
              const cnt = newsArticles.filter((n) => n.categorySlug === slug).length;
              return `<button type="button" class="filter-pill" data-news-cat="${esc(slug)}">${esc(label)} (${cnt})</button>`;
            })
            .join('\n          ')}
        </div>
        <input type="search" data-news-search placeholder="Search news or chain…" aria-label="Search menu news" style="padding:8px 12px;border:1px solid var(--border);border-radius:8px;font-size:14px;min-width:210px">
      </div>

      <div class="cards-grid" data-news-grid>
        ${newsArticles
          .map(
            (n) => `<a class="guide-card" href="/news/${n.slug}/" data-news-card data-cat="${esc(n.categorySlug)}" data-text="${esc(`${n.title} ${n.category} ${n.excerpt}`).toLowerCase()}">
            <div>
              <div class="guide-card__meta">${esc(n.category)} · ${formatDate(n.published)} · ${esc(n.status || n.readTime)}</div>
              <h2 class="guide-card__title" style="margin-top:10px">${esc(n.title)}</h2>
              <p class="guide-card__excerpt" style="margin-top:8px">${esc(n.excerpt)}</p>
            </div>
            <span class="restaurant-card__cta">Read Full Story →</span>
          </a>`
          )
          .join('')}
      </div>

      ${renderFaqSection('UK Restaurant Menu News FAQs', newsHubFaqs)}
    </div>
  </section>`;

  writePage(
    'news/index.html',
    renderLayout({
      title: 'UK Restaurant Menu News, New Launches & Deals (2027) | MenuFinder',
      description: 'Latest UK restaurant chain menu launches, seasonal drops, January 2027 deals, Veganuary menus & price changes on MenuFinder News.',
      canonicalPath: '/news/',
      activeNav: 'news',
      modifiedTime: newsArticles[0]?.updated || latestVerified,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'MenuFinder UK Menu News',
          url: `${SITE_URL}/news/`,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'News', item: `${SITE_URL}/news/` },
          ],
        },
        ...makeFaqSchema(newsHubFaqs),
      ],
      bodyHtml: newsHubBody,
    })
  );
  newsSitemapEntries.push({ url: '/news/', lastmod: newsArticles[0]?.updated || latestVerified });

  for (const n of newsArticles) {
    const nPath = `/news/${n.slug}/`;
    const newsUsedUrls = new Set([nPath]);
    const otherNews = newsArticles.filter((x) => x.slug !== n.slug).slice(0, 3);

    const tableHtml = n.table
      ? `<div style="margin:24px 0 28px">
          <h2 style="font-size:21px;margin-bottom:12px">${esc(n.table.title)}</h2>
          <div class="data-table-wrap">
            <table class="data-table">
              <thead>
                <tr>${(n.table.headers || []).map((h) => `<th>${esc(h)}</th>`).join('')}</tr>
              </thead>
              <tbody>
                ${(n.table.rows || [])
                  .map(
                    (row) => `<tr>${row
                      .map((cell, ci) =>
                        ci === 0
                          ? `<td><strong>${esc(cell)}</strong></td>`
                          : ci === 1
                            ? `<td class="mono"><strong>${esc(cell)}</strong></td>`
                            : `<td style="font-size:13.5px;color:var(--ink-secondary)">${esc(cell)}</td>`
                      )
                      .join('')}</tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>`
      : '';

    const relatedLinksHtml = n.relatedLinks?.length
      ? `<div class="editorial-box" style="margin-top:28px">
          <h2>Compare Current Menus &amp; Prices</h2>
          <p style="margin-bottom:14px">Check the live evergreen menus, calories, and deals referenced in this story (updated as soon as new launches go live in UK branches):</p>
          <div class="cuisine-grid" style="grid-template-columns:repeat(auto-fill,minmax(230px,1fr))">
            ${n.relatedLinks
              .map(
                (rl) => `<a class="cuisine-card" href="${rl.href}">
                <div>
                  <h3 class="cuisine-card__title" style="font-size:16px">${esc(rl.label)}</h3>
                  <div class="cuisine-card__meta">${esc(rl.desc || '')}</div>
                </div>
                <span class="cuisine-card__arrow">View Menu →</span>
              </a>`
              )
              .join('')}
          </div>
        </div>`
      : '';

    const nBody = `
    <section class="page-band">
      <div class="container">
        <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><a href="/news/">News</a><span>/</span><span>${esc(n.category)}</span></nav>
        <div class="badges" style="margin-bottom:12px">
          <span class="badge badge--cuisine">${esc(n.category)}</span>
          ${n.status ? `<span class="badge badge--tier">${esc(n.status)}</span>` : ''}
          <time class="badge badge--verified" datetime="${esc(n.published)}">Published ${formatDate(n.published)}</time>
        </div>
        <h1 class="page-band__title">${esc(n.title)}</h1>
        <p class="page-band__lead">${linkText(n.excerpt, newsUsedUrls)}</p>

        ${
          n.keyFacts?.length
            ? `<div class="kpi-strip" style="margin-top:20px">
                ${n.keyFacts
                  .map(
                    (kf) => `<div class="kpi-card">
                    <div class="kpi-card__label">${esc(kf.label)}</div>
                    <div class="kpi-card__val" style="font-size:18px;line-height:1.3">${esc(kf.value)}</div>
                  </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
    </section>

    <div class="container prose-layout">
      <article class="prose">
        <div class="disclaimer-callout" role="note" aria-label="Menu news, pricing and allergy disclaimer" style="margin-top:0">
          <div class="disclaimer-callout__label">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            Launch Dates, Prices &amp; Allergy Note
          </div>
          <p><strong><em>Launch dates, regional participation, promotional terms, and branch prices can change at short notice. Always confirm final GBP prices, calories, and allergen matrices directly in the chain's app or restaurant before ordering.</em></strong></p>
        </div>

        ${
          n.summaryBullets?.length
            ? `<div class="callout">
                <div class="callout__title">Key Takeaways</div>
                <ul style="margin:0">${n.summaryBullets.map((b) => `<li>${linkText(b, newsUsedUrls)}</li>`).join('')}</ul>
              </div>`
            : ''
        }

        ${tableHtml}

        ${(n.sections || [])
          .map(
            (sec, i) => `<h2 id="sec-${i}">${esc(sec.heading)}</h2>
            ${(sec.paragraphs || []).map((p) => `<p>${linkText(p, newsUsedUrls)}</p>`).join('')}`
          )
          .join('')}

        ${relatedLinksHtml}
        ${renderFaqSection(`${n.shortTitle || n.title} — FAQs`, n.faqs)}
      </article>

      <aside class="sidebar">
        <div class="sidebar-card">
          <div class="sidebar-card__title">More UK Menu News</div>
          <ul class="toc-list">
            ${otherNews.map((o) => `<li><a href="/news/${o.slug}/">${esc(o.shortTitle || o.title)}</a></li>`).join('')}
            <li><a href="/news/" style="font-weight:700">View All Menu News →</a></li>
          </ul>
        </div>
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Spotted a New Menu?</div>
          <p style="font-size:14px;color:var(--ink-on-dark-muted);margin:0 0 14px">Seen a new launch or price change in a UK branch? Flag it in 5 seconds.</p>
          <a class="btn btn--sage btn--sm" href="/submit/" style="width:100%">Submit a Tip →</a>
        </div>
      </aside>
    </div>`;

    writePage(
      `news/${n.slug}/index.html`,
      renderLayout({
        title: `${n.metaTitle || n.title} | MenuFinder UK`,
        description: n.metaDescription || n.excerpt,
        canonicalPath: nPath,
        activeNav: 'news',
        modifiedTime: n.updated || n.published,
        jsonLd: [
          {
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: n.title,
            description: n.metaDescription || n.excerpt,
            datePublished: `${n.published}T09:00:00Z`,
            dateModified: `${n.updated || n.published}T09:00:00Z`,
            image: [`${SITE_URL}/images/hero-table.jpg`],
            author: { '@type': 'Organization', name: 'MenuFinder UK', url: SITE_URL },
            publisher: { '@type': 'Organization', name: 'MenuFinder UK', url: SITE_URL },
            mainEntityOfPage: { '@type': 'WebPage', '@id': `${SITE_URL}${nPath}` },
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'MenuFinder', item: `${SITE_URL}/` },
              { '@type': 'ListItem', position: 2, name: 'News', item: `${SITE_URL}/news/` },
              { '@type': 'ListItem', position: 3, name: n.shortTitle || n.title, item: `${SITE_URL}${nPath}` },
            ],
          },
          ...makeFaqSchema(n.faqs),
        ],
        bodyHtml: nBody,
      })
    );
    newsSitemapEntries.push({ url: nPath, lastmod: n.updated || n.published });
  }
}

// =========================================================================
// 9. UTILITY PAGES (/about/, /submit/, /disclaimer/, /privacy-policy/, 404)
// =========================================================================
writePage(
  'about/index.html',
  renderLayout({
    title: 'About MenuFinder UK',
    description: 'How MenuFinder researches, verifies, and publishes UK restaurant menus, GBP prices, and calorie information.',
    canonicalPath: '/about/',
    activeNav: 'about',
    bodyHtml: `
    <section class="page-band"><div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>About</span></nav>
      <h1 class="page-band__title">About MenuFinder UK</h1>
      <p class="page-band__lead">An independent, fast, clutter-free directory of UK restaurant menus, GBP prices, calorie counts, and dietary options.</p>
    </div></section>
    <div class="container prose-layout">
      <div class="prose">
        <h2>Why we built MenuFinder</h2>
        <p>Checking a restaurant's actual UK prices and calories shouldn't mean downloading a 15MB PDF or starting a fake delivery basket just to see what a burger costs. MenuFinder brings ${restaurants.length} popular UK chains and ${totalDishes.toLocaleString()} dishes into one fast, searchable, consistently formatted directory.</p>
        <h2>How we verify menus</h2>
        <ul>
          <li><strong>Official UK sources first:</strong> We check official UK brand menu pages and published nutritional/allergen PDFs (mandated for UK chains with 250+ employees).</li>
          <li><strong>Transparent pricing notes:</strong> Where chains operate London vs regional pricing or delivery markups, we show price ranges and clearly note dine-in reference pricing.</li>
          <li><strong>Consistent structure:</strong> Every menu is validated against a strict JSON schema so dietary filters (V, VG, GF), calorie filters, and the Meal Builder work identically on every page.</li>
        </ul>
      </div>
      <aside class="sidebar">
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Spot a Price Change?</div>
          <p style="font-size:14px;color:var(--ink-on-dark-muted);margin:0 0 14px">Help keep UK menus accurate by requesting a new chain or menu refresh.</p>
          <a class="btn btn--sage btn--sm" href="/submit/" style="width:100%">Request a Menu →</a>
        </div>
      </aside>
    </div>`,
  })
);

writePage(
  'contact/index.html',
  renderLayout({
    title: 'Contact MenuFinder UK | Email & Menu Enquiries',
    description: 'Contact MenuFinder UK at info@menufinder.co.uk for UK restaurant menu corrections, new chain requests, brand updates, or press enquiries.',
    canonicalPath: '/contact/',
    activeNav: '',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: 'Contact MenuFinder UK',
        url: `${SITE_URL}/contact/`,
        mainEntity: {
          '@type': 'Organization',
          name: 'MenuFinder UK',
          url: SITE_URL,
          email: 'info@menufinder.co.uk',
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: 'info@menufinder.co.uk',
            areaServed: 'GB',
            availableLanguage: 'en-GB',
          },
        },
      },
    ],
    bodyHtml: `
    <section class="page-band"><div class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Contact</span></nav>
      <h1 class="page-band__title">Contact MenuFinder UK</h1>
      <p class="page-band__lead">Spotted a UK menu price change, want to suggest a restaurant chain, or have a general or press enquiry? Reach our team directly at <strong>info@menufinder.co.uk</strong>.</p>
    </div></section>
    <div class="container prose-layout">
      <div class="prose">
        <section class="editorial-box">
          <h2>Email Us Directly</h2>
          <p>For all menu updates, corrections, restaurant requests, and partnerships, email <a class="inline-link" href="mailto:info@menufinder.co.uk">info@menufinder.co.uk</a>. Choose a quick option below to pre-fill your subject line:</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;margin:16px 0 8px">
            <a class="btn btn--primary btn--sm" href="mailto:info@menufinder.co.uk?subject=Menu%20Correction%20%2F%20Price%20Update">Report a Price or Menu Update →</a>
            <a class="btn btn--outline btn--sm" href="mailto:info@menufinder.co.uk?subject=New%20UK%20Restaurant%20Request">Request a New Chain</a>
            <a class="btn btn--outline btn--sm" href="mailto:info@menufinder.co.uk?subject=MenuFinder%20UK%20General%20Enquiry">General / Press Enquiry</a>
          </div>
        </section>

        <section class="editorial-box">
          <h2>Helpful Details to Include</h2>
          <ul>
            <li><strong>Restaurant or chain name</strong> and the MenuFinder page URL (if reporting an update).</li>
            <li><strong>UK branch or region</strong> (e.g. regional high street vs central London, airport, or delivery platform).</li>
            <li><strong>Official source link</strong> such as the brand's current UK menu, nutritional PDF, or allergen matrix if available.</li>
          </ul>
        </section>

        <div class="disclaimer-callout" role="note" aria-label="Independent directory notice">
          <svg class="disclaimer-callout__icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
          <div>
            <span class="disclaimer-callout__label">Please Note</span>
            <p class="disclaimer-callout__text">
              MenuFinder UK is an independent menu and pricing directory — we are not affiliated with any restaurant chain listed on this site. For table bookings, delivery complaints, refunds, or urgent allergy questions, please contact the restaurant directly.
            </p>
          </div>
        </div>
      </div>

      <aside class="sidebar">
        <div class="sidebar-card sidebar-card--dark">
          <div class="sidebar-card__title">Direct Email</div>
          <p style="font-size:14px;color:var(--ink-on-dark-muted);margin:0 0 14px">Our inbox for menu corrections, brand updates, and press enquiries:</p>
          <a class="btn btn--sage btn--sm" href="mailto:info@menufinder.co.uk" style="width:100%">info@menufinder.co.uk</a>
        </div>
        <div class="sidebar-card">
          <div class="sidebar-card__title">Useful Links</div>
          <ul class="toc-list">
            <li><a href="/submit/">Request a Menu<span>→</span></a></li>
            <li><a href="/about/">About MenuFinder<span>→</span></a></li>
            <li><a href="/disclaimer/">Allergen Disclaimer<span>→</span></a></li>
            <li><a href="/privacy-policy/">Privacy Policy<span>→</span></a></li>
          </ul>
        </div>
      </aside>
    </div>`,
  })
);

writePage(
  'submit/index.html',
  renderLayout({
    title: 'Request a UK Restaurant Menu or Price Update | MenuFinder',
    description: 'Flag a UK menu price change in 5 seconds or suggest a new UK restaurant chain to add to MenuFinder.',
    canonicalPath: '/submit/',
    activeNav: '',
    bodyHtml: `
    <section class="page-band"><div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Request or Update a Menu</span></nav>
      <h1 class="page-band__title">Flag a Price Change or Request a Menu</h1>
      <p class="page-band__lead">Spotted an outdated UK price, new dish, or missing chain? Fill out this 5-second form and send it straight to <strong>info@menufinder.co.uk</strong>.</p>
    </div></section>
    <section class="section"><div class="container" style="max-width:740px">
      <form class="editorial-box" data-submit-form style="display:grid;gap:16px">
        <h2 style="margin:0">5-Second Menu Update</h2>
        <label style="display:grid;gap:6px;font-weight:600;font-size:14px">
          Restaurant / Chain Name
          <input type="text" name="chain" data-submit-chain required placeholder="e.g. Bella Italia, Nando's, Greggs..." style="padding:11px 14px;border-radius:10px;border:1px solid var(--border-strong);font-size:15px">
        </label>
        <label style="display:grid;gap:6px;font-weight:600;font-size:14px">
          What needs updating?
          <select name="type" data-submit-type style="padding:11px 14px;border-radius:10px;border:1px solid var(--border-strong);font-size:15px;background:var(--bg-card)">
            <option value="Price change">Price change</option>
            <option value="New or removed dish">New or removed dish</option>
            <option value="Calorie or allergen correction">Calorie or allergen correction</option>
            <option value="Branch closed / rebranded">Branch closed or rebranded</option>
            <option value="Suggest a new UK chain">Suggest a new UK chain</option>
          </select>
        </label>
        <label style="display:grid;gap:6px;font-weight:600;font-size:14px">
          Quick details or official menu link (optional)
          <textarea name="details" data-submit-details rows="3" placeholder="e.g. Carbonara is now £14.95 in Manchester, or paste the official UK menu URL..." style="padding:11px 14px;border-radius:10px;border:1px solid var(--border-strong);font-size:15px;font-family:inherit"></textarea>
        </label>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
          <button class="btn btn--primary" type="submit">Send via Email (info@menufinder.co.uk) →</button>
          <button class="btn btn--outline btn--sm" type="button" data-submit-copy>Copy Update Text</button>
          <span data-submit-status style="font-size:13px;color:var(--brand-emerald);font-weight:600"></span>
        </div>
      </form>
    </div></section>`,
  })
);

writePage(
  'disclaimer/index.html',
  renderLayout({
    title: 'Allergen, Calorie & Price Disclaimer | MenuFinder UK',
    description: 'Important allergen, cross-contamination, and UK reference pricing disclaimer for MenuFinder.',
    canonicalPath: '/disclaimer/',
    bodyHtml: `
    <section class="page-band"><div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Disclaimer</span></nav>
      <h1 class="page-band__title">Allergen &amp; Pricing Disclaimer</h1>
    </div></section>
    <section class="section"><div class="container prose" style="max-width:760px">
      <p>MenuFinder UK is an independent information directory and is not affiliated with, endorsed by, or sponsored by any of the restaurant brands listed.</p>
      <p>Menu items, GBP prices, calorie figures, and dietary tags (Vegetarian, Vegan, Gluten-Free) are compiled for general reference only and may change without notice. Regional pricing (especially in central London, airports, and travel hubs) and delivery platform markups can differ from dine-in reference prices.</p>
      <p><strong>Allergy &amp; Coeliac Notice:</strong> Commercial restaurant kitchens handle major allergens and carry cross-contamination risks. If you have food allergies, intolerances, or coeliac disease, always check the restaurant's official allergen matrix and inform staff before ordering.</p>
    </div></section>`,
  })
);

writePage(
  'privacy-policy/index.html',
  renderLayout({
    title: 'Privacy Policy | MenuFinder UK',
    description: 'Privacy policy for MenuFinder UK.',
    canonicalPath: '/privacy-policy/',
    bodyHtml: `
    <section class="page-band"><div class="container">
      <nav class="breadcrumb"><a href="/">MenuFinder</a><span>/</span><span>Privacy Policy</span></nav>
      <h1 class="page-band__title">Privacy Policy</h1>
    </div></section>
    <section class="section"><div class="container prose" style="max-width:760px">
      <p>MenuFinder UK is a static informational website. We do not require user accounts, logins, or payment details, and our Meal &amp; Calorie Builder runs entirely inside your browser without sending your selections to any server.</p>
      <p>Standard server security and performance logs may be processed by our hosting provider (Cloudflare) to protect the site from abuse and deliver pages quickly across the UK.</p>
      <p>For any privacy questions, contact <a class="inline-link" href="mailto:info@menufinder.co.uk"><strong>info@menufinder.co.uk</strong></a>.</p>
    </div></section>`,
  })
);

writePage(
  '404.html',
  renderLayout({
    title: 'Page Not Found | MenuFinder UK',
    description: 'The page you requested could not be found on MenuFinder UK.',
    canonicalPath: '/404.html',
    bodyHtml: `
    <section class="section"><div class="container" style="text-align:center;max-width:600px;padding:48px 24px">
      <span class="eyebrow">404 · Not Found</span>
      <h1 class="page-band__title">We couldn't find that menu</h1>
      <p class="page-band__lead" style="margin:0 auto 24px">The link may have moved during our site redesign. Browse all ${restaurants.length} UK restaurant menus below.</p>
      <a class="btn btn--primary" href="/restaurants/">Browse All Menus →</a>
    </div></section>`,
  })
);

// =========================================================================
// 10. SEARCH INDEX, SITEMAP, ROBOTS, CLOUDFLARE _REDIRECTS
// =========================================================================
const searchIndex = {
  restaurants: restaurants.map((r) => ({
    slug: r.slug,
    name: r.name,
    cuisine: r.cuisine,
    subCuisines: r.subCuisines || [],
    dishes: r.stats?.totalItems || 0,
    typicalSpend: r.typicalSpend,
  })),
  cuisines: cuisines.map((c) => ({ slug: c.slug, name: c.name, count: c.count, url: categoryUrl(c.slug) })),
  dishes: restaurants.flatMap((r) =>
    r.sections.flatMap((sec) =>
      sec.items.map((it) => ({
        name: it.name,
        restaurant: r.name,
        slug: r.slug,
        price: it.priceText || '',
      }))
    )
  ),
};
writePage('search-index.json', JSON.stringify(searchIndex));
writePage('scripts/search-index.js', `window.__MF_SEARCH_INDEX__=${JSON.stringify(searchIndex)};\n`);

const sitemapEntries = [
  { url: '/', lastmod: latestVerified },
  { url: '/restaurants/', lastmod: latestVerified },
  { url: '/cuisines/', lastmod: latestVerified },
  ...venueCategories
    .filter((v) => !(v.slug === 'venues' && venueSitemapEntries.length > 0))
    .map((v) => ({ url: `/${v.slug}/`, lastmod: latestVerified })),
  { url: '/uk-menu-price-index/', lastmod: latestVerified },
  { url: '/guides/', lastmod: latestVerified },
  { url: '/about/', lastmod: latestVerified },
  { url: '/contact/', lastmod: latestVerified },
  { url: '/submit/', lastmod: latestVerified },
  { url: '/disclaimer/', lastmod: latestVerified },
  { url: '/privacy-policy/', lastmod: latestVerified },
  ...foodCuisines.map((c) => ({ url: `/cuisines/${c.slug}/`, lastmod: latestVerified })),
  ...airportSitemapEntries,
  ...venueSitemapEntries,
  ...stationSitemapEntries,
  ...airlineSitemapEntries,
  ...restaurants.map((r) => ({ url: `/restaurants/${r.slug}/`, lastmod: r.lastVerified || latestVerified })),
  ...subpageSitemapEntries,
  ...guides.map((g) => ({ url: `/guides/${g.slug}/`, lastmod: g.published || latestVerified })),
  ...newsSitemapEntries,
];
const urls = sitemapEntries.map((e) => e.url);

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
writePage('sitemap.xml', sitemapXml);

if (airportSitemapEntries.length) {
  const airportSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${airportSitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  writePage('airport-sitemap.xml', airportSitemapXml);
}

if (venueSitemapEntries.length) {
  const venueSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${venueSitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  writePage('venues-sitemap.xml', venueSitemapXml);
}

if (stationSitemapEntries.length) {
  const stationSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${stationSitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  writePage('train-stations-sitemap.xml', stationSitemapXml);
}

if (airlineSitemapEntries.length) {
  const airlineSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${airlineSitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  writePage('airlines-sitemap.xml', airlineSitemapXml);
}

if (newsSitemapEntries.length) {
  const newsSitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${newsSitemapEntries.map((e) => `  <url><loc>${SITE_URL}${e.url}</loc><lastmod>${e.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
  writePage('news-sitemap.xml', newsSitemapXml);
}

writePage(
  'robots.txt',
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n${airportSitemapEntries.length ? `Sitemap: ${SITE_URL}/airport-sitemap.xml\n` : ''}${venueSitemapEntries.length ? `Sitemap: ${SITE_URL}/venues-sitemap.xml\n` : ''}${stationSitemapEntries.length ? `Sitemap: ${SITE_URL}/train-stations-sitemap.xml\n` : ''}${airlineSitemapEntries.length ? `Sitemap: ${SITE_URL}/airlines-sitemap.xml\n` : ''}${newsSitemapEntries.length ? `Sitemap: ${SITE_URL}/news-sitemap.xml\n` : ''}`
);

// Cloudflare Pages _redirects (preserve SEO for legacy long slugs, aliases + old cuisine hubs)
const redirectLines = [
  '# Preserve SEO from legacy WordPress long slugs',
  ...restaurants
    .filter((r) => r.legacySlug)
    .flatMap((r) => [
      `/restaurants/${r.legacySlug}/ /restaurants/${r.slug}/ 301`,
      `/restaurants/${r.legacySlug} /restaurants/${r.slug}/ 301`,
    ]),
  '# Alternate slug aliases',
  ...restaurants
    .filter((r) => Array.isArray(r.aliasSlugs) && r.aliasSlugs.length)
    .flatMap((r) =>
      r.aliasSlugs.flatMap((alias) => [
        `/restaurants/${alias}/ /restaurants/${r.slug}/ 301`,
        `/restaurants/${alias} /restaurants/${r.slug}/ 301`,
      ])
    ),
  '# Migrated sports stadiums (moved from /restaurants/ to /venues/<sport>/)',
  '/restaurants/anfield /venues/football/anfield/ 301',
  '/restaurants/anfield/ /venues/football/anfield/ 301',
  '/restaurants/old-trafford /venues/football/old-trafford/ 301',
  '/restaurants/old-trafford/ /venues/football/old-trafford/ 301',
  '/restaurants/tottenham-hotspur-stadium /venues/football/tottenham-hotspur-stadium/ 301',
  '/restaurants/tottenham-hotspur-stadium/ /venues/football/tottenham-hotspur-stadium/ 301',
  '/restaurants/emirates-stadium /venues/football/emirates-stadium/ 301',
  '/restaurants/emirates-stadium/ /venues/football/emirates-stadium/ 301',
  '/restaurants/wembley-stadium /venues/rugby-and-national/wembley-stadium/ 301',
  '/restaurants/wembley-stadium/ /venues/rugby-and-national/wembley-stadium/ 301',
  '/restaurants/allianz-stadium-twickenham /venues/rugby-and-national/allianz-stadium-twickenham/ 301',
  '/restaurants/allianz-stadium-twickenham/ /venues/rugby-and-national/allianz-stadium-twickenham/ 301',
  '/restaurants/principality-stadium /venues/rugby-and-national/principality-stadium/ 301',
  '/restaurants/principality-stadium/ /venues/rugby-and-national/principality-stadium/ 301',
  '# Legacy cuisine hub redirects',
  '/cuisines/fast-food/ /cuisines/burgers-and-fast-food/ 301',
  '/cuisines/fast-food-and-burgers/ /cuisines/burgers-and-fast-food/ 301',
  '/cuisines/italian/ /cuisines/pizza-and-italian/ 301',
  '/cuisines/pizza/ /cuisines/pizza-and-italian/ 301',
  '/cuisines/mexican/ /cuisines/mexican-and-tex-mex/ 301',
  '/cuisines/mexican-burrito-and-tex-mex/ /cuisines/mexican-and-tex-mex/ 301',
  '/cuisines/korean/ /cuisines/asian-street-food-and-thai/ 301',
  '/cuisines/fast-casual-and-asian-street-food/ /cuisines/asian-street-food-and-thai/ 301',
  '/cuisines/coffee-shops-and-bakery-cafes/ /cuisines/coffee-shops-and-cafes/ 301',
  '/cuisines/casual-dining-and-pub-chains/ /cuisines/pubs-bars-and-casual-dining/ 301',
  '/cuisines/kebab-middle-eastern-and-chicken/ /cuisines/kebabs-and-middle-eastern/ 301',
  '/cuisines/steak-wings-and-american-style/ /cuisines/steakhouses-and-american-bbq/ 301',
  '/cuisines/grab-and-go-sandwiches-and-quick-bites/ /cuisines/sandwiches-and-grab-and-go/ 301',
  '/cuisines/desserts-bubble-tea-and-sweets/ /cuisines/desserts-gelato-and-shakes/ 301',
  '# Promoted top-level venue categories (moved out of /cuisines/)',
  '/cuisines/cinemas /cinemas/ 301',
  '/cuisines/cinemas/ /cinemas/ 301',
  '/cuisines/theme-parks /attractions/ 301',
  '/cuisines/theme-parks/ /attractions/ 301',
  '/cuisines/attractions /attractions/ 301',
  '/cuisines/attractions/ /attractions/ 301',
  '/theme-parks /attractions/ 301',
  '/theme-parks/ /attractions/ 301',
  '/cuisines/service-stations /service-stations/ 301',
  '/cuisines/service-stations/ /service-stations/ 301',
  '/cuisines/venues /venues/ 301',
  '/cuisines/venues/ /venues/ 301',
  '/cuisines/travel /travel/ 301',
  '/cuisines/travel/ /travel/ 301',
  '/cuisines/holiday-parks /holiday-parks/ 301',
  '/cuisines/holiday-parks/ /holiday-parks/ 301',
  '/cuisines/entertainment /entertainment/ 301',
  '/cuisines/entertainment/ /entertainment/ 301',
  '/cuisines/meal-deals /meal-deals/ 301',
  '/cuisines/meal-deals/ /meal-deals/ 301',
  '# WordPress sitemap redirects',
  '/sitemap_index.xml /sitemap.xml 301',
  '/wp-sitemap.xml /sitemap.xml 301',
  '# Split combined pages',
  '/restaurants/alder-hey-and-royal-liverpool /hospitals-and-universities/ 301',
  '/restaurants/alder-hey-and-royal-liverpool/ /hospitals-and-universities/ 301',
  '# Clean up legacy WordPress boilerplate URLs',
  '/hello-world/ /guides/ 301',
  '/sample-page/ /about/ 301',
  '/category/uncategorized/ /guides/ 301',
];
writePage('_redirects', redirectLines.join('\n') + '\n');

console.log(
  `✓ Built MenuFinder static site into dist/ — ${urls.length} pages (${subpageSitemapEntries.length} sub-pages), ${restaurants.length} chains, ${totalDishes} dishes, ${foodCuisines.length} cuisine hubs, ${venueCategories.length} venue hubs, ${guides.length} guides.`
);
