package org.example.backend.Controller;

import org.example.backend.Service.MealPlanService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/api/meal-plans")
public class MealPlanController {
    private final MealPlanService service;
    public MealPlanController(MealPlanService service) { this.service = service; }

    @PostMapping
    public ResponseEntity<?> save(@RequestBody MealPlanService.SaveRequest request,
                                  @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.save(userID, request)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> detail(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.detail(userID, id)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<?> cancel(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.cancel(userID, id)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
}
