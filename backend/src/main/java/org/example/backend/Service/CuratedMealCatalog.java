package org.example.backend.Service;

import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Repository.RecipeDetailRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class CuratedMealCatalog {
    public record Requirement(String name, int quantity, String unit) {}
    public record Meal(long id, String title, int baseServings, List<Requirement> requirements, String revision) {}
    private record Source(int servings, String ingredients) {}

    private static final Pattern PART = Pattern.compile("^(.+?) (\\d+)(g|ml|개|팩|봉|병|통)(?: \\[선택\\])?$");
    private static final Map<Long, Source> SOURCES = Map.ofEntries(
            Map.entry(900001L, new Source(1, "밥 1팩, 김치 100g, 대파 1개, 달걀 1개, 참기름 10ml, 식용유 5ml [선택]")),
            Map.entry(900002L, new Source(1, "밥 1팩, 달걀 1개, 간장 10ml, 버터 10g, 김가루 1봉")),
            Map.entry(900003L, new Source(1, "밥 200g, 참치캔 100g, 마요네즈 15g, 양파 30g, 김가루 2g")),
            Map.entry(900004L, new Source(2, "두부 300g, 양파 50g, 대파 20g, 간장 30ml, 고춧가루 5g, 식용유 5ml, 물 100ml [선택]")),
            Map.entry(900005L, new Source(2, "된장 30g, 두부 150g, 애호박 100g, 양파 50g, 감자 100g, 대파 20g, 멸치육수 500ml")),
            Map.entry(900006L, new Source(2, "순두부 300g, 달걀 1개, 양파 50g, 대파 20g, 고춧가루 5g, 돼지고기 100g, 물 300ml [선택]")),
            Map.entry(900007L, new Source(3, "소고기 150g, 미역 10g, 국간장 15ml, 참기름 5ml, 마늘 5g, 물 900ml")),
            Map.entry(900008L, new Source(2, "감자 300g, 양파 50g, 당근 50g, 소금 3g, 식용유 10ml")),
            Map.entry(900009L, new Source(2, "애호박 250g, 달걀 2개, 밀가루 40g, 소금 3g, 식용유 15ml")),
            Map.entry(900010L, new Source(2, "달걀 4개, 대파 20g, 당근 30g, 소금 3g, 식용유 10ml")),
            Map.entry(900011L, new Source(1, "토마토 200g, 달걀 2개, 대파 15g, 소금 2g, 식용유 10ml")),
            Map.entry(900012L, new Source(1, "닭가슴살 120g, 양상추 80g, 방울토마토 100g, 오이 50g, 올리브유 10ml")),
            Map.entry(900022L, new Source(1, "오트밀 50g, 우유 200ml, 바나나 1개, 꿀 10g, 견과류 15g"))
    );

    private final RecipeDetailRepository recipes;

    public CuratedMealCatalog(RecipeDetailRepository recipes) { this.recipes = recipes; }

    public List<Meal> available() {
        return SOURCES.keySet().stream().filter(id -> id <= 900012L).sorted()
                .map(this::find).filter(java.util.Objects::nonNull).toList();
    }

    public Meal require(long id) {
        Meal meal = find(id);
        if (meal == null) throw new IllegalArgumentException("재료와 분량을 검토한 레시피만 비교할 수 있어요.");
        return meal;
    }

    private Meal find(long id) {
        Source source = SOURCES.get(id);
        if (source == null) return null;
        RecipeDetail recipe = recipes.findById(id).orElse(null);
        if (recipe == null || !source.ingredients.equals(recipe.getCkgMtrlCn())) return null;
        List<Requirement> requirements = new ArrayList<>();
        for (String raw : source.ingredients.split(", ")) {
            Matcher match = PART.matcher(raw);
            if (!match.matches()) return null;
            if (raw.endsWith("[선택]")) continue;
            String name = "계란".equals(match.group(1)) ? "달걀" : match.group(1);
            requirements.add(new Requirement(name, Integer.parseInt(match.group(2)), match.group(3)));
        }
        return new Meal(id, recipe.getRcpTtl(), source.servings, List.copyOf(requirements), source.ingredients);
    }
}
