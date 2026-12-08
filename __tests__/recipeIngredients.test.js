import { getRecipeAvailability, matchesIngredient, parseRecipeIngredientDetails } from '../src/utils/recipeIngredients';

test('재료의 필요량을 읽고 애매한 분량은 확인 대상으로 남긴다', () => {
  const rows = parseRecipeIngredientDetails('양파 2개, 소금 약간, 감자 1/2개, 쌀 1kg');
  expect(rows.map(row => row.name)).toEqual(['양파', '소금', '감자', '쌀']);
  expect(rows[0]).toMatchObject({ quantity: 2, unit: '개', quantityKnown: true });
  expect(rows[1].quantityKnown).toBe(false);
  expect(rows[2].quantityKnown).toBe(false);
  expect(rows[3]).toMatchObject({ quantity: 1000, unit: 'g', quantityKnown: true });
});

test('가공 상태가 다른 쌀과 밥은 자동으로 같은 재료로 취급하지 않는다', () => {
  expect(matchesIngredient('쌀', '밥')).toBe(false);
  expect(matchesIngredient('계란', '달걀')).toBe(true);
});

test('기한이 지난 재료와 수량이 없는 재료는 사용 가능 재고로 세지 않는다', () => {
  const recipe = { ckgMtrlCn: '우유 1팩, 달걀 2개, 양파 1개' };
  const fridge = [
    { name: '우유', quantity: 1, unit: '팩', expirationDate: '2000-01-01' },
    { name: '계란', quantity: 0, unit: '개' },
    { name: '양파', quantity: 1, unit: '개' },
  ];
  const availability = getRecipeAvailability(recipe, fridge);
  expect(availability.owned).toEqual(['양파']);
  expect(availability.missing).toEqual(['우유', '달걀']);
});
