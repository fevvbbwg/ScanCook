const ALIASES = {
  계란: '달걀',
  배추김치: '김치',
  다진마늘: '마늘',
  냉동새우: '새우',
  방울토마토: '토마토',
  순두부: '두부',
  참치캔: '참치',
};

const COUNT_UNITS = { 마리: '개', 대: '개', 쪽: '개', 줌: '개' };
const SUPPORTED_UNITS = new Set(['개', '팩', '봉', '병', '통', 'g', 'ml']);

export const parseRecipeIngredientDetails = value => String(value || '')
  .split(/[,，\n·]/)
  .map(raw => {
    const optional = /\boptional\b|선택|생략\s*가능/i.test(raw);
    const cleaned = raw.replace(/\[[^\]]*\]/g, '').replace(/\([^)]*\)/g, '').trim();
    const match = cleaned.match(/^(.*?)\s*(\d+(?:\.\d+)?|\d+\/\d+)\s*(kg|ml|큰술|작은술|마리|스푼|개|컵|팩|봉|병|통|쪽|대|줌|g|l|T|t)$/i);
    const rawUnit = match?.[3] || '';
    const unit = rawUnit === 'kg' ? 'g' : rawUnit === 'l' ? 'ml'
      : COUNT_UNITS[rawUnit] || (SUPPORTED_UNITS.has(rawUnit) ? rawUnit : '');
    const quantity = match ? match[2].includes('/')
      ? Number(match[2].split('/')[0]) / Number(match[2].split('/')[1])
      : Number(match[2]) * (['kg', 'l'].includes(rawUnit) ? 1000 : 1) : null;
    const name = (match ? match[1] : cleaned)
      .replace(/\s+(?:약간|적당량|조금|취향껏)$/, '')
      .trim();
    const maximum = ['g', 'ml'].includes(unit) ? 100000 : 99;
    const uncertain = /(?:또는|혹은|\s\/\s|\bor\b)/i.test(name)
      || !unit || !Number.isInteger(quantity) || quantity < 1 || quantity > maximum;
    return { name, quantity: uncertain ? null : quantity, unit: uncertain ? null : unit,
      quantityKnown: !uncertain, optional, raw: raw.trim() };
  })
  .filter(item => item.name);

export const normalizeIngredient = value => {
  const name = String(value || '').replace(/\s/g, '').toLowerCase();
  return ALIASES[name] || name;
};

export const parseRecipeIngredients = value => parseRecipeIngredientDetails(value).map(item => item.name);

export const matchesIngredient = (fridgeName, recipeName) =>
  normalizeIngredient(fridgeName) === normalizeIngredient(recipeName);

export const getRecipeAvailability = (recipe, fridgeItems) => {
  const details = parseRecipeIngredientDetails(recipe?.ckgMtrlCn).filter(item => !item.optional);
  const names = [...new Map(details.map(item => [normalizeIngredient(item.name), item.name])).values()];
  const usable = fridgeItems.filter(item => {
    if (Number(item.quantity) <= 0) return false;
    if (!item.expirationDate) return true;
    const date = new Date(`${item.expirationDate}T23:59:59`);
    return !Number.isNaN(date.getTime()) && date.getTime() >= Date.now();
  });
  const owned = names.filter(name => {
    const needed = details.filter(item => matchesIngredient(item.name, name));
    const stock = usable.filter(item => matchesIngredient(item.name, name));
    if (!stock.length) return false;
    if (needed.some(item => !item.quantityKnown)) return false;
    const units = [...new Set(needed.map(item => item.unit))];
    return units.every(unit => stock.filter(item => item.unit === unit)
      .reduce((sum, item) => sum + Number(item.quantity), 0)
      >= needed.filter(item => item.unit === unit)
        .reduce((sum, item) => sum + item.quantity, 0));
  });
  const uncertain = names.filter(name => !owned.includes(name)
    && usable.some(item => matchesIngredient(item.name, name))
    && (details.some(item => matchesIngredient(item.name, name) && !item.quantityKnown)
      || details.some(item => matchesIngredient(item.name, name)
        && usable.some(stock => matchesIngredient(stock.name, name) && stock.unit !== item.unit))));
  const missing = names.filter(name => !owned.includes(name) && !uncertain.includes(name));
  const expiring = fridgeItems.filter(item => {
    if (!item.expirationDate || !owned.some(name => matchesIngredient(item.name, name))) return false;
    const date = new Date(`${item.expirationDate}T00:00:00`);
    if (Number.isNaN(date.getTime())) return false;
    const days = Math.ceil((date.getTime() - Date.now()) / 86400000);
    return days >= 0 && days <= 3;
  }).map(item => item.name);
  return { owned, missing, uncertain, expiring, hasIngredientList: names.length > 0 };
};
