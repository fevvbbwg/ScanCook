export const isPackageUnit = unit => ['팩', '봉', '병', '통'].includes(unit);

export const effectiveUnit = item => isPackageUnit(item.unit) && /^\d+$/.test(String(item.contentAmount || ''))
  && Number(item.contentAmount) > 0 && ['g', 'ml'].includes(item.contentUnit)
  ? item.contentUnit : item.unit;

export const packageFields = (item, quantity) => {
  if (!isPackageUnit(item.unit) || !String(item.contentAmount || '').trim()) return {};
  const amount = Number(item.contentAmount);
  if (!Number.isInteger(amount) || amount < 1 || amount * quantity > 100000
    || !['g', 'ml'].includes(item.contentUnit)) throw new Error('포장지의 내용량을 확인해 1~100000g/ml로 입력해 주세요.');
  return { contentAmount: amount, contentUnit: item.contentUnit };
};
