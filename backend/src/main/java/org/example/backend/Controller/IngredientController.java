package org.example.backend.Controller;

import org.example.backend.Dto.IngredientDTO;
import org.example.backend.Dto.ConsumeIngredientsRequest;
import org.example.backend.Dto.IncreaseIngredientRequest;
import org.example.backend.Service.IngredientService;
import org.example.backend.Service.IngredientMutationService;
import org.example.backend.Service.ShoppingListService;
import org.example.backend.Service.InventoryLedger;
import org.example.backend.Service.MealPlanService;
import org.example.backend.Repository.ReceiptImportItemRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ingredient")
public class IngredientController {

    private final IngredientService ingredientService;
    private final IngredientMutationService mutations;
    private final ShoppingListService shopping;
    private final InventoryLedger ledger;
    private final ReceiptImportItemRepository receiptItems;
    private final MealPlanService mealPlans;

    public IngredientController(IngredientService ingredientService, IngredientMutationService mutations,
                                ShoppingListService shopping, InventoryLedger ledger,
                                ReceiptImportItemRepository receiptItems, MealPlanService mealPlans) {
        this.ingredientService = ingredientService;
        this.mutations = mutations;
        this.shopping = shopping;
        this.ledger = ledger;
        this.receiptItems = receiptItems;
        this.mealPlans = mealPlans;
    }

    @GetMapping("/timeline")
    public InventoryLedger.Timeline timeline(@RequestParam String name, @RequestParam String unit,
                                             @RequestAttribute("authenticatedUserID") String userID) {
        return ledger.timeline(userID, name, unit);
    }

    @GetMapping("/receipt-item/{id}")
    public Object receiptItem(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        return receiptItems.findByIdAndUserID(id, userID)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND, "확정한 영수증 품목을 찾지 못했어요."));
    }

    // 🔹 등록 (Create)
    @PostMapping("/save")
    public ResponseEntity<?> saveIngredient(@RequestBody IngredientDTO dto,
                                            @RequestHeader("Idempotency-Key") String requestId,
                                            @RequestAttribute("authenticatedUserID") String userID) {
        try {
            dto.setUserID(userID);
            mutations.execute(userID, "save", requestId, dto, () -> {
                ingredientService.saveIngredient(dto);
                return 1;
            });
            return ResponseEntity.ok(Map.of("success", true));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    // 🔹 조회 (Read)
    @GetMapping("/list")
    public List<IngredientDTO> getIngredients(@RequestAttribute("authenticatedUserID") String userID) {
        return ingredientService.getIngredients(userID);
    }

    // 🔹 삭제 (Delete)
    @DeleteMapping("/delete/{id}")
    public void deleteIngredient(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        ingredientService.deleteIngredient(id, userID);
    }

    // 🔹 수정 (Update)
    @PutMapping("/update/{id}")
    public ResponseEntity<?> updateIngredient(@PathVariable Long id, @RequestBody IngredientDTO dto,
                                              @RequestAttribute("authenticatedUserID") String userID) {
        try {
            ingredientService.updateIngredient(id, dto, userID);
            return ResponseEntity.ok(Map.of("success", true));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/consume")
    public ResponseEntity<?> consumeIngredients(@RequestBody ConsumeIngredientsRequest request,
                                                @RequestHeader("Idempotency-Key") String requestId,
                                                @RequestAttribute("authenticatedUserID") String userID) {
        try {
            if (!userID.equals(request.userID())) {
                return ResponseEntity.status(403).body(Map.of("message", "해당 재료를 사용할 수 없습니다."));
            }
            int changed = mutations.execute(userID, "consume", requestId, request,
                    () -> ingredientService.consumeIngredients(request));
            return ResponseEntity.ok(Map.of("changed", changed));
        } catch (IllegalArgumentException error) {
            return ResponseEntity.badRequest().body(Map.of("message", error.getMessage()));
        }
    }

    @PostMapping("/consume-and-complete/{planId}")
    public ResponseEntity<?> consumeAndComplete(@PathVariable Long planId,
                                                @RequestBody ConsumeIngredientsRequest request,
                                                @RequestHeader("Idempotency-Key") String requestId,
                                                @RequestAttribute("authenticatedUserID") String userID) {
        try {
            if (request == null || !userID.equals(request.userID()))
                return ResponseEntity.status(403).body(Map.of("message", "해당 재료를 사용할 수 없습니다."));
            int changed = mutations.execute(userID, "cook", requestId, List.of(planId, request), () -> {
                shopping.requireActivePlan(planId, userID);
                int result = ingredientService.consumeIngredients(request, planId);
                shopping.finishPlanAfterCooking(planId, userID);
                mealPlans.reconcileActiveGroups(userID);
                return result;
            });
            return ResponseEntity.ok(Map.of("changed", changed, "planCompleted", true));
        } catch (IllegalArgumentException error) {
            return ResponseEntity.badRequest().body(Map.of("message", error.getMessage()));
        }
    }

    @PostMapping("/increase/{id}")
    public ResponseEntity<?> increaseIngredient(@PathVariable Long id,
                                                @RequestBody IncreaseIngredientRequest request,
                                                @RequestHeader("Idempotency-Key") String requestId,
                                                @RequestAttribute("authenticatedUserID") String userID) {
        try {
            if (request.quantity() == null) throw new IllegalArgumentException("수량을 확인해 주세요.");
            return ResponseEntity.ok(Map.of("quantity",
                    mutations.execute(userID, "increase", requestId, java.util.List.of(id, request),
                            () -> ingredientService.increaseIngredient(id, userID, request.quantity(), request.unit()))));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }
}
