import { getRecipeAvailability } from './recipeIngredients';

describe('recipe availability', () => {
  it('marks an ingredient short when the fridge has less than the recipe needs', () => {
    const state = getRecipeAvailability({ ckgMtrlCn: '달걀 3개' },
      [{ name: '계란', quantity: 1, unit: '개' }]);
    expect(state.owned).toEqual([]);
    expect(state.missing).toEqual(['달걀']);
  });

  it('combines duplicate recipe lines and multiple fridge packages', () => {
    const state = getRecipeAvailability({ ckgMtrlCn: '달걀 2개, 계란 2개' },
      [{ name: '계란', quantity: 3, unit: '개' }, { name: '달걀', quantity: 1, unit: '개' }]);
    expect(state.owned).toEqual(['계란']);
    expect(state.missing).toEqual([]);
  });

  it('asks for confirmation when the recipe quantity is unknown', () => {
    const state = getRecipeAvailability({ ckgMtrlCn: '두부 적당량' },
      [{ name: '두부', quantity: 1, unit: '팩' }]);
    expect(state.uncertain).toEqual(['두부']);
    expect(state.owned).toEqual([]);
  });
});
