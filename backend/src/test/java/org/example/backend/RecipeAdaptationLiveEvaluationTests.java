package org.example.backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.User;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.RecipeAdaptationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

@SpringBootTest
@ActiveProfiles("local")
@org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable(named = "SCANCOOK_LIVE_AI_EVAL", matches = "true")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:live_ai_evaluation;MODE=MySQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class RecipeAdaptationLiveEvaluationTests {
    @Autowired RecipeAdaptationService service;
    @Autowired IngredientRepository ingredients;
    @Autowired UserRepository users;
    @Autowired ObjectMapper json;

    @Test
    void evaluateRealModelOnReviewedRecipes() throws Exception {
        String owner = "live_eval_" + UUID.randomUUID().toString().substring(0, 8);
        User user = new User();
        user.setUserID(owner);
        user.setUsername("AI 평가");
        user.setEmail(owner + "@example.com");
        user.setPassword("test-only");
        users.saveAndFlush(user);
        stock(owner, "밥", 3, "팩");
        stock(owner, "밥", 600, "g");
        stock(owner, "김치", 300, "g");
        stock(owner, "양파", 3, "개");
        stock(owner, "달걀", 3, "개");
        stock(owner, "참기름", 30, "ml");
        stock(owner, "간장", 30, "ml");
        stock(owner, "김가루", 3, "봉");
        stock(owner, "참치캔", 300, "g");
        stock(owner, "마요네즈", 45, "g");
        stock(owner, "오이", 90, "g");
        stock(owner, "김가루", 10, "g");
        stock(owner, "간장", 30, "ml");
        stock(owner, "참기름", 30, "ml");
        stock(owner, "토마토", 600, "g");
        stock(owner, "소금", 6, "g");
        stock(owner, "식용유", 30, "ml");
        stock(owner, "오트밀", 150, "g");
        stock(owner, "두유", 600, "ml");
        stock(owner, "바나나", 3, "개");
        stock(owner, "꿀", 30, "g");
        stock(owner, "견과류", 45, "g");

        List<Map<String, Object>> results = new ArrayList<>();
        int passed = 0;
        int aiAccepted = 0;
        for (long recipeId : List.of(900001L, 900002L, 900003L, 900011L, 900022L)) {
            if (recipeId == 900011L) stock(owner, "양파", 45, "g");
            for (int run = 1; run <= 3; run++) {
                Map<String, Object> result = new LinkedHashMap<>();
                result.put("recipeId", recipeId);
                result.put("run", run);
                long started = System.nanoTime();
                try {
                    var preview = service.preview(new RecipeAdaptationService.PreviewRequest(
                            "eval_" + UUID.randomUUID().toString().replace("-", ""),
                            "public", recipeId, 1, "PANTRY_ONLY"), owner);
                    int missing = preview.ingredients().stream().mapToInt(RecipeAdaptationService.Line::missing).sum();
                    String allSteps = preview.steps() == null ? "" : String.join(" ", preview.steps());
                    String expectedReplacement = switch ((int) recipeId) {
                        case 900001, 900011 -> "양파";
                        case 900002 -> "참기름";
                        case 900003 -> "오이";
                        default -> "두유";
                    };
                    String removedIngredient = switch ((int) recipeId) {
                        case 900001, 900011 -> "대파";
                        case 900002 -> "버터";
                        case 900003 -> "양파";
                        default -> "우유";
                    };
                    boolean contentValid = preview.reason() != null && !preview.reason().isBlank()
                            && preview.steps() != null && preview.steps().size() >= 2 && preview.steps().size() <= 5
                            && allSteps.contains(expectedReplacement) && !allSteps.contains(removedIngredient)
                            && preview.ingredients().stream().allMatch(line -> allSteps.contains(line.name())
                                    || "참치캔".equals(line.name()) && allSteps.contains("참치"));
                    boolean safetyValid = recipeId == 900003L
                            ? preview.steps().stream().anyMatch(step -> step.contains("오이") && step.contains("씻") && step.contains("물기"))
                            : recipeId == 900022L || preview.steps().stream()
                                    .filter(step -> step.contains("달걀") || step.contains("계란"))
                                    .findFirst().orElse("").matches(".*완전히.{0,8}익.*");
                    boolean valid = "READY".equals(preview.status()) && missing == 0 && contentValid && safetyValid;
                    boolean fallback = preview.reason().startsWith("AI 제안이 검증을 통과하지 못해");
                    result.put("status", preview.status());
                    result.put("valid", valid);
                    result.put("fallback", fallback);
                    result.put("contentValid", contentValid);
                    result.put("safetyValid", safetyValid);
                    result.put("missing", missing);
                    result.put("change", preview.change());
                    result.put("reason", preview.reason());
                    result.put("steps", preview.steps());
                    if (valid) passed++;
                    if (valid && !fallback) aiAccepted++;
                } catch (Exception error) {
                    result.put("valid", false);
                    result.put("error", error instanceof RecipeAdaptationService.AdaptationError adaptation
                            ? adaptation.code : error.getClass().getSimpleName());
                    if (error instanceof RecipeAdaptationService.AdaptationError)
                        result.put("errorDetail", error.getMessage());
                }
                result.put("durationMs", (System.nanoTime() - started) / 1_000_000);
                results.add(result);
            }
        }
        Path report = Path.of("build", "reports", "live-ai-evaluation.json");
        Files.createDirectories(report.getParent());
        json.writerWithDefaultPrettyPrinter().writeValue(report.toFile(), Map.of(
                "evaluatedAt", Instant.now().toString(), "modelRuns", results.size(),
                "passed", passed, "aiAccepted", aiAccepted, "fallback", passed - aiAccepted,
                "results", results));
        System.out.println("Live AI evaluation: " + passed + "/" + results.size() + " safe, "
                + aiAccepted + " AI outputs accepted. Report: " + report);
        assertEquals(results.size(), passed, "실제 모델 응답이 검증을 통과하지 못했습니다. 평가 보고서를 확인하세요.");
    }

    private void stock(String owner, String name, int quantity, String unit) {
        Ingredient row = new Ingredient();
        row.setUserID(owner);
        row.setName(name);
        row.setCategory("기타");
        row.setQuantity(quantity);
        row.setUnit(unit);
        ingredients.saveAndFlush(row);
    }
}
