package org.example.backend.Controller;

import lombok.RequiredArgsConstructor;
import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Service.RecipeSearchService;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;

import java.util.List;

@RestController
@RequestMapping("/api/recipes")
@RequiredArgsConstructor
public class RecipeSearchController {

    private final RecipeSearchService recipeSearchService;

    // 검색 기능
    @GetMapping("/search")
    public ResponseEntity<?> searchRecipes(@RequestParam String keyword) {
        try {
            List<RecipeDetail> results = recipeSearchService.searchRecipes(keyword);
            return ResponseEntity.ok(results);
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", exception.getMessage()));
        }
    }
}
