---
name: menufinder-publisher
description: Research, structure, validate, and publish UK restaurant menus (prices, calories, dietary tags, FAQs, and locations) consistently on MenuFinder UK (Cloudflare Pages). Use when adding a new UK chain, refreshing menu prices/calories, or auditing menus in the MenuFinder repository.
---
# MenuFinder UK — Menu Data Discovery & Publishing Skill

Use this workflow whenever adding a new UK restaurant chain or updating an existing menu on MenuFinder (`menufinder.co.uk`). Every restaurant is stored as a single validated JSON file in `data/restaurants/<slug>.json`; the static generator (`scripts/build.mjs`) automatically renders the restaurant page, updates its cuisine hub, rebuilds the homepage, directory, UK Menu Price Index, autocomplete search index, JSON-LD schema, and `sitemap.xml` in 100% consistent style.

---

## Phase 1: Research & Menu Data Discovery

Follow this source hierarchy so every price, calorie count, and dietary tag is accurate for the UK market:

1. **Official UK Website Menu Page**
   - Search `"<Chain Name>" UK menu` and locate the official `.co.uk` or `/uk/menu` page.
   - Capture canonical section names (e.g., Starters, Mains, Sides, Kids, Desserts, Drinks), dish names, and concise descriptions.
2. **Official UK Nutritional & Allergen PDF (Authoritative for Calories & Dietary)**
   - Under England's Calorie Labelling Regulations, UK chains with 250+ employees publish official calorie & allergen matrices (usually a PDF linked from the menu or footer).
   - Search `"<Chain Name>" UK allergen nutrition PDF` or `"<Chain Name>" calories menu UK`.
   - Map dietary flags strictly to MenuFinder's controlled codes: `V` (Vegetarian), `VG` (Vegan), `GF` (Gluten-Free / Non-Gluten), `DF` (Dairy-Free), `Halal`.
3. **Current UK GBP Prices (Dine-In vs Delivery Check)**
   - Prefer official dine-in or click-and-collect order portals (brand website, Vita Mojo, Slerp, OrderPay).
   - If prices vary between London and outside London, record a range (e.g. `"£11.50–£13.25"`, `priceMin: 11.5`, `priceMax: 13.25`).
   - If using Deliveroo / Uber Eats UK as a fallback, note in the summary/FAQ that delivery platform prices can be 10–20% higher than dine-in.
4. **Editorial Context (Deals, Dietary, Locations & FAQs)**
   - Gather weekday lunch deals, loyalty clubs (e.g. student discount, NHS/Blue Light, app rewards), breakfast availability, vegan/GF highlights, and UK branch footprint (total UK sites + 4–6 flagship locations).

---

## Phase 2: Create or Update `data/restaurants/<slug>.json`

### Naming & Slug Rules
- Use a clean, brand-only lowercase hyphenated slug: `nandos.json`, `wagamama.json`, `dishoom.json` (never keyword-stuffed slugs like `*-menu-with-prices-calories`).
- Pick a clean cuisine (`Fast Food`, `Italian`, `Mexican`, `Pizza`, `Korean`, `Japanese`, `Indian`, `Chicken`, `Breakfast & Café`, etc.) and matching `cuisineSlug`. If you introduce a new cuisine, `npm run build` will automatically generate its `/cuisines/<cuisineSlug>/` hub page.

### Required JSON Structure (`schema/restaurant.schema.json`)
```json
{
  "slug": "wagamama",
  "legacySlug": null,
  "name": "Wagamama",
  "cuisine": "Japanese",
  "cuisineSlug": "japanese",
  "subCuisines": ["Ramen", "Katsu Curry", "Pan-Asian"],
  "priceTier": "££",
  "typicalSpend": "£13–£20",
  "lastVerified": "2026-12-14",
  "metaTitle": "Wagamama Menu, Prices & Calories UK (2026) | MenuFinder",
  "metaDescription": "Explore the latest Wagamama UK menu with verified GBP prices, calorie counts, and vegan & gluten-free options.",
  "summary": "2–3 sentence editorial overview mentioning signature dishes, typical price range, and standout dietary or value features.",
  "sections": [
    {
      "id": "ramen",
      "title": "Ramen",
      "description": "One-sentence intro to this section.",
      "items": [
        {
          "name": "Chicken Ramen",
          "description": "Grilled chicken breast on noodles in rich chicken broth with seasonal greens.",
          "priceText": "£14.50",
          "priceMin": 14.5,
          "priceMax": 14.5,
          "caloriesText": "680 kcal",
          "calories": 680,
          "dietary": [],
          "tags": ["Popular"]
        }
      ]
    }
  ],
  "editorialSections": [
    {
      "id": "veggie-vegan",
      "title": "Wagamama Vegetarian & Vegan Options",
      "paragraphs": ["..."],
      "bullets": ["..."]
    }
  ],
  "faqs": [
    { "question": "How much does a meal at Wagamama cost?", "answer": "..." }
  ],
  "locations": {
    "summary": "Overview of UK branch count and major cities.",
    "branches": ["London Soho — 10a Lexington St, W1F 0LD"]
  },
  "relatedSlugs": ["bunsik", "wahaca", "honest-burger"],
  "sources": ["https://www.wagamama.com/our-menu"]
}
```

### Quality Standards
- **GBP formatting**: Always use `£` with 2 decimals (`£12.50`, `£11.50–£14.25`). Never leave `priceMin` as a string.
- **Calories**: Store both display string (`"629 kcal"`) and numeric `calories` (`629`) so the `≤ 600 kcal` filter and Meal Builder work accurately.
- **Dietary codes**: Only use `V`, `VG`, `GF`, `DF`, `Halal` in `dietary[]`. Put descriptive qualifiers like `"Gluten-free option"` or `"Spicy"` in `tags[]`.
- **FAQs**: Include 4–8 high-intent UK questions (typical spend, vegan/GF options, halal status, breakfast/lunch deals, delivery apps).
- **Sources & freshness**: Always set `lastVerified` to today's `YYYY-MM-DD` and list the official URLs consulted in `sources[]`.

---

## Phase 3: Recompute Stats, Validate & Build

Run these three commands from the MenuFinder repository root:

```bash
node scripts/recompute-stats.mjs data/restaurants/<slug>.json
npm run validate
npm run build
```

- `recompute-stats.mjs` calculates `stats` (`totalItems`, `avgMainPrice`, `avgCalories`, `veganCount`, `gfCount`, etc.) automatically so numbers are never stale or hand-calculated.
- `npm run validate` enforces `schema/restaurant.schema.json` across all files.
- `npm run build` regenerates the entire static site in `dist/` (all restaurant pages, cuisine hubs, homepage, `/restaurants/`, `/uk-menu-price-index/`, `/search-index.json`, `sitemap.xml`, and `_redirects`).

---

## Phase 4: Verify & Publish to Cloudflare Pages

1. Spot-check the generated page (`dist/restaurants/<slug>/index.html`) or preview locally to confirm prices, dietary pills, Meal Builder, and autocomplete search work cleanly.
2. Deploy to Cloudflare Pages:
   ```bash
   npx wrangler pages deploy dist --project-name menufinder
   ```
3. Commit `data/restaurants/<slug>.json` (and any updated guides) and push to GitHub so the repository remains the single source of truth.
