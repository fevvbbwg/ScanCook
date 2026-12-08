package org.example.backend.Controller;

import org.example.backend.Service.RecipeAdaptationService;
import org.example.backend.Service.RecipeAdaptationService.AdaptationError;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/recipe-variants")
public class RecipeVariantController {
    private final RecipeAdaptationService service;
    public RecipeVariantController(RecipeAdaptationService service) { this.service = service; }

    @GetMapping
    public Object list(@RequestAttribute("authenticatedUserID") String userID) { return service.variants(userID); }

    @GetMapping("/{id}")
    public Object get(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        return service.variant(id, userID);
    }

    @DeleteMapping("/{id}")
    public Object delete(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        service.deleteVariant(id, userID);
        return Map.of("deleted", true);
    }

    @ExceptionHandler(AdaptationError.class)
    public ResponseEntity<?> error(AdaptationError error) {
        return ResponseEntity.status(error.status).body(Map.of("code", error.code, "message", error.getMessage()));
    }
}
