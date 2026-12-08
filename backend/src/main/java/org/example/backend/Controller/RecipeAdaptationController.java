package org.example.backend.Controller;

import org.example.backend.Service.RecipeAdaptationService;
import org.example.backend.Service.RecipeAdaptationService.AdaptationError;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/recipe-adaptations")
public class RecipeAdaptationController {
    private final RecipeAdaptationService service;
    public RecipeAdaptationController(RecipeAdaptationService service) { this.service = service; }

    @GetMapping("/eligibility/{recipeId}")
    public Object eligibility(@PathVariable Long recipeId) { return service.eligibility(recipeId); }

    @GetMapping("/available")
    public Object available() { return service.availableRecipes(); }

    @PostMapping("/preview")
    public Object preview(@RequestBody RecipeAdaptationService.PreviewRequest request,
            @RequestAttribute("authenticatedUserID") String userID) { return service.preview(request, userID); }

    @GetMapping("/{draftId}")
    public Object draft(@PathVariable Long draftId,
            @RequestAttribute("authenticatedUserID") String userID) { return service.getDraft(draftId, userID); }

    @PostMapping("/{draftId}/confirm")
    public Object confirm(@PathVariable Long draftId,
            @RequestBody RecipeAdaptationService.ConfirmRequest request,
            @RequestAttribute("authenticatedUserID") String userID) { return service.confirm(draftId, request, userID); }

    @ExceptionHandler(AdaptationError.class)
    public ResponseEntity<?> error(AdaptationError error) {
        return ResponseEntity.status(error.status).body(Map.of("code", error.code, "message", error.getMessage()));
    }
}
