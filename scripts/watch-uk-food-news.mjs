#!/usr/bin/env node
/**
 * MenuFinder UK — Zero-AI UK Food & Chain Menu News RSS Watcher
 * Fetches public UK food-industry RSS feeds and filters for major UK chain
 * menu launches, seasonal drops, Veganuary, and pricing news.
 *
 * Usage:
 *   node scripts/watch-uk-food-news.mjs
 */

const FEEDS = [
  { name: 'QSR Media UK', url: 'https://qsrmedia.co.uk/rss.xml' },
  { name: 'The Grocer', url: 'https://www.thegrocer.co.uk/rss' },
  { name: 'Restaurant Online', url: 'https://www.restaurantonline.co.uk/rss/news' },
  { name: 'Veganuary', url: 'https://veganuary.com/feed/' },
];

const BRAND_AND_MENU_RE = /\b(mcdonald|greggs|wetherspoon|costa|starbucks|pret|nero|subway|kfc|burger king|nando|wagamama|domino|pizzaexpress|pizza express|zizzi|toby carvery|harvester|popeyes|five guys|wingstop|taco bell|prezzo|bella italia|pizza hut|papa john|leon|itsu|franco manca|wahaca|dishoom|tesco|sainsbury|morrisons|asda|boots|waitrose|meal deal|veganuary|new menu|winter menu|spring menu|summer menu|autumn menu|christmas menu|festive menu|price rise|january sale|saver menu)\b/i;

function stripTags(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssItems(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const title = stripTags((block.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const link = stripTags((block.match(/<link[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '');
    const pubDate = stripTags((block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '');
    if (title && link) items.push({ title, link, pubDate });
  }
  return items;
}

const cutoffMs = Date.now() - 10 * 86400000; // last 10 days
const matches = [];

for (const feed of FEEDS) {
  try {
    const res = await fetch(feed.url, {
      headers: { 'User-Agent': 'MenuFinderUK-NewsWatcher/1.0 (+https://menufinder.co.uk)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) continue;
    const xml = await res.text();
    for (const item of parseRssItems(xml)) {
      const ts = item.pubDate ? Date.parse(item.pubDate) : Date.now();
      if (!Number.isNaN(ts) && ts < cutoffMs) continue;
      if (BRAND_AND_MENU_RE.test(item.title)) {
        matches.push({ source: feed.name, ...item });
      }
    }
  } catch {
    // Skip unreachable feed silently so weekly job never fails on a single third-party outage
  }
}

console.log(`## UK Chain Menu & Pricing News Digest (Last 10 Days)\n`);
if (!matches.length) {
  console.log(`_No matching UK chain menu headlines detected in RSS feeds this run._`);
} else {
  const seen = new Set();
  for (const m of matches) {
    if (seen.has(m.title.toLowerCase())) continue;
    seen.add(m.title.toLowerCase());
    console.log(`- **[${m.source}]** [${m.title}](${m.link})${m.pubDate ? ` _(${m.pubDate.slice(0, 16)})_` : ''}`);
  }
}
