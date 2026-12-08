package org.example.backend.Controller;

import org.example.backend.Service.CuratedMealCatalog;
import org.example.backend.Service.MealPreviewService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/meal-preview")
public class MealPreviewController {
    private final MealPreviewService preview;
    private final CuratedMealCatalog catalog;

    public MealPreviewController(MealPreviewService preview, CuratedMealCatalog catalog) {
        this.preview = preview;
        this.catalog = catalog;
    }

    @GetMapping("/recipes")
    public List<CuratedMealCatalog.Meal> recipes() { return catalog.available(); }

    @PostMapping("/compare")
    public ResponseEntity<?> compare(@RequestBody MealPreviewService.Request request,
                                     @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(preview.compare(userID, request)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
}
