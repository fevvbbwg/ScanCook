package org.example.backend.Controller;

import org.example.backend.Dto.RecipeDetailDTO;
import org.example.backend.Service.RecipeDetailService;
import org.example.backend.Entity.RecipeDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/recipes")
public class RecipeDetailController {

    private final RecipeDetailService recipeDetailService;

    public RecipeDetailController(RecipeDetailService recipeDetailService) {
        this.recipeDetailService = recipeDetailService;
    }

    // 상세 레시피
    @GetMapping("/{id}")
    public ResponseEntity<?> getRecipe(@PathVariable Long id) {
        RecipeDetailDTO dto = recipeDetailService.getRecipeDetail(id);
        if (dto == null) return ResponseEntity.notFound().build();
        return ResponseEntity.ok(dto);
    }

    // 기존 경로를 유지하면서 안정된 ID 순서로 초기 4개를 반환한다.
    @GetMapping("/today")
    public ResponseEntity<List<RecipeDetail>> getTodayRecipes() {
        List<RecipeDetail> recipes = recipeDetailService.getRecipesByPage(1, 4);
        return ResponseEntity.ok(recipes);
    }

    // 오늘의 레시피 더보기 (페이지 단위 10개 랜덤)
    @GetMapping("/today-more")
    public ResponseEntity<?> getTodayMoreRecipes(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        if (!validPage(page, size)) return invalidPage();
        List<RecipeDetail> recipes = recipeDetailService.getRecipesByPage(page, size);
        return ResponseEntity.ok(recipes);
    }

    // 추천수 많은 레시피 (초기 4개)
    @GetMapping("/popular")
    public ResponseEntity<?> getPopularRecipes(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "4") int size) {
        if (!validPage(page, size)) return invalidPage();
        List<RecipeDetail> recipes = recipeDetailService.getPopularRecipes(page, size);
        return ResponseEntity.ok(recipes);
    }

    // 인기 레시피 더보기 (페이지 단위 10개)
    @GetMapping("/popular-more")
    public ResponseEntity<?> getPopularMoreRecipes(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int size) {
        if (!validPage(page, size)) return invalidPage();
        List<RecipeDetail> recipes = recipeDetailService.getPopularRecipes(page, size);
        return ResponseEntity.ok(recipes);
    }

    private boolean validPage(int page, int size) {
        return page >= 1 && page <= 10000 && size >= 1 && size <= 50;
    }

    private ResponseEntity<Map<String, String>> invalidPage() {
        return ResponseEntity.badRequest().body(Map.of("message", "페이지는 1–10000, 조회 개수는 1–50으로 요청해 주세요."));
    }
}
