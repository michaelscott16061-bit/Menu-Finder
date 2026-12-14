import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';

const RAW_PATH = path.resolve('raw/wp-restaurants.json');
const OUT_DIR = path.resolve('data/restaurants');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CHAIN_META = {
  'honest-burger': {
    slug: 'honest-burger',
    name: 'Honest Burgers',
    cuisine: 'Fast Food',
    cuisineSlug: 'fast-food',
    subCuisines: ['Craft Burgers', 'British'],
    priceTier: '££',
    relatedSlugs: ['five-guys', 'slim-chickens', 'archies'],
  },
  'slim-chickens': {
    slug: 'slim-chickens',
    name: 'Slim Chickens',
    cuisine: 'Fast Food',
    cuisineSlug: 'fast-food',
    subCuisines: ['Fried Chicken', 'American'],
    priceTier: '£',
    relatedSlugs: ['five-guys', 'archies', 'honest-burger'],
  },
  'five-guys': {
    slug: 'five-guys',
    name: 'Five Guys',
    cuisine: 'Fast Food',
    cuisineSlug: 'fast-food',
    subCuisines: ['Burgers', 'American'],
    priceTier: '££',
    relatedSlugs: ['honest-burger', 'slim-chickens', 'archies'],
  },
  'archies': {
    slug: 'archies',
    name: "Archie's",
    cuisine: 'Fast Food',
    cuisineSlug: 'fast-food',
    subCuisines: ['Smashed Burgers', 'Shakes & Waffles'],
    priceTier: '£',
    relatedSlugs: ['five-guys', 'slim-chickens', 'honest-burger'],
  },
  'pasta-evangelists': {
    slug: 'pasta-evangelists',
    name: 'Pasta Evangelists',
    cuisine: 'Italian',
    cuisineSlug: 'italian',
    subCuisines: ['Fresh Pasta', 'Artisanal'],
    priceTier: '££',
    relatedSlugs: ['prezzo', 'zizzi', 'ask-italian'],
  },
  'prezzo': {
    slug: 'prezzo',
    name: 'Prezzo',
    cuisine: 'Italian',
    cuisineSlug: 'italian',
    subCuisines: ['Pasta', 'Pizza'],
    priceTier: '££',
    relatedSlugs: ['zizzi', 'bella-italia', 'ask-italian'],
  },
  'zizzi': {
    slug: 'zizzi',
    name: 'Zizzi',
    cuisine: 'Italian',
    cuisineSlug: 'italian',
    subCuisines: ['Rustica Pizza', 'Pasta'],
    priceTier: '££',
    relatedSlugs: ['prezzo', 'ask-italian', 'bella-italia'],
  },
  'bella-italia': {
    slug: 'bella-italia',
    name: 'Bella Italia',
    cuisine: 'Italian',
    cuisineSlug: 'italian',
    subCuisines: ['Family Italian', 'Pasta & Pinsa'],
    priceTier: '££',
    relatedSlugs: ['prezzo', 'zizzi', 'ask-italian'],
  },
  'ask-italian': {
    slug: 'ask-italian',
    name: 'ASK Italian',
    cuisine: 'Italian',
    cuisineSlug: 'italian',
    subCuisines: ['Stonebaked Pizza', 'Pasta'],
    priceTier: '££',
    relatedSlugs: ['zizzi', 'prezzo', 'bella-italia'],
  },
  'rudys-pizza': {
    slug: 'rudys-pizza',
    name: "Rudy's Pizza Napoletana",
    cuisine: 'Pizza',
    cuisineSlug: 'pizza',
    subCuisines: ['Neapolitan', 'Sourdough'],
    priceTier: '££',
    relatedSlugs: ['pizza-pilgrims', 'franco-manca', 'pizza-express'],
  },
  'pizza-pilgrims': {
    slug: 'pizza-pilgrims',
    name: 'Pizza Pilgrims',
    cuisine: 'Pizza',
    cuisineSlug: 'pizza',
    subCuisines: ['Neapolitan', 'Street Food'],
    priceTier: '££',
    relatedSlugs: ['rudys-pizza', 'franco-manca', 'pizza-express'],
  },
  'franco-manca': {
    slug: 'franco-manca',
    name: 'Franco Manca',
    cuisine: 'Pizza',
    cuisineSlug: 'pizza',
    subCuisines: ['Sourdough Pizza', 'Neapolitan'],
    priceTier: '£',
    relatedSlugs: ['rudys-pizza', 'pizza-pilgrims', 'pizza-express'],
  },
  'pizza-express': {
    slug: 'pizza-express',
    name: 'PizzaExpress',
    cuisine: 'Pizza',
    cuisineSlug: 'pizza',
    subCuisines: ['Romana Pizza', 'Italian'],
    priceTier: '££',
    relatedSlugs: ['rudys-pizza', 'pizza-pilgrims', 'franco-manca'],
  },
  'las-iguanas': {
    slug: 'las-iguanas',
    name: 'Las Iguanas',
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Latin American', 'Tapas & Fajitas'],
    priceTier: '££',
    relatedSlugs: ['wahaca', 'chiquito', 'tortilla'],
  },
  'benitos-menu-with-prices': {
    slug: 'benitos',
    legacySlug: 'benitos-menu-with-prices',
    name: "Benito's",
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Burritos & Tacos', 'Fast-Casual'],
    priceTier: '£',
    relatedSlugs: ['tortilla', 'barburrito', 'wahaca'],
  },
  'chiquito-menu-with-prices-calories': {
    slug: 'chiquito',
    legacySlug: 'chiquito-menu-with-prices-calories',
    name: 'Chiquito',
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Tex-Mex', 'Fajitas & Grill'],
    priceTier: '££',
    relatedSlugs: ['las-iguanas', 'wahaca', 'tortilla'],
  },
  'wahaca-menu-with-prices-calories': {
    slug: 'wahaca',
    legacySlug: 'wahaca-menu-with-prices-calories',
    name: 'Wahaca',
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Mexican Street Food', 'Small Plates'],
    priceTier: '££',
    relatedSlugs: ['las-iguanas', 'tortilla', 'chiquito'],
  },
  'tortilla': {
    slug: 'tortilla',
    name: 'Tortilla',
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Californian Mexican', 'Burritos & Bowls'],
    priceTier: '£',
    relatedSlugs: ['barburrito', 'benitos', 'wahaca'],
  },
  'barburrito': {
    slug: 'barburrito',
    name: 'Barburrito',
    cuisine: 'Mexican',
    cuisineSlug: 'mexican',
    subCuisines: ['Burritos', 'Fast-Casual'],
    priceTier: '£',
    relatedSlugs: ['tortilla', 'benitos', 'wahaca'],
  },
  'bunsik': {
    slug: 'bunsik',
    name: 'Bunsik',
    cuisine: 'Korean',
    cuisineSlug: 'korean',
    subCuisines: ['Korean Street Food', 'Corn Dogs & Fried Chicken'],
    priceTier: '£',
    relatedSlugs: ['slim-chickens', 'archies', 'tortilla'],
  },
};

function cleanText(str) {
  return (str || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(str) {
  return cleanText(str)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parsePrice(priceText) {
  const cleaned = cleanText(priceText);
  if (!cleaned) return { priceText: '', priceMin: null, priceMax: null };
  const matches = [...cleaned.matchAll(/£\s*(\d+(?:\.\d{1,2})?)/g)].map((m) => parseFloat(m[1]));
  if (matches.length === 0) return { priceText: cleaned, priceMin: null, priceMax: null };
  const min = Math.min(...matches);
  const max = Math.max(...matches);
  return { priceText: cleaned, priceMin: min, priceMax: max };
}

function parseCalories(text) {
  const cleaned = cleanText(text);
  if (!cleaned) return { caloriesText: '', calories: null };
  const m = cleaned.match(/~?(\d{1,4}(?:,\d{3})?)(?:\s*[-–]\s*(\d{1,4}(?:,\d{3})?))?\s*kcal/i);
  if (!m) return { caloriesText: '', calories: null };
  const c1 = parseInt(m[1].replace(/,/g, ''), 10);
  const c2 = m[2] ? parseInt(m[2].replace(/,/g, ''), 10) : null;
  const calText = c2 ? `${c1}–${c2} kcal` : `${c1} kcal`;
  return { caloriesText: calText, calories: c1 };
}

function normalizeDietary(rawTags, textBlob = '') {
  const dietary = new Set();
  const extraTags = [];
  for (const t of rawTags) {
    const low = t.toLowerCase();
    if (/kcal/.test(low)) continue;
    if (low === 'vg' || low === 've' || /\bvegan\b/.test(low)) {
      dietary.add('VG');
      if (/option|avail/i.test(low)) extraTags.push(t);
    } else if (low === 'v' || /\bvegetarian\b/.test(low)) {
      dietary.add('V');
      if (/option|avail/i.test(low)) extraTags.push(t);
    } else if (low === 'gf' || /gluten[- ]?free|non[- ]?gluten/i.test(low)) {
      dietary.add('GF');
      if (/option|avail/i.test(low)) extraTags.push(t);
    } else if (low === 'df' || /dairy[- ]?free/i.test(low)) {
      dietary.add('DF');
    } else if (/halal/i.test(low)) {
      dietary.add('Halal');
    } else if (/spicy|hot|chilli/i.test(low)) {
      extraTags.push(t);
    } else if (t.length <= 36) {
      extraTags.push(t);
    }
  }
  // Also catch bracketed tags in textBlob like [V], [VG], [GF]
  const brackets = [...(textBlob || '').matchAll(/\[(VG|VE|V|GF|DF|Halal|Spicy)\]/gi)];
  for (const b of brackets) {
    const code = b[1].toUpperCase();
    if (code === 'VE') dietary.add('VG');
    else if (code === 'HALAL') dietary.add('Halal');
    else if (code === 'SPICY') extraTags.push('Spicy');
    else dietary.add(code);
  }
  // Vegan implies Vegetarian for filtering convenience? Keep distinct but UI can match VG when filtering V.
  return {
    dietary: [...dietary],
    tags: [...new Set(extraTags)],
  };
}

function extractMfFormat($, meta, raw) {
  const summary = cleanText($('.mf-intro').first().text()) || cleanText($('.mf > p').first().text());
  const sections = [];
  const editorialSections = [];
  const faqs = [];
  let locations = { summary: '', branches: [] };

  $('section.mf-menu-section, .mf > section').each((_, sec) => {
    const $sec = $(sec);
    const heading = cleanText($sec.find('h2').first().text());
    if (!heading) return;
    const lowH = heading.toLowerCase();

    if (lowH.includes('similar restaurant')) return;

    if (lowH.includes('faq') || lowH.includes('frequently asked')) {
      $sec.find('.mf-faq').each((__, fq) => {
        const q = cleanText($(fq).find('h3').text());
        const a = cleanText($(fq).find('p').text());
        if (q && a) faqs.push({ question: q, answer: a });
      });
      if (faqs.length === 0) {
        $sec.find('h3').each((__, h3) => {
          const q = cleanText($(h3).text());
          const a = cleanText($(h3).next('p').text());
          if (q && a) faqs.push({ question: q, answer: a });
        });
      }
      return;
    }

    if (lowH.includes('location') || lowH.includes('directory')) {
      const paras = $sec.find('p').map((__, p) => cleanText($(p).text())).get().filter(Boolean);
      const lis = $sec.find('li').map((__, li) => cleanText($(li).text())).get().filter(Boolean);
      locations.summary = paras.join(' ');
      locations.branches = lis;
      return;
    }

    const items = [];
    $sec.find('.mf-item').each((__, itemEl) => {
      const $it = $(itemEl);
      const name = cleanText($it.find('h3').first().text());
      if (!name) return;
      const priceRaw = cleanText($it.find('.mf-price').first().text());
      const desc = cleanText($it.find('.mf-description').first().text());
      const rawTags = $it.find('.mf-tag').map((___, t) => cleanText($(t).text())).get().filter(Boolean);
      const calTag = rawTags.find((t) => /kcal/i.test(t)) || '';
      const { caloriesText, calories } = parseCalories(calTag || desc);
      const { priceText, priceMin, priceMax } = parsePrice(priceRaw);
      const { dietary, tags } = normalizeDietary(rawTags, `${name} ${desc}`);

      items.push({
        name,
        description: desc,
        priceText,
        priceMin,
        priceMax,
        caloriesText,
        calories,
        dietary,
        tags,
      });
    });

    if (items.length > 0) {
      const desc = cleanText($sec.children('p').not('.mf-note').first().text());
      sections.push({
        id: slugify(heading),
        title: heading,
        description: desc,
        items,
      });
    } else {
      const paras = $sec.find('p').map((__, p) => cleanText($(p).text())).get().filter(Boolean);
      const bullets = $sec.find('li').map((__, li) => cleanText($(li).text())).get().filter(Boolean);
      if (paras.length || bullets.length) {
        editorialSections.push({
          id: slugify(heading),
          title: heading,
          paragraphs: paras,
          bullets,
        });
      }
    }
  });

  return { summary, sections, editorialSections, faqs, locations };
}

function extractTableFormat($, meta, raw) {
  // Find intro paragraph: first paragraph after h1 that isn't Quick Links or Disclaimer
  let summary = '';
  const rootChildren = $('body').children().toArray();
  let seenH1 = false;
  for (const el of rootChildren) {
    const tag = el.tagName?.toLowerCase();
    if (tag === 'h1') { seenH1 = true; continue; }
    if (seenH1 && tag === 'p') {
      const txt = cleanText($(el).text());
      if (txt && !/^quick links:/i.test(txt) && !/^disclaimer:/i.test(txt)) {
        summary = txt;
        break;
      }
    }
  }
  if (!summary) {
    $('p').each((_, p) => {
      if (summary) return;
      const txt = cleanText($(p).text());
      if (txt.length > 60 && !/^disclaimer:/i.test(txt) && !/^quick links:/i.test(txt)) {
        summary = txt;
      }
    });
  }

  const sections = [];
  const editorialSections = [];
  const faqs = [];
  let locations = { summary: '', branches: [] };

  // Walk through h2 blocks
  const h2s = $('h2').toArray();
  for (let i = 0; i < h2s.length; i++) {
    const h2 = h2s[i];
    const heading = cleanText($(h2).text());
    if (!heading) continue;
    const lowH = heading.toLowerCase();
    if (lowH.includes('similar restaurant')) continue;

    // Collect siblings until next h2
    const siblings = [];
    let cur = $(h2).next();
    while (cur.length && cur[0].tagName?.toLowerCase() !== 'h2') {
      siblings.push(cur);
      cur = cur.next();
    }

    if (lowH.includes('faq') || lowH.includes('frequently asked')) {
      for (let s = 0; s < siblings.length; s++) {
        const $el = siblings[s];
        const tag = $el[0].tagName?.toLowerCase();
        if (tag === 'h3') {
          const q = cleanText($el.text());
          const aParts = [];
          while (s + 1 < siblings.length && siblings[s + 1][0].tagName?.toLowerCase() !== 'h3') {
            s++;
            const t = cleanText(siblings[s].text());
            if (t) aParts.push(t);
          }
          if (q && aParts.length) faqs.push({ question: q, answer: aParts.join(' ') });
        } else if (tag === 'p' && $el.find('strong').length) {
          const q = cleanText($el.find('strong').first().text());
          const full = cleanText($el.text());
          const rest = cleanText(full.replace(q, ''));
          if (q.endsWith('?') && rest) {
            faqs.push({ question: q, answer: rest });
          } else if (q.endsWith('?') && s + 1 < siblings.length) {
            const nextTxt = cleanText(siblings[s + 1].text());
            if (nextTxt) faqs.push({ question: q, answer: nextTxt });
          }
        }
      }
      continue;
    }

    if (lowH.includes('location') || lowH.includes('directory')) {
      const paras = [];
      const branches = [];
      for (const $el of siblings) {
        const tag = $el[0].tagName?.toLowerCase();
        if (tag === 'p') {
          const t = cleanText($el.text());
          if (t) paras.push(t);
        } else if (tag === 'ul' || tag === 'ol') {
          $el.find('li').each((_, li) => {
            const t = cleanText($(li).text());
            if (t) branches.push(t);
          });
        }
      }
      locations = { summary: paras.join(' '), branches };
      continue;
    }

    const items = [];
    const paras = [];
    const bullets = [];

    for (const $el of siblings) {
      const tag = $el[0].tagName?.toLowerCase();
      const $table = tag === 'table' ? $el : $el.find('table');
      if ($table.length) {
        $table.find('tbody tr').each((_, tr) => {
          const tds = $(tr).find('td');
          if (tds.length < 2) return;
          const $cell0 = $(tds[0]);
          const priceRaw = cleanText($(tds[tds.length - 1]).text());
          // Extract name from first <strong> or first line
          let name = cleanText($cell0.find('strong').first().text());
          const cellHtml = $cell0.html() || '';
          const lines = cellHtml
            .split(/<br\s*\/?>/i)
            .map((part) => cleanText(cheerio.load(part).text()))
            .filter(Boolean);

          if (!name && lines.length) name = lines[0];
          // Strip bracketed tags from name
          const fullCellText = cleanText($cell0.text());
          const cleanName = cleanText(name.replace(/\[(VG|VE|V|GF|DF|Halal|Spicy)\]/gi, ''));
          if (!cleanName) return;

          // Build description from lines excluding name line and calories line
          const descLines = lines.slice(1).filter((l) => !/^calories:/i.test(l));
          let desc = cleanText(descLines.join(' ').replace(/\[(VG|VE|V|GF|DF|Halal|Spicy)\]/gi, ''));
          const calLine = lines.find((l) => /kcal/i.test(l)) || fullCellText;
          const { caloriesText, calories } = parseCalories(calLine);
          const { priceText, priceMin, priceMax } = parsePrice(priceRaw);
          const { dietary, tags } = normalizeDietary([], fullCellText);

          items.push({
            name: cleanName,
            description: desc,
            priceText,
            priceMin,
            priceMax,
            caloriesText,
            calories,
            dietary,
            tags,
          });
        });
      } else if (tag === 'p') {
        const t = cleanText($el.text());
        if (t) paras.push(t);
      } else if (tag === 'ul' || tag === 'ol') {
        $el.find('li').each((_, li) => {
          const t = cleanText($(li).text());
          if (t) bullets.push(t);
        });
      }
    }

    if (items.length > 0) {
      sections.push({
        id: slugify(heading),
        title: heading,
        description: paras[0] || '',
        items,
      });
    } else if (paras.length || bullets.length) {
      editorialSections.push({
        id: slugify(heading),
        title: heading,
        paragraphs: paras,
        bullets,
      });
    }
  }

  return { summary, sections, editorialSections, faqs, locations };
}

function computeStats(sections) {
  const allItems = sections.flatMap((s) => s.items);
  const prices = allItems.map((i) => i.priceMin).filter((p) => typeof p === 'number' && p > 0);
  const cals = allItems.map((i) => i.calories).filter((c) => typeof c === 'number' && c > 0);
  const hasVegetarian = allItems.some((i) => i.dietary.includes('V') || i.dietary.includes('VG'));
  const hasVegan = allItems.some((i) => i.dietary.includes('VG'));
  const hasGlutenFree = allItems.some((i) => i.dietary.includes('GF'));
  const mainLike = allItems.filter((i) => typeof i.priceMin === 'number' && i.priceMin >= 6.5 && i.priceMin <= 30);
  const avgMain = mainLike.length
    ? +(mainLike.reduce((a, b) => a + b.priceMin, 0) / mainLike.length).toFixed(2)
    : prices.length
      ? +(prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(2)
      : null;
  const minPrice = prices.length ? Math.min(...prices) : null;
  const maxPrice = prices.length ? Math.max(...prices) : null;
  const avgCalories = cals.length ? Math.round(cals.reduce((a, b) => a + b, 0) / cals.length) : null;
  const veganCount = allItems.filter((i) => i.dietary.includes('VG')).length;
  const vegetarianCount = allItems.filter((i) => i.dietary.includes('V') || i.dietary.includes('VG')).length;
  const gfCount = allItems.filter((i) => i.dietary.includes('GF')).length;

  return {
    totalItems: allItems.length,
    totalSections: sections.length,
    minPrice,
    maxPrice,
    avgMainPrice: avgMain,
    avgCalories,
    hasVegetarian,
    hasVegan,
    hasGlutenFree,
    vegetarianCount,
    veganCount,
    gfCount,
  };
}

const rawList = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
let totalDishes = 0;

for (const raw of rawList) {
  const meta = CHAIN_META[raw.slug];
  if (!meta) {
    console.warn(`Unknown slug: ${raw.slug}`);
    continue;
  }
  const $ = cheerio.load(raw.content.rendered);
  const isMf = raw.content.rendered.includes('mf-item');
  const parsed = isMf ? extractMfFormat($, meta, raw) : extractTableFormat($, meta, raw);
  const stats = computeStats(parsed.sections);
  totalDishes += stats.totalItems;

  const verifiedDate = (raw.modified || raw.date || '2026-12-01').slice(0, 10);
  const typicalSpend =
    stats.avgMainPrice
      ? `£${Math.max(5, Math.floor(stats.avgMainPrice - 2))}–£${Math.ceil(stats.avgMainPrice + 6)}`
      : '£10–£18';

  const record = {
    slug: meta.slug,
    legacySlug: meta.legacySlug || null,
    name: meta.name,
    cuisine: meta.cuisine,
    cuisineSlug: meta.cuisineSlug,
    subCuisines: meta.subCuisines,
    priceTier: meta.priceTier,
    typicalSpend,
    lastVerified: verifiedDate,
    metaTitle: `${meta.name} Menu, Prices & Calories UK (2026) | MenuFinder`,
    metaDescription: `Explore the latest ${meta.name} UK menu with ${stats.totalItems} dishes, verified GBP prices, calorie counts, and vegetarian, vegan & gluten-free options.`,
    summary: parsed.summary,
    stats,
    sections: parsed.sections,
    editorialSections: parsed.editorialSections,
    faqs: parsed.faqs,
    locations: parsed.locations,
    relatedSlugs: meta.relatedSlugs,
    sources: [`https://menufinder.co.uk/restaurants/${raw.slug}/`],
  };

  const outFile = path.join(OUT_DIR, `${meta.slug}.json`);
  fs.writeFileSync(outFile, JSON.stringify(record, null, 2) + '\n', 'utf8');
  console.log(
    `✓ ${meta.slug.padEnd(18)} | ${String(stats.totalSections).padStart(2)} sections | ${String(stats.totalItems).padStart(3)} dishes | avg main £${stats.avgMainPrice ?? 'n/a'} | FAQs=${parsed.faqs.length} | VG=${stats.veganCount} GF=${stats.gfCount}`
  );
}

console.log(`\nExtracted ${rawList.length} restaurants (${totalDishes} total dishes) into data/restaurants/`);
