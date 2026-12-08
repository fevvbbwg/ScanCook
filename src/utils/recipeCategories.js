const wordsForSection = {
  meat: ['고기', '소고기', '돼지', '닭', '오리', '불고기', '베이컨', '햄', '소시지'],
  fish: ['생선', '고등어', '연어', '조기', '광어', '새우', '오징어', '굴', '조개', '참치'],
  fruit: ['딸기', '사과', '배', '포도', '오렌지', '파인애플', '블루베리', '키위', '복숭아', '망고', '바나나', '토마토', '레몬', '라임', '멜론', '수박', '체리', '자몽'],
};

const recipeText = recipe => `${recipe?.rcpTtl || recipe?.title || ''} ${recipe?.ckgMtrlCn || ''}`.toLowerCase();

export const getDiscoverSections = categorized => {
  const allRecipes = Object.values(categorized || {}).flat().filter(Boolean);
  const unique = new Map();
  allRecipes.forEach(recipe => {
    const key = recipe.rcpSno ?? recipe.id ?? recipe.rcpTtl ?? recipe.title;
    if (key != null) unique.set(String(key), recipe);
  });
  const recipes = [...unique.values()];

  return {
    simple: Array.isArray(categorized?.['간단 요리']) ? categorized['간단 요리'] : [],
    seasonal: Array.isArray(categorized?.['재료별 요리']) ? categorized['재료별 요리'] : [],
    diet: Array.isArray(categorized?.['다이어트 음식']) ? categorized['다이어트 음식'] : [],
    meat: recipes.filter(recipe => wordsForSection.meat.some(word => recipeText(recipe).includes(word))),
    fish: recipes.filter(recipe => wordsForSection.fish.some(word => recipeText(recipe).includes(word))),
    fruit: recipes.filter(recipe => wordsForSection.fruit.some(word => recipeText(recipe).includes(word))),
  };
};

export const getDiscoverSection = (categorized, section) => getDiscoverSections(categorized)[section] || [];
