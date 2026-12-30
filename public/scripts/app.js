(() => {
  // Mobile nav drawer
  const navToggle = document.querySelector('[data-nav-toggle]');
  const mobileDrawer = document.querySelector('[data-mobile-drawer]');
  if (navToggle && mobileDrawer) {
    navToggle.addEventListener('click', () => {
      const open = mobileDrawer.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });
  }

  // Desktop nav dropdown toggle (touch & keyboard friendly)
  document.querySelectorAll('[data-nav-dropdown]').forEach((dd) => {
    const trigger = dd.querySelector('[data-nav-dropdown-trigger]');
    if (!trigger) return;
    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = dd.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', (e) => {
      if (!dd.contains(e.target)) {
        dd.classList.remove('is-open');
        trigger.setAttribute('aria-expanded', 'false');
      }
    });
  });

  // Homepage live autocomplete search (restaurants + cuisines + dishes)
  const searchInput = document.querySelector('[data-hero-search]');
  const searchClear = document.querySelector('[data-hero-clear]');
  const searchDropdown = document.querySelector('[data-hero-dropdown]');
  if (searchInput && searchDropdown) {
    let indexPromise = null;
    let activeIdx = -1;

    const loadIndex = () => {
      if (window.__MF_SEARCH_INDEX__) return Promise.resolve(window.__MF_SEARCH_INDEX__);
      if (!indexPromise) {
        indexPromise = fetch('/search-index.json').then((r) => r.json()).catch(() => null);
      }
      return indexPromise;
    };

    const escapeHtml = (s) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const renderResults = (idx, q) => {
      const term = q.trim().toLowerCase();
      if (!term || !idx) {
        searchDropdown.classList.remove('is-open');
        searchDropdown.innerHTML = '';
        activeIdx = -1;
        return;
      }

      const matchedRestaurants = idx.restaurants
        .filter(
          (r) =>
            r.name.toLowerCase().includes(term) ||
            r.cuisine.toLowerCase().includes(term) ||
            (r.subCuisines || []).some((s) => s.toLowerCase().includes(term))
        )
        .slice(0, 6);

      const matchedCuisines = idx.cuisines
        .filter((c) => c.name.toLowerCase().includes(term))
        .slice(0, 3);

      const matchedDishes = idx.dishes
        .filter((d) => d.name.toLowerCase().includes(term))
        .slice(0, 5);

      let html = '';
      if (matchedRestaurants.length) {
        html += `<div class="search-dropdown__group">Restaurants</div>`;
        html += matchedRestaurants
          .map(
            (r) => `<a class="search-dropdown__item" role="option" href="/restaurants/${r.slug}/">
              <div>
                <div class="search-dropdown__title">${escapeHtml(r.name)}</div>
                <div class="search-dropdown__sub">${escapeHtml(r.cuisine)} · ${r.dishes} dishes · ${escapeHtml(r.typicalSpend)}</div>
              </div>
              <span class="search-dropdown__meta">View menu →</span>
            </a>`
          )
          .join('');
      }
      if (matchedCuisines.length) {
        html += `<div class="search-dropdown__group">Categories &amp; Cuisines</div>`;
        html += matchedCuisines
          .map(
            (c) => `<a class="search-dropdown__item" role="option" href="${c.url || `/cuisines/${c.slug}/`}">
              <div>
                <div class="search-dropdown__title">${escapeHtml(c.name)} Menus</div>
                <div class="search-dropdown__sub">${c.count} UK chains tracked</div>
              </div>
              <span class="search-dropdown__meta">Explore →</span>
            </a>`
          )
          .join('');
      }
      if (matchedDishes.length) {
        html += `<div class="search-dropdown__group">Matching Dishes</div>`;
        html += matchedDishes
          .map(
            (d) => `<a class="search-dropdown__item" role="option" href="/restaurants/${d.slug}/?q=${encodeURIComponent(d.name)}">
              <div>
                <div class="search-dropdown__title">${escapeHtml(d.name)}</div>
                <div class="search-dropdown__sub">${escapeHtml(d.restaurant)}</div>
              </div>
              <span class="search-dropdown__meta">${escapeHtml(d.price || '')}</span>
            </a>`
          )
          .join('');
      }
      if (!html) {
        html = `<div class="search-dropdown__empty">No menus or dishes matched "${escapeHtml(q)}". Try "pizza", "burrito", "Five Guys", or "vegan".</div>`;
      }
      searchDropdown.innerHTML = html;
      searchDropdown.classList.add('is-open');
      activeIdx = -1;
    };

    searchInput.addEventListener('focus', () => {
      loadIndex();
    });

    searchInput.addEventListener('input', async () => {
      const val = searchInput.value;
      if (searchClear) searchClear.classList.toggle('is-visible', val.length > 0);
      const idx = await loadIndex();
      renderResults(idx, val);
    });

    searchInput.addEventListener('keydown', (e) => {
      const items = [...searchDropdown.querySelectorAll('.search-dropdown__item')];
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
      } else if (e.key === 'Enter' && activeIdx >= 0) {
        e.preventDefault();
        items[activeIdx].click();
        return;
      } else if (e.key === 'Escape') {
        searchDropdown.classList.remove('is-open');
        return;
      } else {
        return;
      }
      items.forEach((el, i) => el.classList.toggle('is-selected', i === activeIdx));
      if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
    });

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.classList.remove('is-visible');
        searchDropdown.classList.remove('is-open');
        searchInput.focus();
      });
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.search-box')) {
        searchDropdown.classList.remove('is-open');
      }
    });
  }

  // Homepage quick-filter grid
  const homeFilterRoot = document.querySelector('[data-home-directory]');
  if (homeFilterRoot) {
    const MAX_HOME_CARDS = 12;
    const escHtml = (s) =>
      String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const pills = [...homeFilterRoot.querySelectorAll('[data-filter-cuisine]')];
    const grid = homeFilterRoot.querySelector('[data-home-grid]');
    const countEl = homeFilterRoot.querySelector('[data-filter-count]');
    const moreEl = homeFilterRoot.querySelector('[data-home-more]');
    const totalChains = Number(homeFilterRoot.dataset.totalChains || 0);
    const initialGridHtml = grid ? grid.innerHTML : '';
    let cardsDataPromise = null;

    const loadHomeCards = () => {
      if (!cardsDataPromise) {
        cardsDataPromise = fetch('/home-cards.json')
          .then((res) => (res.ok ? res.json() : []))
          .catch(() => []);
      }
      return cardsDataPromise;
    };

    const renderHomeCard = (r) => {
      const dietBadges = [];
      if (r.veganCount > 0) dietBadges.push(`<span class="badge badge--vg">VG (${r.veganCount})</span>`);
      if (r.gfCount > 0) dietBadges.push(`<span class="badge badge--gf">GF (${r.gfCount})</span>`);
      const avgText = typeof r.avgMainPrice === 'number' ? `£${r.avgMainPrice.toFixed(2)}` : escHtml(r.typicalSpend || '—');
      const kcalText = r.avgCalories ? `${r.avgCalories}` : '—';
      return `<a class="restaurant-card" href="/restaurants/${escHtml(r.slug)}/" data-restaurant-card>
        <div>
          <div class="restaurant-card__top">
            <span class="badge badge--cuisine">${escHtml(r.cuisine)}</span>
            <span class="badge badge--tier">${escHtml(r.priceTier)}</span>
          </div>
          <h3 class="restaurant-card__name">${escHtml(r.name)}</h3>
          <p class="restaurant-card__desc">${escHtml(r.summary)}</p>
        </div>
        <div>
          <div class="restaurant-card__specs">
            <div>
              <div class="spec-cell__label">Dishes</div>
              <div class="spec-cell__val">${r.totalItems || 0}</div>
            </div>
            <div>
              <div class="spec-cell__label">${escHtml(r.priceLabel || 'Avg Main')}</div>
              <div class="spec-cell__val">${avgText}</div>
            </div>
            <div>
              <div class="spec-cell__label">Avg kcal</div>
              <div class="spec-cell__val">${kcalText}</div>
            </div>
          </div>
          <div class="restaurant-card__foot">
            <div class="badges">${dietBadges.join('') || '<span class="badge badge--v">V Options</span>'}</div>
            <span class="restaurant-card__cta">View Menu →</span>
          </div>
        </div>
      </a>`;
    };

    pills.forEach((pill) => {
      pill.addEventListener('click', async () => {
        pills.forEach((p) => p.classList.remove('is-active'));
        pill.classList.add('is-active');
        const filter = pill.dataset.filterCuisine;
        const label = pill.dataset.filterLabel || filter;

        if (filter === 'all') {
          if (grid) grid.innerHTML = initialGridHtml;
          if (countEl) countEl.textContent = `Showing ${MAX_HOME_CARDS} featured of ${totalChains} chains`;
          if (moreEl) moreEl.innerHTML = `<a class="btn btn--outline" href="/restaurants/">Browse all ${totalChains} UK chains →</a>`;
          return;
        }

        const allCards = await loadHomeCards();
        const matches = allCards.filter((r) => {
          if (filter === 'vegan') return r.veganCount >= 10;
          if (filter === 'gf') return r.gfCount >= 10;
          if (filter === 'value') return typeof r.avgMainPrice === 'number' && r.avgMainPrice <= 11.5;
          return r.cuisineSlug === filter;
        });

        const shown = matches.slice(0, MAX_HOME_CARDS);
        if (grid) grid.innerHTML = shown.map(renderHomeCard).join('');
        if (countEl) {
          countEl.textContent =
            matches.length > MAX_HOME_CARDS
              ? `Showing ${shown.length} of ${matches.length} ${label} chains`
              : `Showing ${shown.length} ${label} ${shown.length === 1 ? 'chain' : 'chains'}`;
        }
        if (moreEl) {
          const isSpecial = filter === 'vegan' || filter === 'gf' || filter === 'value';
          const VENUE_SET = new Set(['attractions', 'cinemas', 'venues', 'travel', 'holiday-parks', 'entertainment', 'service-stations', 'meal-deals']);
          const isVenue = VENUE_SET.has(filter);
          const href = isSpecial
            ? filter === 'vegan'
              ? '/restaurants/?diet=vegan'
              : filter === 'gf'
              ? '/restaurants/?diet=gf'
              : '/uk-menu-price-index/'
            : isVenue
            ? `/${encodeURIComponent(filter)}/`
            : `/cuisines/${encodeURIComponent(filter)}/`;
          const ctaText = isSpecial
            ? matches.length > MAX_HOME_CARDS
              ? `View all ${matches.length} ${label} chains →`
              : `Browse full UK directory →`
            : matches.length > MAX_HOME_CARDS
            ? `View all ${matches.length} ${label} chains →`
            : `Compare all ${label} menus side by side →`;
          moreEl.innerHTML = `<a class="btn btn--outline" href="${href}">${escHtml(ctaText)}</a>`;
        }
      });
    });
  }

  // Full Directory (/restaurants/) multi-facet filter + sort
  const dirRoot = document.querySelector('[data-directory-page]');
  if (dirRoot) {
    const qInput = dirRoot.querySelector('[data-dir-search]');
    const cuisineSel = dirRoot.querySelector('[data-dir-cuisine]');
    const dietSel = dirRoot.querySelector('[data-dir-diet]');
    const tierSel = dirRoot.querySelector('[data-dir-tier]');
    const sortSel = dirRoot.querySelector('[data-dir-sort]');
    const grid = dirRoot.querySelector('[data-dir-grid]');
    const countEl = dirRoot.querySelector('[data-dir-count]');
    const cards = [...grid.querySelectorAll('[data-restaurant-card]')];

    const params = new URLSearchParams(window.location.search);
    if (params.get('q') && qInput) qInput.value = params.get('q');
    if (params.get('cuisine') && cuisineSel) cuisineSel.value = params.get('cuisine');
    if (params.get('diet') && dietSel) dietSel.value = params.get('diet');
    if (params.get('tier') && tierSel) tierSel.value = params.get('tier');
    if (params.get('sort') && sortSel) sortSel.value = params.get('sort');

    const applyDirFilters = () => {
      const q = (qInput?.value || '').trim().toLowerCase();
      const cuisine = cuisineSel?.value || 'all';
      const diet = dietSel?.value || 'all';
      const tier = tierSel?.value || 'all';
      const sort = sortSel?.value || 'name';

      const matched = [];
      cards.forEach((c) => {
        const name = (c.dataset.name || '').toLowerCase();
        const tags = (c.dataset.search || '').toLowerCase();
        const okQ = !q || name.includes(q) || tags.includes(q);
        const okC = cuisine === 'all' || c.dataset.cuisine === cuisine;
        const okD =
          diet === 'all' ||
          (diet === 'vegan' && Number(c.dataset.vegan) > 0) ||
          (diet === 'gf' && Number(c.dataset.gf) > 0);
        const okT = tier === 'all' || c.dataset.tier === tier;
        const show = okQ && okC && okD && okT;
        c.style.display = show ? '' : 'none';
        if (show) matched.push(c);
      });

      matched.sort((a, b) => {
        if (sort === 'price-asc') return Number(a.dataset.avg || 99) - Number(b.dataset.avg || 99);
        if (sort === 'price-desc') return Number(b.dataset.avg || 0) - Number(a.dataset.avg || 0);
        if (sort === 'dishes-desc') return Number(b.dataset.dishes || 0) - Number(a.dataset.dishes || 0);
        if (sort === 'vegan-desc') return Number(b.dataset.vegan || 0) - Number(a.dataset.vegan || 0);
        return (a.dataset.name || '').localeCompare(b.dataset.name || '');
      });
      matched.forEach((c) => grid.appendChild(c));
      if (countEl) countEl.textContent = `Showing ${matched.length} of ${cards.length} chains`;
    };

    [qInput, cuisineSel, dietSel, tierSel, sortSel].forEach((el) => {
      if (el) el.addEventListener(el.tagName === 'INPUT' ? 'input' : 'change', applyDirFilters);
    });
    applyDirFilters();
  }

  // Restaurant Menu Page: Live dish search, dietary/cal/price filters, and Meal & Calorie Builder
  const menuRoot = document.querySelector('[data-menu-page]');
  if (menuRoot) {
    const dishSearch = menuRoot.querySelector('[data-dish-search]');
    const filterBtns = [...menuRoot.querySelectorAll('[data-dish-filter]')];
    const dishRows = [...menuRoot.querySelectorAll('[data-dish-row]')];
    const sectionBlocks = [...menuRoot.querySelectorAll('[data-menu-section]')];
    const counterEl = menuRoot.querySelector('[data-dish-count]');

    let activeFilters = new Set();

    const params = new URLSearchParams(window.location.search);
    if (params.get('q') && dishSearch) dishSearch.value = params.get('q');

    const applyMenuFilters = () => {
      const q = (dishSearch?.value || '').trim().toLowerCase();
      let visible = 0;

      dishRows.forEach((row) => {
        const text = (row.dataset.text || '').toLowerCase();
        const diet = (row.dataset.diet || '').split(',').filter(Boolean);
        const kcal = Number(row.dataset.kcal || 0);
        const price = Number(row.dataset.price || 0);

        const okQ = !q || text.includes(q);
        let okF = true;
        for (const f of activeFilters) {
          if (f === 'V' && !(diet.includes('V') || diet.includes('VG'))) okF = false;
          if (f === 'VG' && !diet.includes('VG')) okF = false;
          if (f === 'GF' && !diet.includes('GF')) okF = false;
          if (f === 'under600' && !(kcal > 0 && kcal <= 600)) okF = false;
          if (f === 'under12' && !(price > 0 && price <= 12)) okF = false;
        }
        const show = okQ && okF;
        row.classList.toggle('is-hidden', !show);
        if (show) visible++;
      });

      sectionBlocks.forEach((sec) => {
        const anyVisible = sec.querySelector('[data-dish-row]:not(.is-hidden)');
        sec.style.display = anyVisible ? '' : 'none';
      });

      if (counterEl) counterEl.textContent = `Showing ${visible} of ${dishRows.length} dishes`;
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const f = btn.dataset.dishFilter;
        if (f === 'all') {
          activeFilters.clear();
          filterBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.dishFilter === 'all'));
        } else {
          if (activeFilters.has(f)) activeFilters.delete(f);
          else activeFilters.add(f);
          filterBtns.forEach((b) => {
            if (b.dataset.dishFilter === 'all') {
              b.classList.toggle('is-active', activeFilters.size === 0);
            } else {
              b.classList.toggle('is-active', activeFilters.has(b.dataset.dishFilter));
            }
          });
        }
        applyMenuFilters();
      });
    });

    if (dishSearch) dishSearch.addEventListener('input', applyMenuFilters);
    applyMenuFilters();

    // Meal & Calorie Builder
    const mealListEl = document.querySelector('[data-meal-items]');
    const mealEmptyEl = document.querySelector('[data-meal-empty]');
    const mealTotalsEl = document.querySelector('[data-meal-totals]');
    const mealCostEl = document.querySelector('[data-meal-cost]');
    const mealKcalEl = document.querySelector('[data-meal-kcal]');
    const mealClearBtn = document.querySelector('[data-meal-clear]');
    const meal = new Map();

    const renderMeal = () => {
      if (!mealListEl) return;
      const entries = [...meal.values()];
      if (entries.length === 0) {
        mealEmptyEl.style.display = '';
        mealTotalsEl.style.display = 'none';
        mealClearBtn.style.display = 'none';
        mealListEl.innerHTML = '';
        return;
      }
      mealEmptyEl.style.display = 'none';
      mealTotalsEl.style.display = '';
      mealClearBtn.style.display = '';

      let totalCost = 0;
      let totalKcal = 0;
      mealListEl.innerHTML = entries
        .map((it) => {
          totalCost += it.price * it.qty;
          totalKcal += it.kcal * it.qty;
          return `<div class="meal-builder__item">
            <div>
              <div style="font-weight:600">${it.name}</div>
              <div class="mono" style="font-size:11.5px;opacity:0.75">£${(it.price * it.qty).toFixed(2)}${it.kcal ? ` · ${it.kcal * it.qty} kcal` : ''}</div>
            </div>
            <div class="meal-builder__qty">
              <button type="button" data-meal-dec="${it.id}" aria-label="Decrease quantity">−</button>
              <span class="mono">${it.qty}</span>
              <button type="button" data-meal-inc="${it.id}" aria-label="Increase quantity">+</button>
            </div>
          </div>`;
        })
        .join('');

      mealCostEl.textContent = `£${totalCost.toFixed(2)}`;
      mealKcalEl.textContent = totalKcal > 0 ? `${totalKcal.toLocaleString()} kcal` : '—';

      mealListEl.querySelectorAll('[data-meal-dec]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = meal.get(b.dataset.mealDec);
          if (!item) return;
          item.qty--;
          if (item.qty <= 0) meal.delete(item.id);
          renderMeal();
        });
      });
      mealListEl.querySelectorAll('[data-meal-inc]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = meal.get(b.dataset.mealInc);
          if (!item) return;
          item.qty++;
          renderMeal();
        });
      });
    };

    menuRoot.querySelectorAll('[data-add-dish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.addDish;
        const name = btn.dataset.dishName;
        const price = Number(btn.dataset.dishPrice || 0);
        const kcal = Number(btn.dataset.dishKcal || 0);
        if (meal.has(id)) {
          meal.get(id).qty++;
        } else {
          meal.set(id, { id, name, price, kcal, qty: 1 });
        }
        btn.classList.add('is-added');
        btn.textContent = '✓ Added';
        setTimeout(() => {
          btn.classList.remove('is-added');
          btn.textContent = '+ Meal';
        }, 1200);
        renderMeal();
      });
    });

    if (mealClearBtn) {
      mealClearBtn.addEventListener('click', () => {
        meal.clear();
        renderMeal();
      });
    }
  }

  // Price Index interactive table filter + Budget Calculator
  const indexRoot = document.querySelector('[data-price-index]');
  if (indexRoot) {
    const pills = [...indexRoot.querySelectorAll('[data-idx-cuisine]')];
    const rows = [...indexRoot.querySelectorAll('[data-idx-row]')];
    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pills.forEach((p) => p.classList.remove('is-active'));
        pill.classList.add('is-active');
        const c = pill.dataset.idxCuisine;
        rows.forEach((r) => {
          r.style.display = c === 'all' || r.dataset.cuisine === c ? '' : 'none';
        });
      });
    });

    const dinersEl = indexRoot.querySelector('[data-calc-diners]');
    const chainEl = indexRoot.querySelector('[data-calc-chain]');
    const coursesEl = indexRoot.querySelector('[data-calc-courses]');
    const outTotal = indexRoot.querySelector('[data-calc-total]');
    const outPer = indexRoot.querySelector('[data-calc-per]');
    const outKcal = indexRoot.querySelector('[data-calc-kcal]');

    const updateCalc = () => {
      if (!dinersEl || !chainEl || !coursesEl) return;
      const diners = Number(dinersEl.value || 2);
      const avgMain = Number(chainEl.value || 12);
      const mult = Number(coursesEl.value || 1.35);
      const kcalBase = Number(chainEl.selectedOptions[0]?.dataset.kcal || 650);
      const perPerson = avgMain * mult;
      const total = perPerson * diners;
      const estKcal = Math.round(kcalBase * mult);
      if (outPer) outPer.textContent = `£${perPerson.toFixed(2)}`;
      if (outTotal) outTotal.textContent = `£${total.toFixed(2)}`;
      if (outKcal) outKcal.textContent = `~${estKcal.toLocaleString()} kcal`;
    };
    [dinersEl, chainEl, coursesEl].forEach((el) => {
      if (el) el.addEventListener('input', updateCalc);
      if (el) el.addEventListener('change', updateCalc);
    });
    updateCalc();
  }

  // 5-second menu update / request form (/submit/)
  const submitForm = document.querySelector('[data-submit-form]');
  if (submitForm) {
    const chainInput = submitForm.querySelector('[data-submit-chain]');
    const typeSelect = submitForm.querySelector('[data-submit-type]');
    const detailsInput = submitForm.querySelector('[data-submit-details]');
    const copyBtn = submitForm.querySelector('[data-submit-copy]');
    const statusEl = submitForm.querySelector('[data-submit-status]');
    const params = new URLSearchParams(window.location.search);
    const paramName = params.get('name');
    const paramSlug = params.get('chain');
    if (paramName && chainInput) chainInput.value = paramName;

    const buildReport = () => {
      const chain = (chainInput?.value || '').trim() || 'UK Restaurant';
      const type = typeSelect?.value || 'Price change';
      const details = (detailsInput?.value || '').trim();
      const pageUrl = paramSlug ? `https://menufinder.co.uk/restaurants/${paramSlug}/` : '';
      const subject = `MenuFinder Update: ${chain} (${type})`;
      const lines = [
        `Restaurant: ${chain}`,
        `Update type: ${type}`,
        pageUrl ? `Page: ${pageUrl}` : '',
        details ? `Details: ${details}` : '',
      ].filter(Boolean);
      return { subject, body: lines.join('\n') };
    };

    submitForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const { subject, body } = buildReport();
      window.location.href = `mailto:info@menufinder.co.uk?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      if (statusEl) statusEl.textContent = 'Opening your email app...';
    });

    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const { subject, body } = buildReport();
        const text = `To: info@menufinder.co.uk\nSubject: ${subject}\n\n${body}`;
        try {
          await navigator.clipboard.writeText(text);
          if (statusEl) statusEl.textContent = 'Copied! Paste into any email to info@menufinder.co.uk';
        } catch {
          if (statusEl) statusEl.textContent = 'Email info@menufinder.co.uk with your update.';
        }
      });
    }
  }

  // UK Supermarket Meal Deal Tracker (Calculator + Filter + Sort)
  const mdRoot = document.querySelector('[data-meal-deal-tracker]');
  if (mdRoot) {
    const dataEl = document.getElementById('mf-meal-deal-data');
    let chains = [];
    try {
      chains = JSON.parse(dataEl?.textContent || '[]');
    } catch {
      chains = [];
    }
    const chainMap = new Map(chains.map((c) => [c.slug, c]));

    const chainSel = mdRoot.querySelector('[data-md-chain]');
    const tierSel = mdRoot.querySelector('[data-md-tier]');
    const daysInput = mdRoot.querySelector('[data-md-days]');
    const loyaltyChk = mdRoot.querySelector('[data-md-loyalty]');
    const loyaltyLbl = mdRoot.querySelector('[data-md-loyalty-label]');
    const priceOut = mdRoot.querySelector('[data-md-price]');
    const saveOut = mdRoot.querySelector('[data-md-saving]');
    const saveSub = mdRoot.querySelector('[data-md-saving-sub]');
    const annualOut = mdRoot.querySelector('[data-md-annual]');
    const annualSaveOut = mdRoot.querySelector('[data-md-annual-save]');
    const comboOut = mdRoot.querySelector('[data-md-combo]');
    const linkOut = mdRoot.querySelector('[data-md-link]');

    const updateCalc = () => {
      const c = chainMap.get(chainSel?.value) || chains[0];
      if (!c) return;
      const hasPremium = typeof c.premiumMemberPrice === 'number' && c.premiumMemberPrice !== c.memberPrice;
      const premOpt = tierSel?.querySelector('option[value="premium"]');
      if (premOpt) {
        premOpt.disabled = !hasPremium;
        premOpt.textContent = hasPremium
          ? `Premium Tier (£${c.premiumMemberPrice.toFixed(2)})`
          : 'Premium Tier (N/A)';
        if (!hasPremium && tierSel.value === 'premium') tierSel.value = 'standard';
      }
      if (loyaltyLbl) {
        loyaltyLbl.textContent = c.loyaltyRequiredForBest
          ? `I scan my ${c.loyaltyName} (saves £${(c.nonMemberPrice - c.memberPrice).toFixed(2)})`
          : `${c.loyaltyName} — same price for everyone`;
      }

      const isPrem = tierSel?.value === 'premium' && hasPremium;
      const hasCard = Boolean(loyaltyChk?.checked);
      const price = isPrem
        ? hasCard
          ? c.premiumMemberPrice
          : c.premiumNonMemberPrice
        : hasCard
          ? c.memberPrice
          : c.nonMemberPrice;

      const separateTotal = isPrem ? Math.max(c.maxSeparateTotal + 1.5, price + 3.5) : c.maxSeparateTotal;
      const saving = Math.max(0, +(separateTotal - price).toFixed(2));
      const pct = separateTotal > 0 ? Math.round((saving / separateTotal) * 100) : 0;
      const days = Math.max(1, Math.min(7, Number(daysInput?.value || 5)));
      const lunchesPerYear = days * 46;
      const annualSpend = price * lunchesPerYear;
      const annualSave = saving * lunchesPerYear;

      if (priceOut) priceOut.textContent = `£${price.toFixed(2)}`;
      if (saveOut) saveOut.textContent = `£${saving.toFixed(2)}`;
      if (saveSub) saveSub.textContent = `Max Saving (${pct}% off £${separateTotal.toFixed(2)})`;
      if (annualOut) annualOut.textContent = `£${Math.round(annualSpend).toLocaleString('en-GB')}`;
      if (annualSaveOut) annualSaveOut.textContent = `£${Math.round(annualSave).toLocaleString('en-GB')}`;
      if (comboOut) comboOut.textContent = c.topCombo;
      if (linkOut) {
        linkOut.href = `/restaurants/${c.slug}/`;
        linkOut.textContent = `View Full ${c.name} Breakdown →`;
      }
    };

    [chainSel, tierSel, daysInput, loyaltyChk].forEach((el) => {
      if (el) el.addEventListener('change', updateCalc);
      if (el && el.tagName === 'INPUT') el.addEventListener('input', updateCalc);
    });
    updateCalc();

    // Table filter + sort
    const tbody = mdRoot.querySelector('[data-md-tbody]');
    const filterBtns = [...mdRoot.querySelectorAll('[data-md-filter]')];
    const sortSel = mdRoot.querySelector('[data-md-sort]');
    let activeFilter = 'all';

    const applyTable = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-md-row]')];
      const sortKey = sortSel?.value || 'member';
      rows.sort((a, b) => {
        const av = parseFloat(a.dataset[sortKey] || '99');
        const bv = parseFloat(b.dataset[sortKey] || '99');
        return sortKey === 'saving' ? bv - av : av - bv;
      });
      for (const row of rows) {
        let show = true;
        if (activeFilter === 'under4') show = parseFloat(row.dataset.member || '99') < 4;
        else if (activeFilter === 'nocard') show = row.dataset.nocard === '1';
        else if (activeFilter === 'premium') show = row.dataset.haspremium === '1';
        else if (activeFilter === 'coffee') show = row.dataset.coffee === '1';
        row.style.display = show ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    filterBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.mdFilter || 'all';
        filterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        applyTable();
      });
    });
    if (sortSel) sortSel.addEventListener('change', applyTable);
  }

  // UK Airport Price Index Table (Filter + Sort on /airports/)
  const apRoot = document.querySelector('[data-airport-index]');
  if (apRoot) {
    const tbody = apRoot.querySelector('[data-ap-tbody]');
    const sortSel = apRoot.querySelector('[data-ap-sort]');
    const searchIn = apRoot.querySelector('[data-ap-search]');

    const applyAirports = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-ap-row]')];
      const sortKey = sortSel?.value || 'pint';
      const q = (searchIn?.value || '').trim().toLowerCase();
      rows.sort((a, b) => {
        const av = parseFloat(a.dataset[sortKey] || '99');
        const bv = parseFloat(b.dataset[sortKey] || '99');
        return av - bv;
      });
      for (const row of rows) {
        const hay = (row.dataset.text || '').toLowerCase();
        row.style.display = !q || hay.includes(q) ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    if (sortSel) sortSel.addEventListener('change', applyAirports);
    if (searchIn) searchIn.addEventListener('input', applyAirports);
  }

  // UK Sports & Venues Price Index Table (Filter + Sort on /venues/ & sub-hubs)
  const vnRoot = document.querySelector('[data-venue-index]');
  if (vnRoot) {
    const tbody = vnRoot.querySelector('[data-vn-tbody]');
    const sortSel = vnRoot.querySelector('[data-vn-sort]');
    const searchIn = vnRoot.querySelector('[data-vn-search]');
    const leagueBtns = [...vnRoot.querySelectorAll('[data-vn-league]')];
    let activeLeague = 'all';

    const applyVenues = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-vn-row]')];
      const sortKey = sortSel?.value || 'pint';
      const q = (searchIn?.value || '').trim().toLowerCase();
      rows.sort((a, b) => {
        if (sortKey === 'pint-desc') {
          return parseFloat(b.dataset.pint || '0') - parseFloat(a.dataset.pint || '0');
        }
        const av = parseFloat(a.dataset[sortKey] || '99');
        const bv = parseFloat(b.dataset[sortKey] || '99');
        return av - bv;
      });
      for (const row of rows) {
        const hay = (row.dataset.text || '').toLowerCase();
        const matchQ = !q || hay.includes(q);
        const matchL = activeLeague === 'all' || row.dataset.league === activeLeague;
        row.style.display = matchQ && matchL ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    leagueBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeLeague = btn.dataset.vnLeague || 'all';
        leagueBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        applyVenues();
      });
    });
    if (sortSel) sortSel.addEventListener('change', applyVenues);
    if (searchIn) searchIn.addEventListener('input', applyVenues);
  }

  // UK Train Stations Price Index Table (Filter + Sort on /train-stations/)
  const stRoot = document.querySelector('[data-station-index]');
  if (stRoot) {
    const tbody = stRoot.querySelector('[data-st-tbody]');
    const sortSel = stRoot.querySelector('[data-st-sort]');
    const searchIn = stRoot.querySelector('[data-st-search]');

    const applyStations = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-st-row]')];
      const sortKey = sortSel?.value || 'coffee';
      const q = (searchIn?.value || '').trim().toLowerCase();
      rows.sort((a, b) => {
        const av = parseFloat(a.dataset[sortKey] || '99');
        const bv = parseFloat(b.dataset[sortKey] || '99');
        return av - bv;
      });
      for (const row of rows) {
        const hay = (row.dataset.text || '').toLowerCase();
        row.style.display = !q || hay.includes(q) ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    if (sortSel) sortSel.addEventListener('change', applyStations);
    if (searchIn) searchIn.addEventListener('input', applyStations);
  }

  // UK Airlines In-Flight Price Index Table (Filter + Search + Sort on /airlines/)
  const alRoot = document.querySelector('[data-airline-index]');
  if (alRoot) {
    const tbody = alRoot.querySelector('[data-al-tbody]');
    const sortSel = alRoot.querySelector('[data-al-sort]');
    const searchIn = alRoot.querySelector('[data-al-search]');
    const typeBtns = [...alRoot.querySelectorAll('[data-al-type]')];
    let activeType = 'all';

    const applyAirlines = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-al-row]')];
      const sortKey = sortSel?.value || 'featured';
      const q = (searchIn?.value || '').trim().toLowerCase();
      rows.sort((a, b) => {
        if (sortKey === 'name') {
          return (a.dataset.name || '').localeCompare(b.dataset.name || '');
        }
        if (sortKey === 'featured') {
          return parseInt(a.dataset.order || '999', 10) - parseInt(b.dataset.order || '999', 10);
        }
        const av = parseFloat(a.dataset[sortKey] || '99');
        const bv = parseFloat(b.dataset[sortKey] || '99');
        return av - bv || (a.dataset.name || '').localeCompare(b.dataset.name || '');
      });
      for (const row of rows) {
        const hay = (row.dataset.text || '').toLowerCase();
        const matchQ = !q || hay.includes(q);
        const matchT = activeType === 'all' || row.dataset.type === activeType;
        row.style.display = matchQ && matchT ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    typeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeType = btn.dataset.alType || 'all';
        typeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        applyAirlines();
      });
    });
    if (sortSel) sortSel.addEventListener('change', applyAirlines);
    if (searchIn) searchIn.addEventListener('input', applyAirlines);
  }

  // MenuFinder News Hub (Category filter + search on /news/)
  const newsRoot = document.querySelector('[data-news-index]');
  if (newsRoot) {
    const cards = [...newsRoot.querySelectorAll('[data-news-card]')];
    const catBtns = [...newsRoot.querySelectorAll('[data-news-cat]')];
    const searchIn = newsRoot.querySelector('[data-news-search]');
    let activeCat = 'all';

    const applyNews = () => {
      const q = (searchIn?.value || '').trim().toLowerCase();
      for (const card of cards) {
        const matchCat = activeCat === 'all' || card.dataset.cat === activeCat;
        const matchQ = !q || (card.dataset.text || '').includes(q);
        card.style.display = matchCat && matchQ ? '' : 'none';
      }
    };

    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCat = btn.dataset.newsCat || 'all';
        catBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        applyNews();
      });
    });
    if (searchIn) searchIn.addEventListener('input', applyNews);
  }

  // PR Study: UK Airline Food & Drink Price Index (Zero-Radius Tabs + Catering Filter + Search)
  const prTableRoot = document.querySelector('[data-pr-airline-table]');
  if (prTableRoot) {
    const tbody = prTableRoot.querySelector('[data-pr-tbody]');
    const tabBtns = [...prTableRoot.querySelectorAll('[data-pr-tab]')];
    const catBtns = [...prTableRoot.querySelectorAll('[data-pr-catering]')];
    const searchIn = prTableRoot.querySelector('[data-pr-search]');
    const colCells = [...prTableRoot.querySelectorAll('[data-col]')];
    let activeTab = 'all';
    let activeCatering = 'all';

    const applyPrTable = () => {
      if (!tbody) return;
      const rows = [...tbody.querySelectorAll('[data-pr-row]')];
      const q = (searchIn?.value || '').trim().toLowerCase();

      // Highlight focused column(s) for active zero-radius tab
      colCells.forEach((el) => {
        const col = el.dataset.col;
        el.classList.toggle('is-col-focus', activeTab !== 'all' && col === activeTab);
        el.classList.toggle('is-col-dim', activeTab !== 'all' && col !== activeTab);
      });

      rows.sort((a, b) => {
        if (activeTab === 'all') {
          return parseInt(a.dataset.order || '999', 10) - parseInt(b.dataset.order || '999', 10);
        }
        const av = parseFloat(a.dataset[activeTab] || '99');
        const bv = parseFloat(b.dataset[activeTab] || '99');
        // Sort paid airlines highest-to-lowest when viewing a price tab, with complimentary/missing at bottom
        const aPaid = av > 0 && av < 90;
        const bPaid = bv > 0 && bv < 90;
        if (aPaid && bPaid) return bv - av;
        if (aPaid !== bPaid) return aPaid ? -1 : 1;
        return av - bv || (a.dataset.name || '').localeCompare(b.dataset.name || '');
      });

      for (const row of rows) {
        const matchC = activeCatering === 'all' || row.dataset.catering === activeCatering;
        const matchQ = !q || (row.dataset.name || '').includes(q);
        row.style.display = matchC && matchQ ? '' : 'none';
        tbody.appendChild(row);
      }
    };

    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.prTab || 'all';
        tabBtns.forEach((b) => {
          const isAct = b === btn;
          b.classList.toggle('is-active', isAct);
          b.setAttribute('aria-selected', isAct ? 'true' : 'false');
        });
        applyPrTable();
      });
    });

    catBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCatering = btn.dataset.prCatering || 'all';
        catBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        applyPrTable();
      });
    });

    if (searchIn) searchIn.addEventListener('input', applyPrTable);
  }

  // PR Study: "Buy Before You Fly" Interactive Family Calculator
  const calcRoot = document.querySelector('[data-pr-calc]');
  if (calcRoot) {
    const paxBtns = [...calcRoot.querySelectorAll('[data-calc-pax]')];
    const legBtns = [...calcRoot.querySelectorAll('[data-calc-legs]')];
    const outSuper = calcRoot.querySelector('[data-calc-out="supermarket"]');
    const outAir = calcRoot.querySelector('[data-calc-out="airport"]');
    const outFly = calcRoot.querySelector('[data-calc-out="inflight"]');
    const outSav = calcRoot.querySelector('[data-calc-savings]');
    let pax = 4;
    let legs = 1;

    const updateCalc = () => {
      const mult = pax * legs;
      const superCost = 3.85 * mult;
      const bootsCost = 5.49 * mult;
      const whsCost = 7.99 * mult;
      const flyCost = 11.0 * mult;
      const save = flyCost - superCost;
      const saveReturn = (11.0 - 3.85) * pax * 2;
      if (outSuper) outSuper.textContent = `£${superCost.toFixed(2)}`;
      if (outAir) outAir.textContent = `£${bootsCost.toFixed(2)} – £${whsCost.toFixed(2)}`;
      if (outFly) outFly.textContent = `£${flyCost.toFixed(2)}`;
      if (outSav) {
        const who = pax === 1 ? '1 traveller' : pax === 4 ? 'a family of 4' : `${pax} travellers`;
        const trip = legs === 1 ? 'one-way flight' : 'return trip';
        outSav.innerHTML = `Packing a supermarket meal deal saves <strong>${who}</strong> roughly <strong>£${save.toFixed(2)}</strong> on a ${trip}${legs === 1 ? ` (or <strong>£${saveReturn.toFixed(2)}</strong> return)` : ''} compared with buying onboard.`;
      }
    };

    paxBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        pax = parseInt(btn.dataset.calcPax || '4', 10);
        paxBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        updateCalc();
      });
    });

    legBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        legs = parseInt(btn.dataset.calcLegs || '1', 10);
        legBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        updateCalc();
      });
    });
  }

  // PR Study: Copy Press Citation HTML
  const copyCiteBtn = document.querySelector('[data-copy-citation]');
  if (copyCiteBtn) {
    const statusEl = document.querySelector('[data-copy-status]');
    copyCiteBtn.addEventListener('click', async () => {
      const html = 'Source: <a href="https://menufinder.co.uk/airlines/uk-inflight-food-drink-price-index/">MenuFinder UK Airline Food &amp; Drink Price Index</a>';
      try {
        await navigator.clipboard.writeText(html);
        if (statusEl) statusEl.textContent = '✓ Citation HTML copied to clipboard!';
      } catch {
        if (statusEl) statusEl.textContent = html;
      }
    });
  }
})();
