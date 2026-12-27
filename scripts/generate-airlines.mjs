import fs from 'node:fs';
import path from 'node:path';

// Generates /home/antigravity/menufinder/data/airlines.json from the verified Dec 2026 Content Pack
const LAST_VERIFIED = '2026-12-27';

// Helper for concise Template B (Complimentary) & Template A (European BoB/Hybrid) entries
function makeStandardCarrier({
  slug,
  name,
  region,
  cateringType,
  currency = 'GBP (£) / Included',
  mealDealText = 'Included',
  mealDealNum = null,
  coffeeText = 'Complimentary',
  coffeeNum = null,
  ukAirports = ['heathrow'],
  summary,
  policyNote = null,
  cabins = [],
  tables = [],
  specialMeals = 'Vegetarian, Vegan, Halal, Kosher, Gluten Intolerant, Diabetic, and Child meals can typically be pre-ordered 24–48 hours before departure via Manage My Booking.',
  faqs = [],
}) {
  return {
    slug,
    name,
    region,
    cateringType,
    currency,
    mealDealText,
    mealDealNum,
    coffeeText,
    coffeeNum,
    ukAirports,
    lastVerified: LAST_VERIFIED,
    summary,
    policyNote,
    cabins,
    tables,
    specialMeals,
    faqs:
      faqs.length > 0
        ? faqs
        : [
            {
              question: `Is food and drink free on ${name} flights from the UK?`,
              answer:
                cateringType === 'Complimentary'
                  ? `Yes — ${name} includes complimentary meals, snacks, and drinks across all cabins on flights from the UK.`
                  : cateringType === 'Hybrid'
                    ? `${name} operates a hybrid catering model: check the cabin & route breakdown above for what is included vs. paid on board.`
                    : `No — ${name} operates a Buy-on-Board café menu in Economy where food and drinks are purchased by card or contactless.`,
            },
            {
              question: `Can I pre-order vegetarian, vegan, or Halal meals on ${name}?`,
              answer: specialMeals,
            },
            {
              question: `Which UK airports does ${name} fly from?`,
              answer: `${name} operates flights from major UK hubs including ${ukAirports
                .map((s) => s.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))
                .join(', ')}. Compare terminal dining prices before boarding using our UK airport guides below.`,
            },
          ],
  };
}

const airlines = [
  // =========================================================================
  // 1. BRITISH AIRWAYS (Parent Hub + Short-Haul & Long-Haul Child Pages)
  // =========================================================================
  {
    slug: 'british-airways',
    name: 'British Airways',
    region: 'uk-flagship',
    cateringType: 'Hybrid',
    currency: 'GBP (£) or Avios',
    mealDealText: 'High Life Café (£5.50+)',
    mealDealNum: 5.5,
    coffeeText: 'Grind Coffee (Paid / Free LH)',
    coffeeNum: null,
    ukAirports: ['heathrow', 'gatwick', 'london-city', 'edinburgh', 'manchester'],
    lastVerified: LAST_VERIFIED,
    isParentHub: true,
    summary:
      'British Airways splits its in-flight catering cleanly between Short-Haul (Euro Traveller complimentary water & snack plus paid High Life Café, or full Club Europe dining) and Long-Haul (complimentary multi-course meals and full bar across all four cabins).',
    routeExceptions: [
      'Amman, Cairo & Tel Aviv (Euro Traveller): Light bite, snacks, and bar service included (no High Life Café).',
      'Dublin flights operated by Emerald Airlines: No complimentary water or snack included.',
    ],
    specialMeals:
      'Available to pre-order: Vegetarian, Vegan, Hindu/Asian Veg, Halal, Jain, Kosher, Child (ages 2–12), Diabetic, Gluten Intolerant, Low Calorie/Fat/Salt/Lactose. Kosher meals require at least 48 hours\' notice from Gatwick and selected airports. Baby meals cannot be pre-ordered, though long-haul flights carry a small emergency stock.',
    children: [
      {
        slug: 'short-haul',
        name: 'British Airways Short-Haul (High Life Café)',
        shortName: 'Short-Haul',
        cateringType: 'Hybrid',
        cardSummary:
          'Euro Traveller includes a complimentary bottle of water and light snack; everything else is purchased via the High Life Café (card or Avios). Club Europe (Business) includes a full complimentary meal and bar service.',
        summary:
          'On UK and European Euro Traveller flights, British Airways provides a complimentary bottle of water and a light snack alongside its paid High Life Café (payable by card, contactless, or Avios). Club Europe passengers receive a complimentary breakfast, lunch, afternoon tea, or dinner with full bar service.',
        policyNote:
          'Payment: Card/contactless or Avios (British Airways Club members). Tom Kerridge items and certain favourites are pre-order online only, and onboard stock can sell out. Grind Coffee is featured on board — pre-ordering online unlocks the widest selection and exclusive offers before departure.',
        tables: [
          {
            title: 'High Life Café Sample Prices & Avios (2026)',
            headers: ['Item', 'Price (GBP)', 'Avios', 'Notes'],
            rows: [
              ["Jason's Cheddar Ploughman's Roll", '£5.50', '985', 'Sourdough / bakery range (V)'],
              ["Jason's Sourdough Boxing Day Toastie", '£6.50', '1,165', 'Seasonal festive item'],
              ['The Jolly Hog Pigs in Blanket Roll', '£6.50', '1,165', 'Seasonal festive item'],
              ["Pullin's Sticky Toffee Muffin (100g)", '£3.20', '575', 'Sweet treat (V)'],
              ['Crosta & Mollica Panettone (100g)', '£3.50', '625', 'Seasonal sweet (V)'],
              ["Smirnoff Vodka / Jack Daniel's (50ml)", '£6.50', '1,165', 'Spirits'],
              ["Tanqueray / Tarquin's Gin / Johnnie Walker Red / Duppy Share Rum (50ml)", '£7.00', '1,250', 'Premium spirits'],
              ['MOTH Negroni (125ml)', '£7.00', '1,250', 'Cocktail can'],
              ['Della Vite Hugo Spritz (200ml, 10% ABV)', '£7.00', '1,250', 'Sparkling cocktail can'],
              ['Sipsmith London Sloe Gin (50ml)', '£7.00', '1,250', 'Seasonal spirit'],
            ],
          },
        ],
        faqs: [
          {
            question: 'Do you get free food on British Airways short-haul flights?',
            answer:
              'Euro Traveller (Economy) passengers receive a complimentary bottle of water and a light snack (except on Emerald Airlines-operated Dublin flights). Anything more substantial is bought via the High Life Café. Club Europe (Business) includes a full complimentary meal and bar service.',
          },
          {
            question: 'Can you pay with Avios on British Airways High Life Café?',
            answer:
              'Yes — British Airways Club members can pay using Avios (e.g., 985 Avios for a £5.50 Ploughman\'s Roll or 1,250 Avios for £7.00 premium spirits/cocktails) or by contactless/card.',
          },
          {
            question: 'Can you pre-order Tom Kerridge meals on British Airways?',
            answer:
              'Yes — Tom Kerridge items and several popular hot dishes are available via online pre-order only before departure, guaranteeing stock before you board.',
          },
        ],
      },
      {
        slug: 'long-haul',
        name: 'British Airways Long-Haul Dining',
        shortName: 'Long-Haul',
        cateringType: 'Complimentary',
        cardSummary:
          'Complimentary meals, snacks, and full bar service included across all four cabins (World Traveller, World Traveller Plus, Club World, First).',
        summary:
          'Every British Airways long-haul cabin includes complimentary multi-course meals, mid-flight snacks, and a full bar service — scaling from World Traveller galley snacks to First\'s à la carte Dine Anytime menu.',
        policyNote:
          'Special meals (Vegetarian, Vegan, Hindu/Asian Veg, Halal, Jain, Kosher, Child ages 2–12, Diabetic, Gluten Intolerant, Low Calorie/Fat/Salt/Lactose) can be pre-ordered via Manage My Booking. Kosher meals require at least 48 hours\' notice from Gatwick and selected airports.',
        cabins: [
          {
            cabin: 'World Traveller (Economy)',
            included:
              'Starter, main, and dessert; complimentary hot, cold, and alcoholic drinks; mid-flight self-serve snacks (e.g., pretzels, biscuits/popcorn in galley); second meal on longer flights (e.g., hot wrap box before landing).',
          },
          {
            cabin: 'World Traveller Plus (Premium Economy)',
            included:
              'Welcome glass of sparkling wine; two meals with starter, main, and dessert; complimentary snacks and drinks delivered to your seat.',
          },
          {
            cabin: 'Club World (Business)',
            included:
              'Starter, choice of main, dessert, and cheese; snacks and full bar service; signature afternoon tea on selected routes; late departures (after 21:00) offer a faster "Goodnight Service" option.',
          },
          {
            cabin: 'First',
            included:
              'À la carte Dine Anytime menu (order when you like) using British ingredients, plus Champagne, wines, spirits, cocktails, and mocktails.',
          },
        ],
        faqs: [
          {
            question: 'Are alcoholic drinks free on British Airways long-haul flights?',
            answer:
              'Yes — beer, wine, spirits, and soft drinks are complimentary across all four cabins on British Airways long-haul flights, including World Traveller (Economy).',
          },
          {
            question: 'What is British Airways Goodnight Service in Club World?',
            answer:
              'On late-night Club World departures (after 21:00), passengers can opt for a faster Goodnight Service designed to maximise sleep time rather than a full multi-course dinner.',
          },
          {
            question: 'Can you pre-order baby food on British Airways?',
            answer:
              'No — baby meals cannot be pre-ordered, though BA long-haul flights carry a small emergency stock. Child meals (ages 2–12) can be pre-ordered online.',
          },
        ],
      },
    ],
    faqs: [
      {
        question: 'Does British Airways include free food on all flights?',
        answer:
          'Long-haul flights include complimentary meals and full bar service in all four cabins. Short-haul Euro Traveller includes free water and a light snack, with hot food, sandwiches, and bar drinks sold via the High Life Café (Club Europe includes a full complimentary meal and bar).',
      },
      {
        question: 'Which Heathrow terminal does British Airways fly from?',
        answer:
          'Most British Airways flights depart from Heathrow Terminal 5, with selected routes operating from Heathrow Terminal 3 and London Gatwick. Check our Heathrow T5 and Gatwick dining guides before boarding.',
      },
    ],
  },

  // =========================================================================
  // 2. EASYJET
  // =========================================================================
  {
    slug: 'easyjet',
    name: 'easyJet',
    region: 'uk-short-haul',
    cateringType: 'Buy-on-Board',
    currency: 'GBP (£) on UK flights',
    mealDealText: '£9.75 (Main + Drink + Snack)',
    mealDealNum: 9.75,
    coffeeText: '£3.85–£3.95 (Costa)',
    coffeeNum: 3.85,
    ukAirports: ['gatwick', 'luton', 'manchester', 'bristol', 'edinburgh', 'glasgow', 'belfast-international', 'liverpool', 'birmingham'],
    lastVerified: LAST_VERIFIED,
    summary:
      'easyJet operates a cashless Buy-on-Board café priced in GBP (£) on UK flights, featuring a £9.75 Meal Deal, £7.95 hot Big Meals, £5.75 toasties/wraps, Costa Coffee from £3.85, and a 50p reusable-cup discount.',
    policyNote:
      'Currency Note: UK flights are priced in GBP (£); Europe/Swiss flights use matching numerical figures in EUR (€) / CHF (e.g., £7.95 UK hot meals ≈ €8.95 / CHF 8.95 on European flights). Eco Discount: 50p off any hot drink when using a reusable cup.',
    tables: [
      {
        title: 'UK Hot Meals, Light Bites & Breakfast',
        headers: ['Item', 'Price (GBP)', 'Dietary / Notes'],
        rows: [
          ['Meal Deal (Main + Drink + Snack)', '£9.75', 'Standard onboard bundle'],
          ['Picky Tea / Tapas Box + Drink', '£8.50', "Standalone box £6.50 (e.g., Ploughman's Snack Box V)"],
          ['Thai Green Chicken Curry with Jasmine Rice', '£7.95', 'Big Meal (GF)'],
          ['Beef Lasagne', '£7.95', 'Big Meal'],
          ['Penne Pomodoro', '£7.95', 'Big Meal (V, VE)'],
          ['Sourdough Bacon Roll', '£5.75', 'Light Bite / All-Day Breakfast'],
          ['Ham & Cheddar Cheese Toastie', '£5.75', 'Light Bite'],
          ['Cheese & Tomato Toastie', '£5.75', 'Light Bite (V)'],
          ['Chicken Caesar Wrap', '£5.75', 'Light Bite'],
          ['Mozzarella, Tomato & Pesto Ciabatta / Focaccia', '£5.75', 'Light Bite (V)'],
          ['Mediterranean Tuna Salad Sandwich', '£5.75', 'Light Bite'],
          ['All Day Breakfast Box', '£5.50', 'Lemon cake bite, fruit bar, muesli yoghurt (V)'],
          ["Itsu Chick'n Ramen Pot", '£4.50', 'Instant noodles (V, VE, GF)'],
          ['Chopstix Salt & Pepper Noodle Pot', '£4.50', 'Instant noodles (VE)'],
          ['Blueberry Muffin', '£3.95', 'Sweet snack (V)'],
          ["Wolfy's Protein Porridge with Strawberry Jam", '£3.75', 'Breakfast pot (V)'],
        ],
      },
      {
        title: 'Drinks & Alcohol (UK Flights)',
        headers: ['Item', 'Price (GBP)', 'Notes / Deal'],
        rows: [
          ['Costa Coffee: Americano / Decaf', '£3.85', '50p off with reusable cup'],
          ['Costa Coffee: Cappuccino / Latte / Salted Caramel Latte', '£3.95', 'Oat milk available; Baileys upgrade £8.50 total'],
          ['Galaxy Hot Chocolate', '£3.95', 'Baileys upgrade £8.50 total'],
          ['Twinings Tea (Breakfast, Earl Grey, Decaf, Peppermint)', '£3.50', '50p off with reusable cup'],
          ['Harrogate Water (500ml, Still/Sparkling)', '£2.85', 'Cold drink'],
          ['Coca-Cola / Diet Coke / Sprite Zero / Fanta Zero (330ml)', '£2.85', 'Cold drink'],
          ['Fever-Tree Light Ginger Ale / Med Tonic (150ml)', '£2.30', 'Mixer'],
          ['Beer / Cider (330ml: Heineken, Birra Moretti, Old Mout)', '£5.85', '2 for £10.00 deal'],
          ['Cocktails (e.g., Aperol Spritz)', '£6.75', 'Buy one, get second for £5.00 (mix & match)'],
        ],
      },
    ],
    faqs: [
      {
        question: 'How much is the easyJet Meal Deal in 2026?',
        answer: 'The standard easyJet Meal Deal costs £9.75 on UK flights and includes a main (toastie, sandwich, wrap, or light bite), a drink, and a snack.',
      },
      {
        question: 'Does easyJet offer a reusable cup discount?',
        answer: 'Yes — easyJet gives 50p off any Costa Coffee, Twinings Tea, or Galaxy Hot Chocolate when you bring your own reusable cup.',
      },
      {
        question: 'Are there vegan options on easyJet?',
        answer: 'Yes — easyJet carries vegan options including Penne Pomodoro (£7.95), Itsu Chick\'n Ramen Pot (£4.50), Chopstix Salt & Pepper Noodle Pot (£4.50), and oat milk for Costa lattes. Always check packaging with cabin crew for allergens.',
      },
    ],
  },

  // =========================================================================
  // 3. RYANAIR
  // =========================================================================
  {
    slug: 'ryanair',
    name: 'Ryanair',
    region: 'uk-short-haul',
    cateringType: 'Buy-on-Board',
    currency: 'EUR (€) on board',
    mealDealText: '€12.50 Standard / €14.00 Hot',
    mealDealNum: 10.6,
    coffeeText: '€4.00 (Lavazza)',
    coffeeNum: 3.4,
    ukAirports: ['stansted', 'manchester', 'luton', 'liverpool', 'edinburgh', 'birmingham', 'bristol', 'east-midlands', 'newcastle', 'leeds-bradford'],
    lastVerified: LAST_VERIFIED,
    summary:
      'Ryanair operates its cashless Getaway Café priced in EUR (€) on board, with a €12.50 Standard Meal Deal (panini/sandwich + drink + snack), €14.00 Hot Meal Deal, €4.00 Lavazza coffee, and select duty-free 1L spirit offers.',
    policyNote:
      'Currency Note: Priced in EUR (€) on board; card and contactless payment accepted (paying in EUR on a fee-free UK card avoids dynamic currency conversion markups).',
    tables: [
      {
        title: 'Ryanair Getaway Café Confirmed 2026 Anchors & Prices (EUR)',
        headers: ['Item / Deal', 'Price (EUR)', 'Notes'],
        rows: [
          ['Standard Meal Deal', '€12.50', 'Panini/sandwich (e.g., Three-Cheese Toastie, Ham & Cheese Panini) + drink + snack'],
          ['Hot Meal Deal', '€14.00', 'Hot meal + drink + snack'],
          ['Lavazza Coffee', '€4.00', 'Hot coffee'],
          ['Coca-Cola (330ml)', '€3.80', 'Cold soft drink'],
          ['Pringles (40g)', '€3.50', 'Savoury snack'],
          ['Duty-Free 1L Spirits (Bombay Sapphire / Jameson)', '€24.00', 'Select UK–EU routes (1L bottle)'],
          ['Duty-Free 1L Select Spirits', '€18.00', 'Select UK–EU routes (1L bottle)'],
        ],
      },
    ],
    faqs: [
      {
        question: 'How much is the Ryanair Meal Deal in 2026?',
        answer: 'Ryanair\'s Getaway Café Standard Meal Deal is €12.50 (panini or sandwich + drink + snack), and the Hot Meal Deal is €14.00.',
      },
      {
        question: 'Does Ryanair take GBP or EUR on UK flights?',
        answer: 'Ryanair prices its Getaway Café menu in EUR (€) and accepts card and contactless payment on board.',
      },
      {
        question: 'Can you bring your own food on Ryanair?',
        answer: 'Yes — passengers may bring cold food and non-alcoholic drinks purchased after airport security on board, though hot drinks and personal alcohol cannot be consumed on the aircraft.',
      },
    ],
  },

  // =========================================================================
  // 4. JET2
  // =========================================================================
  {
    slug: 'jet2',
    name: 'Jet2',
    region: 'uk-short-haul',
    cateringType: 'Buy-on-Board',
    currency: 'GBP (£)',
    mealDealText: '£11.00 Standard / £8.00 Breakfast',
    mealDealNum: 11.0,
    coffeeText: '£3.70 (Costa)',
    coffeeNum: 3.7,
    ukAirports: ['manchester', 'birmingham', 'leeds-bradford', 'stansted', 'east-midlands', 'newcastle', 'edinburgh', 'glasgow', 'bristol', 'liverpool', 'belfast-international'],
    lastVerified: LAST_VERIFIED,
    summary:
      'Jet2 operates its cashless Jet2café Buy-on-Board menu (plus pre-order hot meals up to 48 hours before flights over 2 hrs 25 mins), featuring an £11.00 4-item Meal Deal, £8.00 Breakfast Meal Deal, £7.00 light hot meals, and £3.70 Costa Coffee.',
    policyNote:
      'Payment: Card or contactless only. Flights to and from Belfast carry a separate menu. Pre-order hot meals are available up to 48 hours before flights over 2 hrs 25 mins. Menu edition: Nov–Dec 2026 (seasonal items rotate).',
    tables: [
      {
        title: 'Jet2café Meal Deals',
        headers: ['Deal', 'What You Get', 'Price'],
        rows: [
          ['Standard Meal Deal', 'Sandwich, toastie, pizza twist or light meal + Pringles + sweet treat + hot or soft drink', '£11.00'],
          ['Alcohol Upgrade', 'Swap the meal deal drink for any beer, wine, or prosecco (excludes champagne)', '+£2.50'],
          ['Breakfast Meal Deal', 'Hot bacon baguette + any hot drink', '£8.00'],
          ['Hot Drink & Croissant', 'Any hot drink + croissant', '£4.50'],
          ['Sweet Treat + Hot Drink', 'Half-price sweet treat with any hot drink', '50% off sweet'],
          ['2 Share Bags', 'Any 2 share bags (£3.95 each)', '£6.50'],
          ['2 Beers, Ciders or Standard Spirits', 'Mix & match 2 (3 beers/ciders: £15.50)', '£11.00'],
          ['2 Wines, Fizz, Cocktails or Premium Spirits', 'Mix & match 2', '£13.00'],
        ],
      },
      {
        title: 'Sandwiches, Hot Snacks & Light Meals',
        headers: ['Item', 'Price', 'Notes'],
        rows: [
          ['Chicken Tikka Masala with White Rice', '£7.00', 'Light hot meal (different to pre-order version)'],
          ['Penne Arrabbiata', '£7.00', 'Light hot meal (V)'],
          ["Ploughman's Snack Box", '£6.50', 'Crackers, soft cheddar, herb cheese, Branston Pickle, pickled onions (V)'],
          ['Spanish Tapas Snack Box', '£6.50', 'Crackers, Serrano jamón, olives, sobrasada paste'],
          ['Margherita Pizza Twist', '£5.85', 'Tomato & mozzarella (V)'],
          ['Ham & Cheese Toastie', '£5.60', 'Ham hock & mature cheddar on sourdough'],
          ['Hot Bacon Baguette', '£5.60', 'Bacon medallions, ketchup or brown sauce'],
          ['Afternoon Tea Snack Box', '£5.50', 'Sultana scone, jam, cream, shortbread finger (V)'],
          ["Kids' Snack Box", '£5.50', 'Mini Cheddars, Jammie Dodgers, Freddo, raisins, fruit gummies + pencils'],
          ['Tuna Crunch Roll', '£5.40', 'On tiger bread'],
          ['Chicken & Bacon Roll', '£5.40', 'On tiger bread'],
          ["Cheese Ploughman's Roll", '£5.40', 'Mature cheddar & Branston Pickle on tiger bread (V)'],
        ],
      },
      {
        title: 'Drinks & Snacks',
        headers: ['Item', 'Price', 'Notes'],
        rows: [
          ['Pot Noodle (Chicken & Mushroom)', '£3.95', 'Instant pot'],
          ['Share Bags', '£3.95', 'Haribo Starmix, Maltesers, Cadbury Nibbly Fingers, Dairy Milk Buttons/Biscoff'],
          ['Costa Coffee', '£3.70', 'Americano, decaf, latte, cappuccino, salted caramel / seasonal lattes'],
          ['Cadbury Hot Chocolate', '£3.70', 'Hot drink'],
          ['Yorkshire Tea / Taylors Peppermint', '£3.60', 'Regular or decaf'],
          ['Heinz Cream of Tomato Cup Soup', '£3.50', 'Hot cup soup (V)'],
          ['Chocolate Croissant', '£3.00', 'Bakery (V)'],
          ['Soft Drinks (330ml)', '£2.90', 'Coca-Cola, Diet Coke, Coke Zero, Irn-Bru, Fanta Zero, Sprite Zero, San Pellegrino'],
          ['Tropicana Juice (250ml)', '£2.90', 'Apple or smooth orange'],
          ['Pringles (Small)', '£2.85', 'Original, sour cream & onion, salt & vinegar'],
          ['Mini Cheddars', '£2.40', 'Savoury snack (V)'],
          ["Fruit Shoot (200ml) / Fever-Tree (150ml)", '£2.30', "Mixer / kids' drink"],
          ['Sweet Treats', '£2.20', "Twix, Twirl, KitKat, Squashies, Walker's Shortbread, Fox's Rounds"],
          ['Harrogate Still Water (330ml)', '£2.15', 'Cold drink'],
        ],
      },
    ],
    faqs: [
      {
        question: 'What is included in the Jet2 £11 Meal Deal?',
        answer: 'The £11.00 Jet2café Standard Meal Deal includes 4 items: a sandwich, toastie, pizza twist or light meal + Pringles + a sweet treat + a hot or soft drink. You can upgrade the drink to beer, wine, or prosecco for +£2.50.',
      },
      {
        question: 'Can you pre-order hot meals on Jet2?',
        answer: 'Yes — Jet2 allows passengers on flights over 2 hours 25 minutes to pre-order hot in-flight meals up to 48 hours before departure.',
      },
      {
        question: 'How much is a beer or wine on Jet2?',
        answer: 'Jet2 offers 2 beers, ciders, or standard spirits for £11.00 (or 3 beers/ciders for £15.50), and 2 wines, fizz, cocktails, or premium spirits for £13.00.',
      },
    ],
  },

  // =========================================================================
  // 5. TUI AIRWAYS
  // =========================================================================
  {
    slug: 'tui',
    name: 'TUI Airways',
    region: 'uk-short-haul',
    cateringType: 'Hybrid',
    currency: 'GBP (£)',
    mealDealText: '£9.50 Short-Haul / Free Long-Haul',
    mealDealNum: 9.5,
    coffeeText: 'In £9.50 Deal (Paddy & Scott\'s)',
    coffeeNum: null,
    ukAirports: ['gatwick', 'manchester', 'birmingham', 'bristol', 'east-midlands', 'newcastle', 'glasgow', 'stansted', 'cardiff'],
    lastVerified: LAST_VERIFIED,
    summary:
      'TUI Airways operates a cashless Hybrid model: buy-on-board Café menu (£9.50 Meal Deal) on short- and mid-haul flights under 7 hours, and complimentary meals, soft drinks, and one free beer or wine on long-haul flights over 7 hours (policy updated 1 Nov 2026).',
    policyNote:
      'Cashless (card only — no mobile payments on flights over 7 hours). Short-/Mid-Haul (<7h): Buy-on-board Café + pre-order hot meals (>3.5h, book up to 3 days ahead via MyTUI). Long-Haul (>7h): Economy gets a complimentary main meal, pre-landing snack, free soft/hot drinks, and (from 1 Nov 2026) ONE complimentary beer or wine with the hot meal (additional alcohol is paid). Premium cabin retains complimentary alcohol throughout.',
    tables: [
      {
        title: 'Short-Haul Café Menu & Meal Deal',
        headers: ['Item', 'Price', 'Notes'],
        rows: [
          ['Meal Deal (Sandwich / Roll + Snack + Drink)', '£9.50', "Includes Paddy & Scott's coffee, Twinings tea, hot chocolate, or soft drink"],
          ['Gluten-Free Vegan Lasagne', '£8.50', 'Hot main (V, VE, GF)'],
          ['Ham & Cheddar Croque Toastie', '£5.85', 'Sourdough bloomer (in meal deal)'],
          ['Three Cheese Toastie', '£5.85', 'Cheddar, mozzarella, red Leicester & béchamel (V — in meal deal)'],
          ['Vienna Bacon Roll', '£5.85', 'Smoked back & streaky bacon (in meal deal)'],
          ['Chicken Salad & Lemon Pepper Mayo Sandwich', '£5.25', 'Malted bread (in meal deal)'],
          ["Ploughman's Sandwich", '£5.25', 'Farmhouse cheddar, apricot & cider chutney (V — in meal deal)'],
          ['Skinny Fries', '£3.90', 'Hot side (V)'],
        ],
      },
      {
        title: 'Long-Haul Bar Prices (Effective Winter 2026 / From 1 Nov 2026)',
        headers: ['Drink', 'Size', 'Price'],
        rows: [
          ['Beer / Cider (e.g., Budweiser)', 'Can', '£5.85'],
          ["Smirnoff, Bacardi, Bombay Sapphire, Jack Daniel's, Johnnie Walker Black", '50ml', '£6.50'],
          ['La Vieille Ferme Wine (White, Rosé, Red)', '200ml', '£6.80'],
          ["Grey Goose Vodka / Dead Man's Fingers Spiced Rum", '50ml', '£7.00'],
          ['Mionetto Prosecco', '200ml / 750ml', '£8.60 / £22.50'],
          ['Pommery Champagne', '375ml / 750ml', '£25.00 / £39.50'],
          ['Nyetimber Classic Cuvée', '750ml', '£33.50'],
        ],
      },
    ],
    faqs: [
      {
        question: 'Did TUI change its free alcohol policy on long-haul flights?',
        answer: 'Yes — effective 1 November 2026, TUI long-haul Economy passengers receive one complimentary beer or wine with their hot meal (previously up to three) and must pay for additional alcoholic drinks. Premium cabin continues to receive complimentary alcohol throughout.',
      },
      {
        question: 'How much is the TUI short-haul Meal Deal?',
        answer: 'The TUI short-haul Meal Deal is £9.50 and includes a sandwich, toastie, or roll plus a snack and a hot or soft drink.',
      },
      {
        question: 'Can you use Apple Pay or Google Pay on TUI long-haul flights?',
        answer: 'TUI is cashless (card only) and notes that mobile payments are not accepted on flights over 7 hours — bring a physical debit or credit card.',
      },
    ],
  },

  // =========================================================================
  // 6. WIZZ AIR UK
  // =========================================================================
  {
    slug: 'wizz-air',
    name: 'Wizz Air UK',
    region: 'uk-short-haul',
    cateringType: 'Buy-on-Board',
    currency: 'GBP (£) on UK flights',
    mealDealText: '£9.50 (Sandwich + Drink + Snack)',
    mealDealNum: 9.5,
    coffeeText: '£5.50 (Segafredo + Biscuits)',
    coffeeNum: 5.5,
    ukAirports: ['luton', 'gatwick'],
    lastVerified: LAST_VERIFIED,
    summary:
      'Wizz Air UK operates its WIZZ Café Buy-on-Board menu priced in GBP (£). Standalone sandwiches (£7.00–£9.00) are among the priciest on UK budget carriers, making the £9.50 Meal Deal or £8.50 baguette combos far better value.',
    policyNote:
      'Payment: Card/contactless accepted. Standalone sandwiches cost £7.00–£9.00, so bundling into the £9.50 Meal Deal (upgrade soft drink to beer/wine +£3 or premium wine +£5) offers much stronger value.',
    tables: [
      {
        title: 'Sandwiches, Meal Deals & Combos (GBP)',
        headers: ['Item / Deal', 'Price', 'Notes'],
        rows: [
          ['Meal Deal (Sandwich + Drink + Snack)', '£9.50', 'Upgrade soft drink to beer/wine (+£3) or premium wine (+£5)'],
          ['Cheese Baguette / Smoked Turkey & Spinach Baguette Deal', '£8.50', 'Combo deal'],
          ['Cheese or Double Meat Croissant Deal', '£9.50', 'Combo deal'],
          ['Roast Beef & Ruccola Deal', '£11.50', 'Combo deal'],
          ['Roast Beef & Ruccola (Standalone)', '£9.00', 'Sandwich'],
          ['Cheese Croissant / Double Meat Croissant (Standalone)', '£7.00', 'Savoury bakery'],
          ['Standalone Sandwiches', '£7.00–£8.50', 'Tapas box excluded from standard meal deal'],
        ],
      },
      {
        title: 'Drinks, Snacks & Bar Deals (GBP)',
        headers: ['Item / Deal', 'Price', 'Notes'],
        rows: [
          ['Premium Wine (Jon Josh Pinot Grigio) + Pringles', '£15.00', 'Save £2.50'],
          ['Wine (Red, Rosé, White) + Tapas Box', '£13.00', 'Save £2.50'],
          ['Bavaria Premium Beer 5.0% (33cl)', '£6.00', 'Collectable beer cup +£1.50'],
          ['2 Soft Drinks', '£5.00', 'Bundle deal'],
          ['2 Savoury Snacks or Juices', '£6.00', "Pringles, Nobby's Nuts, Walkers Baked, Snack a Jacks, Proper Corn"],
          ["Segafredo Coffee + McVitie's Digestives", '£5.50', 'Hot drink combo'],
          ['Brodies Tea + Shortbread', '£4.60', 'Green, peppermint, or breakfast tea'],
          ['Beef Jerky BBQ (45g)', '£4.00', 'Savoury snack'],
          ['Turkey & Cheese Breakfast Pastry (80g)', '£3.50', 'Snack'],
          ["Chocolate / Snack Bars (KitKat, McVitie's, Rice Krispies Sq)", '£2.50', 'Sweet snacks'],
        ],
      },
    ],
    faqs: [
      {
        question: 'How much is the Wizz Air UK Meal Deal?',
        answer: 'The WIZZ Café standard Meal Deal is £9.50 (sandwich + drink + snack), with beer/wine upgrades for +£3.00 or premium wine for +£5.00.',
      },
      {
        question: 'How much is a beer on Wizz Air UK?',
        answer: 'A 33cl Bavaria Premium Beer 5.0% costs £6.00 on Wizz Air UK flights (or +£1.50 for a collectable beer cup).',
      },
    ],
  },

  // =========================================================================
  // 7. AER LINGUS
  // =========================================================================
  {
    slug: 'aer-lingus',
    name: 'Aer Lingus',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'EUR (€) Mainline / GBP (£) Regional',
    mealDealText: '€11.00 Irish Breakfast / Pizza Deal',
    mealDealNum: 9.35,
    coffeeText: '€3.35 (Bewley\'s Tea)',
    coffeeNum: 2.85,
    ukAirports: ['heathrow', 'manchester', 'birmingham', 'belfast-city', 'edinburgh', 'glasgow', 'bristol', 'gatwick'],
    lastVerified: LAST_VERIFIED,
    summary:
      'Aer Lingus operates its Bia Buy-on-Board menu on short-haul flights (priced in EUR € on mainline, GBP £ on Belfast City Regional flights) and complimentary multi-course meals plus bar on transatlantic long-haul routes.',
    policyNote:
      'Priced in EUR (€) on mainline short-haul flights; GBP (£) on Aer Lingus Regional flights (e.g., Belfast City BHD, where snack deals sit around £5.50, Keogh\'s Crisps £2.20, Pringles £2.60). Long-haul flights include complimentary meals and bar.',
    tables: [
      {
        title: 'Bia Short-Haul Sample Prices (EUR)',
        headers: ['Item / Deal', 'Price (EUR)', 'Notes'],
        rows: [
          ['Irish Breakfast + Orange Juice', '€11.00', 'Hot breakfast bundle'],
          ['Milano Pizza + Drink Deal', '€11.00', 'Pizza standalone €8.50'],
          ['Tapas Snack Box', '€7.50', 'GF'],
          ['Festive Toastie', '€7.00', 'Seasonal hot toastie'],
          ["Ham & Cheese Toastie / Chicken & Stuffing / Salt 'n' Chilli Wrap / Med Veggie Focaccia", '€6.50', 'Toasties, wraps & sandwiches (V option)'],
          ['Hot Crispy Bacon Roll', '€6.00', 'Hot roll'],
          ["Kids' Snack Pack", '€6.00', "Children's pack"],
          ['Overnight Oats / Cous Cous Bowl', '€5.00', 'GF'],
          ["Bewley's Tea", '€3.35', 'Hot drink'],
          ['Pringles (45g)', '€3.00', 'Savoury snack'],
          ['Irish Crisps (35g)', '€2.50', 'Savoury snack'],
          ['Heineken (330ml)', '€6.50', 'Beer'],
          ['Two Stacks Irish Whiskey / Dram in a Can / Irish Gin (50ml)', '€8.50', 'Irish spirits'],
          ['Prosecco Rosé (200ml)', '€9.00', 'Sparkling wine'],
        ],
      },
    ],
    faqs: [
      {
        question: 'Is food free on Aer Lingus flights from the UK?',
        answer: 'Short-haul flights between the UK and Ireland use the paid Bia Buy-on-Board menu. Long-haul transatlantic flights include complimentary meals and bar service.',
      },
      {
        question: 'What currency does Aer Lingus Regional use from Belfast City?',
        answer: 'Aer Lingus Regional flights from Belfast City (BHD) price in GBP (£), with snack deals around £5.50, Keogh\'s Crisps £2.20, and Pringles £2.60.',
      },
    ],
  },

  // =========================================================================
  // 8. VUELING
  // =========================================================================
  {
    slug: 'vueling',
    name: 'Vueling',
    region: 'europe-regional',
    cateringType: 'Buy-on-Board',
    currency: 'EUR (€)',
    mealDealText: '€12.50 (Sandwich + Drink + Snack)',
    mealDealNum: 10.6,
    coffeeText: '€3.50 (Oatly Matcha / Drinks)',
    coffeeNum: 2.95,
    ukAirports: ['gatwick', 'heathrow', 'manchester', 'edinburgh', 'birmingham'],
    lastVerified: LAST_VERIFIED,
    summary:
      'Vueling operates a cashless Buy-on-Board café priced in EUR (€) on flights from London Gatwick, Heathrow, and UK regional hubs, with a €12.50 Sandwich & Co. Deal (+€1 for beer) and €8.50 hot Bolognese Ravioli.',
    policyNote: 'Buy-on-Board priced in EUR (€); card/contactless payment accepted.',
    tables: [
      {
        title: 'Vueling 2026 Sample Menu Prices (EUR)',
        headers: ['Item / Deal', 'Price (EUR)', 'Notes'],
        rows: [
          ['Sandwich & Co. Deal (Sandwich + Soft Drink + Snack)', '€12.50', '+€1 to switch to beer'],
          ['Bolognese Ravioli', '€8.50', 'Hot meal'],
          ['Chicken Rice Noodles', '€5.50', 'Hot noodle pot'],
          ['Locally Prepared Carrot Cake (London departures)', '€4.50', 'Bakery (V)'],
          ['Pain au Chocolat / Double Choc Muffin / Oat Bar / GF Pound Cake', '€3.50', 'Bakery & breakfast (V / GF options)'],
          ['Biscoff Cookies', '€3.00', 'Sweet snack (VE)'],
          ['Oatly Matcha / Cacaolat / Soft Drinks (33cl) / Water / Orange Juice', '€3.50', 'Cold & speciality drinks'],
          ['Salted Crisps / Doritos', '€3.00', 'Savoury snacks'],
          ['Coppa Mojito (10cl) / Bombay Sapphire G&T', '€8.00', 'Cocktails & spirits (wine/cava/prosecco also available)'],
        ],
      },
    ],
    faqs: [
      {
        question: 'How much is the Vueling Meal Deal?',
        answer: 'Vueling\'s Sandwich & Co. Deal is €12.50 (sandwich + soft drink + snack), or €13.50 if you switch the soft drink to a beer.',
      },
    ],
  },

  // =========================================================================
  // 9. KLM
  // =========================================================================
  makeStandardCarrier({
    slug: 'klm',
    name: 'KLM',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'EUR (€) / Complimentary LH',
    mealDealText: 'Tailored Free + Paid SH / Free LH',
    coffeeText: 'Complimentary Baseline',
    ukAirports: ['heathrow', 'manchester', 'birmingham', 'edinburgh', 'glasgow', 'newcastle', 'bristol', 'aberdeen', 'cardiff', 'leeds-bradford'],
    summary:
      'From 25 October 2026, KLM replaced its free European Economy cheese sandwiches and free alcohol with a renewed flight-length-tailored service plus new paid onboard items and pre-orderable meals. Long-haul flights remain fully complimentary.',
    policyNote:
      'Major 2026 Policy Update (from 25 Oct 2026): European Economy retains a baseline complimentary offering depending on flight length, alongside new paid onboard items (e.g., salmon & egg wrap, yoghurt with fruit & seeds) and pre-orderable meals (e.g., poke bowl, Caesar salad).',
    cabins: [
      {
        cabin: 'Short-Haul European Economy (From 25 Oct 2026)',
        included:
          'Flight-length-tailored complimentary baseline offering, plus new paid onboard items (salmon & egg wrap, yoghurt with fruit & seeds) and pre-orderable meals (poke bowl, Caesar salad).',
      },
      {
        cabin: 'Long-Haul (World Economy / Premium Comfort / World Business)',
        included:
          'Complimentary multi-course hot meal, mid-flight snacks, second meal before landing, and complimentary bar service.',
      },
    ],
  }),

  // =========================================================================
  // 10. AIR FRANCE
  // =========================================================================
  makeStandardCarrier({
    slug: 'air-france',
    name: 'Air France',
    region: 'europe-regional',
    cateringType: 'Complimentary',
    currency: 'Included',
    ukAirports: ['heathrow', 'manchester', 'birmingham', 'edinburgh', 'newcastle'],
    summary:
      'Air France includes complimentary snacks and hot, soft, and alcoholic drinks even on short-haul UK–Paris flights, and complimentary multi-course hot meals plus champagne in Economy on long-haul routes.',
    cabins: [
      {
        cabin: 'Short-Haul Economy',
        included: 'Complimentary light snack (sandwich or biscuit depending on flight duration) + hot, soft, and alcoholic drinks.',
      },
      {
        cabin: 'Short-Haul Business',
        included: 'Full plated cold meal or breakfast + champagne and full bar service.',
      },
      {
        cabin: 'Long-Haul (All Cabins)',
        included: 'Complimentary hot meal, second meal/breakfast, and full bar (including complimentary champagne in Economy).',
      },
    ],
  }),

  // =========================================================================
  // 11. LUFTHANSA
  // =========================================================================
  makeStandardCarrier({
    slug: 'lufthansa',
    name: 'Lufthansa',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'EUR (€) SH / Free LH',
    mealDealText: 'Onboard Delights (EUR) / Free LH',
    coffeeText: 'Paid SH / Free LH',
    ukAirports: ['heathrow', 'manchester', 'birmingham', 'edinburgh', 'glasgow', 'london-city'],
    summary:
      'Lufthansa provides complimentary water and a small chocolate in European Economy alongside its EUR-priced Onboard Delights café, while Business Class and all long-haul cabins include full complimentary meals and drinks.',
    cabins: [
      {
        cabin: 'Short-Haul Economy',
        included: 'Complimentary bottle of water + small chocolate; paid Onboard Delights menu (EUR-priced salads, sandwiches, pastries, hot drinks, beer & wine).',
      },
      {
        cabin: 'Short-Haul Business',
        included: 'Complimentary cold or hot meal + full bar service.',
      },
      {
        cabin: 'Long-Haul (All Cabins)',
        included: 'Complimentary hot meal, second meal service, snacks, and full bar across all cabins.',
      },
    ],
  }),

  // =========================================================================
  // 12. SWISS
  // =========================================================================
  makeStandardCarrier({
    slug: 'swiss',
    name: 'SWISS',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'CHF SH / Free LH',
    mealDealText: 'SWISS Saveurs (CHF) / Free LH',
    coffeeText: 'Paid SH / Free LH',
    ukAirports: ['heathrow', 'london-city', 'manchester', 'birmingham', 'edinburgh'],
    summary:
      'SWISS offers complimentary water and a SWISS chocolate bar in European Economy with fresh sandwiches, pastries, and drinks available via CHF-priced SWISS Saveurs, while Business and all long-haul cabins include complimentary Swiss-inspired dining.',
    cabins: [
      {
        cabin: 'Short-Haul Economy',
        included: 'Complimentary bottle of water + SWISS chocolate bar; paid SWISS Saveurs café (CHF-priced fresh sandwiches, pastries & drinks).',
      },
      {
        cabin: 'Short-Haul Business',
        included: 'Complimentary meal + full bar service.',
      },
      {
        cabin: 'Long-Haul (All Cabins)',
        included: 'Complimentary Swiss-inspired hot meals, cheese, ice cream/chocolate, and drinks across all cabins.',
      },
    ],
  }),

  // =========================================================================
  // 13. VIRGIN ATLANTIC
  // =========================================================================
  makeStandardCarrier({
    slug: 'virgin-atlantic',
    name: 'Virgin Atlantic',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    currency: 'Included',
    ukAirports: ['heathrow', 'manchester', 'edinburgh'],
    summary:
      'Virgin Atlantic serves complimentary hot meals, Mile High Tea, mid-flight snacks, and full bar service in Economy, scaling up to the Premium Wonderwall of snacks and restaurant-style Upper Class à la carte dining.',
    cabins: [
      {
        cabin: 'Economy (Classic / Delight)',
        included:
          'Choice of two hot mains (e.g., lemon & herb crème fraîche chicken with potatoes, peas & beans; mafaldine pasta in tomato sauce with cheese crumb), dessert & cheese, Mile High Tea, mid-flight pizza on longer flights, plus complimentary beer, wine, spirits, soft drinks, tea & coffee.',
      },
      {
        cabin: 'Premium',
        included:
          'Elevated British classics (e.g., truffle mac & cheese, dill-roasted salmon, herb chicken mini pie), starter, dessert, cheese, afternoon tea, Wonderwall of snacks, and complimentary bar.',
      },
      {
        cabin: 'Upper Class',
        included:
          'Restaurant-style à la carte dining (e.g., truffle & garlic-stuffed chicken, chilli & lime roasted salmon, crispy tofu with XO sauce for vegans, buttermilk chicken burger on pre-order, sticky toffee pudding), champagne, English wines, cocktails, and afternoon tea.',
      },
      {
        cabin: "Kids' Meal (Ages 2–12)",
        included:
          'Breadcrumb chicken, mash, roasted carrots, broccoli, cheese sauce, fruit, and dessert (mixed berry trifle in Economy; Fab-inspired ice lolly in Premium/Upper).',
      },
    ],
  }),

  // =========================================================================
  // 14. EMIRATES
  // =========================================================================
  makeStandardCarrier({
    slug: 'emirates',
    name: 'Emirates',
    region: 'middle-east-africa',
    cateringType: 'Complimentary',
    currency: 'Included (Cakes paid add-on)',
    ukAirports: ['heathrow', 'gatwick', 'stansted', 'manchester', 'birmingham', 'glasgow', 'newcastle', 'edinburgh'],
    summary:
      'Emirates serves 100% Halal complimentary multi-course hot meals and full bar service across all cabins on UK–Dubai flights, plus the iconic A380 Onboard Lounge for Business & First and optional pre-ordered celebration cakes.',
    policyNote:
      'Halal Policy: 100% of onboard food is Halal (Kosher available on request with 48 hours\' notice; no Passover meals). Optional Paid Add-On: Birthday/celebration cake ~$30 USD (48 hrs notice); cake + 20cl Moët & Chandon (ex-Dubai) ~$43 USD.',
    cabins: [
      {
        cabin: 'Economy',
        included:
          'Multi-course complimentary hot meal (e.g., paneer makhani, chicken in sundried tomato pesto) with salad/fruit, crackers & cheese, dessert, plus complimentary juices, soft drinks, beers, wines, and spirits. Two meal services on UK–Dubai flights.',
      },
      {
        cabin: 'Premium Economy',
        included: 'Enhanced multi-course dining on Royal Doulton china, Chandon sparkling wine, and expanded drinks list.',
      },
      {
        cabin: 'Business & First',
        included:
          'Multi-course fine dining (dine-on-demand in First), vintage champagne (Dom Pérignon in First), and A380 Onboard Lounge access.',
      },
    ],
  }),

  // =========================================================================
  // 15. OTHER EUROPEAN & UK REGIONAL CARRIERS (Part 3A)
  // =========================================================================
  makeStandardCarrier({
    slug: 'loganair',
    name: 'Loganair',
    region: 'europe-regional',
    cateringType: 'Complimentary',
    currency: 'Included (Card extra bar)',
    ukAirports: ['edinburgh', 'glasgow', 'aberdeen', 'manchester', 'newcastle', 'heathrow', 'bristol', 'belfast-city'],
    summary:
      'UK regional carrier Loganair includes a complimentary light snack and tea, coffee, or water on most domestic UK routes, with card-only extra bar items carried on select sectors.',
    cabins: [{ cabin: 'Standard Cabin', included: 'Complimentary light snack + tea, coffee, or water on most UK domestic routes.' }],
  }),
  makeStandardCarrier({
    slug: 'aurigny',
    name: 'Aurigny',
    region: 'europe-regional',
    cateringType: 'Buy-on-Board',
    currency: 'GBP (£)',
    mealDealText: 'Modest BoB Café',
    coffeeText: 'Paid on board',
    ukAirports: ['gatwick', 'manchester', 'birmingham', 'bristol', 'east-midlands', 'london-city'],
    summary:
      'Channel Islands carrier Aurigny offers a light snack/hot drink or modest buy-on-board café depending on aircraft type and sector length between Guernsey and UK regional airports.',
    cabins: [{ cabin: 'Economy', included: 'Light snack/hot drink or modest buy-on-board café depending on aircraft and route length.' }],
  }),
  makeStandardCarrier({
    slug: 'norse-atlantic',
    name: 'Norse Atlantic Airways',
    region: 'transatlantic',
    cateringType: 'Hybrid',
    currency: 'GBP (£) / USD ($) BoB',
    mealDealText: 'Pre-Order / BoB in Economy Lite',
    coffeeText: 'Paid in Economy Lite',
    ukAirports: ['gatwick'],
    summary:
      'London Gatwick long-haul low-cost carrier Norse Atlantic operates a hybrid model: Economy Lite and Classic are Buy-on-Board with pre-orderable hot meals, while Economy Plus and Premium include complimentary meals.',
    cabins: [
      { cabin: 'Economy Lite / Classic', included: 'Buy-on-board café & pre-orderable hot meals (book before departure for best choice).' },
      { cabin: 'Economy Plus / Premium', included: 'Complimentary hot meals and included drinks service.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'finnair',
    name: 'Finnair',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'EUR (€) SH / Free LH',
    mealDealText: 'Nordic Kitchen (EUR) / Free LH',
    coffeeText: 'Free Water & Blueberry Juice',
    ukAirports: ['heathrow', 'manchester', 'edinburgh'],
    summary:
      'Finnair serves complimentary water and its signature blueberry juice in European Economy, with all other food and drinks available via the paid Nordic Kitchen café. Long-haul flights include complimentary meals.',
    cabins: [
      { cabin: 'European Economy', included: 'Complimentary water & signature blueberry juice; paid Nordic Kitchen café for sandwiches, hot drinks & alcohol.' },
      { cabin: 'Business & Long-Haul', included: 'Complimentary Nordic-inspired meals and drinks.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'sas',
    name: 'SAS (Scandinavian Airlines)',
    region: 'europe-regional',
    cateringType: 'Hybrid',
    currency: 'EUR (€) / SEK / NOK',
    mealDealText: 'Paid Café SH / Free LH',
    coffeeText: 'Complimentary Tea & Coffee',
    ukAirports: ['heathrow', 'manchester', 'edinburgh', 'aberdeen'],
    summary:
      'SAS includes complimentary tea and coffee in European Economy alongside a paid café menu for food and other drinks, while SAS Plus, Business, and long-haul flights include complimentary meals.',
    cabins: [
      { cabin: 'European Economy', included: 'Complimentary tea & coffee; paid onboard café for wraps, snacks & bar drinks.' },
      { cabin: 'SAS Plus / Business / Long-Haul', included: 'Complimentary meals and drinks.' },
    ],
  }),
  ...[
    ['norwegian', 'Norwegian', ['gatwick', 'manchester', 'edinburgh']],
    ['eurowings', 'Eurowings', ['heathrow', 'manchester', 'birmingham', 'edinburgh', 'newcastle']],
    ['iberia', 'Iberia & Iberia Express', ['heathrow', 'gatwick', 'manchester', 'edinburgh']],
    ['brussels-airlines', 'Brussels Airlines', ['heathrow', 'manchester', 'birmingham', 'edinburgh']],
    ['austrian-airlines', 'Austrian Airlines', ['heathrow', 'manchester', 'edinburgh']],
    ['transavia', 'Transavia', ['gatwick', 'manchester', 'edinburgh']],
    ['airbaltic', 'airBaltic', ['gatwick', 'aberdeen']],
    ['sunexpress', 'SunExpress', ['gatwick', 'luton', 'manchester', 'birmingham', 'edinburgh', 'bristol', 'glasgow', 'newcastle', 'leeds-bradford']],
    ['pegasus', 'Pegasus Airlines', ['stansted', 'manchester', 'birmingham', 'edinburgh', 'bristol']],
    ['icelandair', 'Icelandair', ['heathrow', 'gatwick', 'manchester', 'glasgow', 'edinburgh']],
  ].map(([slug, name, ukAirports]) =>
    makeStandardCarrier({
      slug,
      name,
      region: 'europe-regional',
      cateringType: 'Buy-on-Board',
      currency: 'EUR (€) / Local (Card only)',
      mealDealText: 'Wraps €5.50–€9.50',
      mealDealNum: 7.5,
      coffeeText: '€3.50–€4.50',
      coffeeNum: 3.5,
      ukAirports,
      summary: `${name} operates a card-only short-haul Buy-on-Board café menu in Economy on UK departures, with wraps and sandwiches typically €5.50–€9.50, hot drinks €3.50–€4.50, and beer or wine €5.50–€8.50.`,
      tables: [
        {
          title: `${name} Short-Haul Buy-on-Board Typical Price Guide`,
          headers: ['Category', 'Typical Price (EUR)', 'Notes'],
          rows: [
            ['Wraps, Sandwiches & Hot Toasties', '€5.50–€9.50', 'Card/contactless only'],
            ['Hot Drinks (Coffee / Tea)', '€3.50–€4.50', 'Espresso, Americano, tea'],
            ['Beer & Wine', '€5.50–€8.50', '330ml beer / 187ml wine'],
          ],
        },
      ],
    })
  ),
  ...[
    ['tap-air-portugal', 'TAP Air Portugal', 'Hybrid', ['heathrow', 'gatwick', 'manchester'], 'Hybrid European carrier offering complimentary snacks/drinks on select fares plus paid café options on short-haul UK–Portugal flights, and complimentary meals on long-haul routes.'],
    ['lot-polish-airlines', 'LOT Polish Airlines', 'Hybrid', ['heathrow', 'london-city'], 'Offers complimentary water and a light sweet/savoury snack in European Economy alongside paid café upgrades, plus full complimentary meals on long-haul routes.'],
    ['ita-airways', 'ITA Airways', 'Complimentary', ['heathrow', 'london-city'], 'Full-service Italian carrier serving complimentary snacks and drinks on UK–Italy flights and full Italian meals on long-haul routes.'],
    ['aegean-airlines', 'Aegean Airlines', 'Complimentary', ['heathrow', 'gatwick', 'manchester', 'edinburgh', 'birmingham', 'bristol', 'newcastle'], 'Full-service Greek carrier serving complimentary hot or cold meals and bar drinks even on European Economy flights from the UK.'],
    ['turkish-airlines', 'Turkish Airlines', 'Complimentary', ['heathrow', 'gatwick', 'manchester', 'birmingham', 'edinburgh'], 'Full-service carrier serving full complimentary hot/cold Turkish meals and bar service even on UK–Istanbul European Economy sectors, plus multi-course long-haul dining.'],
  ].map(([slug, name, cateringType, ukAirports, summary]) =>
    makeStandardCarrier({
      slug,
      name,
      region: 'europe-regional',
      cateringType,
      currency: cateringType === 'Complimentary' ? 'Included' : 'EUR (€) / Included',
      ukAirports,
      summary,
      cabins: [
        { cabin: 'Economy', included: summary },
        { cabin: 'Business Class', included: 'Complimentary plated multi-course meal and full bar service.' },
      ],
    })
  ),

  // =========================================================================
  // 16. TRANSATLANTIC FULL-SERVICE CARRIERS (Part 3B)
  // =========================================================================
  makeStandardCarrier({
    slug: 'delta-air-lines',
    name: 'Delta Air Lines',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'edinburgh'],
    summary: 'Delta Air Lines includes a complimentary main meal, second snack/breakfast, and free beer, wine, spirits, and snacks on all UK transatlantic flights.',
    cabins: [
      { cabin: 'Main Cabin (Economy)', included: 'Complimentary main meal, second snack/breakfast, snacks, and complimentary beer, wine & spirits.' },
      { cabin: 'Delta Premium Select & Delta One', included: 'Elevated multi-course dining, pre-order entrée selection, and curated wine/cocktail programme.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'united-airlines',
    name: 'United Airlines',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'edinburgh'],
    summary: 'United Airlines serves a complimentary hot meal, salad, dessert, pre-arrival breakfast or snack, plus complimentary beer and wine in Economy on UK transatlantic routes.',
    cabins: [
      { cabin: 'Economy', included: 'Complimentary main meal, salad, dessert, pre-arrival breakfast/snack, plus free beer & wine.' },
      { cabin: 'United Premium Plus & Polaris Business', included: 'Multi-course dining, sundae cart (Polaris), and full complimentary bar.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'american-airlines',
    name: 'American Airlines',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'edinburgh'],
    summary: 'American Airlines provides a complimentary entrée, salad, dessert, pre-arrival breakfast or snack, and free beer, wine, and spirits in Economy on UK transatlantic flights.',
    cabins: [
      { cabin: 'Main Cabin (Economy)', included: 'Complimentary entrée, salad, dessert, breakfast/snack, and complimentary beer, wine & spirits.' },
      { cabin: 'Premium Economy & Flagship Business/First', included: 'Chef-inspired multi-course dining, pre-order entrées, and full bar.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'jetblue',
    name: 'JetBlue',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'edinburgh'],
    summary: 'JetBlue stands out on London and Edinburgh transatlantic flights with its complimentary build-your-own DIG meal box in Core (Economy) plus free pantry snacks, wine, and beer.',
    cabins: [
      { cabin: 'Core (Economy)', included: 'Complimentary build-your-own DIG meal box (choose 1 main + 2 sides via seatback screen), free self-serve pantry snacks, plus complimentary beer, wine & soft drinks.' },
      { cabin: 'Mint (Business)', included: 'Small-plates restaurant-style menu, artisan cocktails, and gelato.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'air-canada',
    name: 'Air Canada',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'manchester', 'edinburgh'],
    summary: 'Air Canada includes a complimentary hot meal, pre-arrival snack, and full bar service in Economy on UK–Canada transatlantic routes.',
    cabins: [
      { cabin: 'Economy', included: 'Complimentary hot meal, pre-arrival snack, and complimentary beer, wine & spirits.' },
      { cabin: 'Premium Economy & Signature Class', included: 'Multi-course chef-designed dining and full wine/bar service.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'westjet',
    name: 'WestJet',
    region: 'transatlantic',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'edinburgh', 'glasgow'],
    summary: 'WestJet provides a complimentary hot meal, pre-arrival snack, and bar service in Economy on UK–Canada long-haul routes.',
    cabins: [
      { cabin: 'Economy (Long-Haul)', included: 'Complimentary hot meal, pre-arrival snack, and complimentary beverages.' },
      { cabin: 'Premium & Business', included: 'Elevated multi-course dining and full bar service.' },
    ],
  }),

  // =========================================================================
  // 17. MIDDLE EAST & AFRICA CARRIERS (Part 3B)
  // =========================================================================
  makeStandardCarrier({
    slug: 'qatar-airways',
    name: 'Qatar Airways',
    region: 'middle-east-africa',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'manchester', 'birmingham', 'edinburgh'],
    summary: 'Qatar Airways serves full complimentary multi-course meals and bar service in Economy, with dine-on-demand à la carte dining and champagne in Business (Qsuite) and First.',
    cabins: [
      { cabin: 'Economy', included: 'Complimentary multi-course hot meals, snacks, and full bar service (all meals Halal).' },
      { cabin: 'Business (Qsuite) & First', included: 'Dine-on-demand à la carte menu, vintage champagne, and Arabic mezze.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'etihad-airways',
    name: 'Etihad Airways',
    region: 'middle-east-africa',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'manchester'],
    summary: 'Etihad Airways includes complimentary regional multi-course meals and full bar service in Economy, plus expanded dine-on-demand menus in Business and First.',
    cabins: [
      { cabin: 'Economy', included: 'Complimentary regional multi-course hot meals and bar service (all meals Halal).' },
      { cabin: 'Business & First', included: 'Expanded dine-on-demand à la carte dining and full bar.' },
    ],
  }),
  makeStandardCarrier({
    slug: 'saudia',
    name: 'Saudia',
    region: 'middle-east-africa',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'manchester', 'birmingham'],
    summary: 'Saudia is a strictly dry airline (no alcohol served in any cabin), offering complimentary Halal multi-course meals, traditional Arabic coffee, and dates across all classes.',
    policyNote: 'Dry Airline Policy: Strictly no alcohol is served in any cabin on Saudia flights. All food is 100% Halal.',
    cabins: [
      { cabin: 'Guest (Economy)', included: 'Complimentary 100% Halal multi-course hot meals, soft drinks, juices, tea & coffee (strictly no alcohol).' },
      { cabin: 'Business & First', included: 'Traditional Arabic coffee & dates welcome, multi-course Halal dining, and mocktails (strictly no alcohol).' },
    ],
  }),
  ...[
    ['royal-jordanian', 'Royal Jordanian', ['heathrow', 'manchester', 'stansted']],
    ['egyptair', 'EgyptAir', ['heathrow', 'manchester']],
    ['gulf-air', 'Gulf Air', ['heathrow', 'manchester']],
    ['oman-air', 'Oman Air', ['heathrow']],
    ['royal-air-maroc', 'Royal Air Maroc', ['heathrow', 'gatwick', 'manchester']],
    ['ethiopian-airlines', 'Ethiopian Airlines', ['heathrow', 'gatwick', 'manchester']],
    ['kenya-airways', 'Kenya Airways', ['heathrow', 'gatwick']],
  ].map(([slug, name, ukAirports]) =>
    makeStandardCarrier({
      slug,
      name,
      region: 'middle-east-africa',
      cateringType: 'Complimentary',
      ukAirports,
      summary: `${name} includes full complimentary hot meals and beverages in Economy on flights from the UK, with upgraded multi-course dining in Business Class.`,
      cabins: [
        { cabin: 'Economy', included: 'Full complimentary hot meal service, snacks, and beverages.' },
        { cabin: 'Business Class', included: 'Multi-course plated dining and expanded drinks service.' },
      ],
    })
  ),

  // =========================================================================
  // 18. ASIA-PACIFIC & LATIN AMERICA / CARIBBEAN CARRIERS (Part 3B)
  // =========================================================================
  makeStandardCarrier({
    slug: 'singapore-airlines',
    name: 'Singapore Airlines',
    region: 'asia-pacific',
    cateringType: 'Complimentary',
    ukAirports: ['heathrow', 'gatwick', 'manchester'],
    summary: 'Singapore Airlines serves complimentary multi-course dining and Singapore Sling cocktails across all cabins, plus its famous Book the Cook pre-order menu in Premium Economy, Business, and First.',
    cabins: [
      { cabin: 'Economy', included: 'Complimentary multi-course Asian & international hot meals, snacks, and full bar including Singapore Sling cocktails.' },
      { cabin: 'Premium Economy, Business & First', included: 'Famous Book the Cook pre-order fine dining (up to 24 hrs pre-flight), champagne, and full bar.' },
    ],
  }),
  ...[
    ['cathay-pacific', 'Cathay Pacific', ['heathrow', 'manchester']],
    ['ana', 'ANA (All Nippon Airways)', ['heathrow']],
    ['japan-airlines', 'Japan Airlines (JAL)', ['heathrow']],
    ['korean-air', 'Korean Air', ['heathrow']],
    ['thai-airways', 'Thai Airways', ['heathrow']],
    ['malaysia-airlines', 'Malaysia Airlines', ['heathrow']],
    ['eva-air', 'EVA Air', ['heathrow']],
    ['china-airlines', 'China Airlines', ['heathrow']],
    ['air-india', 'Air India', ['heathrow', 'gatwick', 'birmingham']],
    ['qantas', 'Qantas', ['heathrow']],
    ['air-china', 'Air China', ['heathrow', 'gatwick']],
    ['china-eastern', 'China Eastern', ['heathrow', 'gatwick']],
    ['china-southern', 'China Southern', ['heathrow', 'gatwick']],
  ].map(([slug, name, ukAirports]) =>
    makeStandardCarrier({
      slug,
      name,
      region: 'asia-pacific',
      cateringType: 'Complimentary',
      ukAirports,
      summary: `${name} includes full complimentary multi-course hot meals, a second meal or snack service, and complimentary bar service across all cabins on UK long-haul flights${slug === 'qantas' ? ' (including non-stop London–Perth)' : ''}.`,
      cabins: [
        { cabin: 'Economy', included: 'Complimentary multi-course hot meals, second meal/snack service, and full bar service.' },
        { cabin: 'Premium Economy / Business / First', included: 'Multi-course chef-curated regional & Western menus, fine wines, and full bar.' },
      ],
    })
  ),
  ...[
    ['latam-airlines', 'LATAM Airlines', ['heathrow']],
    ['avianca', 'Avianca', ['heathrow']],
    ['aeromexico', 'Aeromexico', ['heathrow']],
    ['caribbean-airlines', 'Caribbean Airlines', ['gatwick']],
  ].map(([slug, name, ukAirports]) =>
    makeStandardCarrier({
      slug,
      name,
      region: 'latin-caribbean',
      cateringType: 'Complimentary',
      ukAirports,
      summary: `${name} serves full complimentary hot meals, snacks, and drinks across all cabins on long-haul flights departing the UK.`,
      cabins: [
        { cabin: 'Economy', included: 'Complimentary hot meals, snacks, and beverages.' },
        { cabin: 'Business / Premium', included: 'Multi-course plated dining and full bar service.' },
      ],
    })
  ),
];

fs.writeFileSync(path.resolve('data/airlines.json'), JSON.stringify(airlines, null, 2) + '\n', 'utf8');
console.log(`✓ Generated data/airlines.json with ${airlines.length} airlines (${airlines.length + 3} total /airlines/ pages incl. hub + BA short/long-haul)`);
