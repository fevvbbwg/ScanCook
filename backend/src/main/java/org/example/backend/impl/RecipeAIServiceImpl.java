package org.example.backend.impl;

import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Repository.RecipeAIRepository;
import org.example.backend.Service.RecipeAIService;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import java.util.stream.Collectors;

import java.util.*;

@Service
public class RecipeAIServiceImpl implements RecipeAIService {

    private final RecipeAIRepository recipeAIRepository;
    private static final int DISCOVERY_PER_KEYWORD = 50;

    public RecipeAIServiceImpl(RecipeAIRepository recipeAIRepository) {
        this.recipeAIRepository = recipeAIRepository;
    }

    @Override
    public Map<String, List<RecipeDetail>> getCategorizedRecipesByAI() {
        Map<String, List<RecipeDetail>> categorized = new LinkedHashMap<>();

        // 카테고리별 키워드 검색
        Map<String, List<String>> aiKeywords = new LinkedHashMap<>();
        aiKeywords.put("재료별 요리", Arrays.asList("무", "굴", "배추", "고등어"));
        aiKeywords.put("다이어트 음식", Arrays.asList("닭가슴살", "두부", "샐러드"));
        aiKeywords.put("간단 요리", Arrays.asList("계란", "김치", "참치"));
        aiKeywords.put("인기 레시피", Collections.emptyList());

        for (Map.Entry<String, List<String>> entry : aiKeywords.entrySet()) {
            String category = entry.getKey();
            List<String> keywords = entry.getValue();
            List<RecipeDetail> recipes = new ArrayList<>();

            if (keywords.isEmpty()) {
                // 조회수 기준 인기 레시피
                recipes = recipeAIRepository.findTopPopularRecipes();
            } else {
                // 키워드 매칭
                for (String keyword : keywords) {
                    List<RecipeDetail> found = recipeAIRepository.findByIngredientKeyword(
                            keyword, PageRequest.of(0, DISCOVERY_PER_KEYWORD,
                                    Sort.by(Sort.Direction.ASC, "rcpSno")));
                    recipes.addAll(found);
                }
            }

            Map<Long, RecipeDetail> distinct = new LinkedHashMap<>();
            for (RecipeDetail recipe : recipes) {
                if (recipe.getRcpSno() != null) distinct.putIfAbsent(recipe.getRcpSno(), recipe);
            }
            categorized.put(category, distinct.values().stream().limit(DISCOVERY_PER_KEYWORD).toList());
        }

        return categorized;
    }

    @Override
    public List<RecipeDetail> recommendByIngredients(List<String> ingredients) {
        if (ingredients == null || ingredients.isEmpty()) return List.of();
        if (ingredients.size() > 50) throw new IllegalArgumentException("재료는 한 번에 50개까지 선택할 수 있습니다.");
        if (ingredients.stream().filter(Objects::nonNull).anyMatch(value -> value.trim().length() > 80)) {
            throw new IllegalArgumentException("재료 이름은 80자 이하로 입력해 주세요.");
        }

        List<String> keywords = ingredients.stream()
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(value -> !value.isEmpty())
                .map(this::normalizeIngredient)
                .distinct()
                .toList();
        if (keywords.isEmpty()) return List.of();

        Map<Long, RecipeDetail> matches = new LinkedHashMap<>();
        for (String keyword : keywords) {
            for (String term : searchTerms(keyword)) {
                for (RecipeDetail recipe : recipeAIRepository.findByIngredientKeyword(
                        term, PageRequest.of(0, DISCOVERY_PER_KEYWORD,
                                Sort.by(Sort.Direction.ASC, "rcpSno")))) {
                    if (recipe.getRcpSno() != null) matches.putIfAbsent(recipe.getRcpSno(), recipe);
                }
            }
        }

        return matches.values().stream()
                .filter(recipe -> countMatches(recipe, keywords) > 0)
                .sorted(Comparator
                        .comparingInt((RecipeDetail recipe) -> countMatches(recipe, keywords)).reversed()
                        .thenComparing(recipe -> recipe.getRcpTtl() == null ? "" : recipe.getRcpTtl()))
                .limit(20)
                .collect(Collectors.toList());
    }

    private int countMatches(RecipeDetail recipe, List<String> keywords) {
        Set<String> names = new HashSet<>();
        String materials = recipe.getCkgMtrlCn() == null ? "" : recipe.getCkgMtrlCn();
        for (String part : materials.split("[,，\\n·]")) {
            String name = part.replaceAll("\\[[^\\]]*\\]", "")
                    .replaceAll("\\([^)]*\\)", "")
                    .replaceAll("\\d+(?:\\.\\d+)?\\s*(?:kg|ml|큰술|작은술|마리|스푼|개|컵|팩|봉|쪽|대|줌|g|l)", "")
                    .trim();
            if (!name.isEmpty()) names.add(normalizeIngredient(name));
        }
        return (int) keywords.stream().filter(names::contains).count();
    }

    private List<String> searchTerms(String keyword) {
        return switch (keyword) {
            case "달걀" -> List.of("달걀", "계란");
            case "김치" -> List.of("김치", "배추김치");
            case "두부" -> List.of("두부", "순두부");
            case "참치" -> List.of("참치", "참치캔");
            case "토마토" -> List.of("토마토", "방울토마토");
            default -> List.of(keyword);
        };
    }

    private String normalizeIngredient(String name) {
        return switch (name.replaceAll("\\s+", "")) {
            case "계란" -> "달걀";
            case "배추김치" -> "김치";
            case "다진마늘" -> "마늘";
            case "냉동새우" -> "새우";
            case "방울토마토" -> "토마토";
            case "순두부" -> "두부";
            case "참치캔" -> "참치";
            default -> name.trim();
        };
    }
}
