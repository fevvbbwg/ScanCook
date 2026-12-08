package org.example.backend.Controller;

import org.example.backend.Dto.ShoppingListCreateRequest;
import org.example.backend.Dto.ShoppingListBatchCreateRequest;
import org.example.backend.Dto.ShoppingListItemDTO;
import org.example.backend.Dto.ShoppingListPurchasedRequest;
import org.example.backend.Dto.ShoppingListTransferRequest;
import org.example.backend.Dto.ShoppingListUpdateRequest;
import org.example.backend.Dto.ShoppingListCompleteRequest;
import org.example.backend.Dto.ShoppingListPurchaseBatchRequest;
import org.example.backend.Dto.ShoppingListPurchaseDetailsRequest;
import org.example.backend.Dto.ShoppingTripDTO;
import org.example.backend.Dto.ShoppingListBulkCompleteRequest;
import org.example.backend.Dto.ShoppingPlanCreateRequest;
import org.example.backend.Dto.ShoppingPlanDTO;
import org.example.backend.Dto.ShoppingPlanNeedDTO;
import org.example.backend.Service.ShoppingListService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/shopping-list")
public class ShoppingListController {
    private final ShoppingListService service;
    public ShoppingListController(ShoppingListService service) { this.service = service; }

    @GetMapping public List<ShoppingListItemDTO> get(@RequestAttribute("authenticatedUserID") String userID) { return service.get(userID); }
    @GetMapping("/trips/current") public ShoppingTripDTO currentTrip(@RequestAttribute("authenticatedUserID") String userID) { return service.getCurrentTrip(userID); }
    @PostMapping("/trips/start") public ShoppingTripDTO startTrip(@RequestAttribute("authenticatedUserID") String userID) { return service.startNewTrip(userID); }
    @GetMapping("/plans") public List<ShoppingPlanDTO> plans(@RequestAttribute("authenticatedUserID") String userID) { return service.getPlans(userID); }
    @GetMapping("/plans/needs") public List<ShoppingPlanNeedDTO> planNeeds(@RequestAttribute("authenticatedUserID") String userID) { return service.getPlanNeeds(userID); }
    @PostMapping("/plans") public ResponseEntity<?> addPlan(@RequestBody ShoppingPlanCreateRequest request,
            @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.addPlan(request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @DeleteMapping("/plans/{id}") public ResponseEntity<?> cancelPlan(@PathVariable Long id,
            @RequestAttribute("authenticatedUserID") String userID) {
        try { service.cancelPlan(id, userID); return ResponseEntity.ok(Map.of("success", true)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PatchMapping("/plans/{id}/date") public ResponseEntity<?> setPlanDate(@PathVariable Long id,
            @RequestBody Map<String, String> body, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.setPlanDate(id, java.time.LocalDate.parse(body.get("date")), userID)); }
        catch (RuntimeException error) { return ResponseEntity.badRequest().body(Map.of("message", "날짜를 확인해 주세요.")); }
    }
    @PostMapping("/plans/{id}/cooked") public ResponseEntity<?> finishPlan(@PathVariable Long id,
            @RequestAttribute("authenticatedUserID") String userID) {
        try { service.finishPlan(id, userID); return ResponseEntity.ok(Map.of("success", true)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PostMapping public ResponseEntity<?> add(@RequestBody ShoppingListCreateRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.add(request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PostMapping("/batch") public ResponseEntity<?> addBatch(@RequestBody ShoppingListBatchCreateRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.addBatch(request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PutMapping("/{id}") public ResponseEntity<?> update(@PathVariable Long id, @RequestBody ShoppingListUpdateRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.update(id, request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PatchMapping("/{id}") public ResponseEntity<?> purchased(@PathVariable Long id, @RequestBody ShoppingListPurchasedRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try {
            if (request == null || request.purchased() == null) throw new IllegalArgumentException("구매 상태를 확인해 주세요.");
            return ResponseEntity.ok(service.setPurchased(id, request.purchased(), userID));
        }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PatchMapping("/purchase-batch") public ResponseEntity<?> purchasedBatch(@RequestBody ShoppingListPurchaseBatchRequest request,
            @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.setPurchasedBatch(request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PostMapping("/{id}/purchase-details") public ResponseEntity<?> purchaseDetails(@PathVariable Long id,
            @RequestBody ShoppingListPurchaseDetailsRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.purchaseDetails(id, request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @DeleteMapping("/{id}") public ResponseEntity<?> delete(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        try { service.delete(id, userID); return ResponseEntity.ok(Map.of("success", true)); }
        catch (IllegalArgumentException error) { return ResponseEntity.status(404).body(Map.of("message", error.getMessage())); }
    }
    @PostMapping("/{id}/to-fridge") public ResponseEntity<?> transfer(@PathVariable Long id, @RequestBody ShoppingListTransferRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.transfer(id, request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PostMapping("/{id}/complete") public ResponseEntity<?> complete(@PathVariable Long id,
            @RequestBody ShoppingListCompleteRequest request, @RequestAttribute("authenticatedUserID") String userID) {
        try {
            if (request == null) throw new IllegalArgumentException("보관 방법을 확인해 주세요.");
            return ResponseEntity.ok(service.complete(id, request.storageLocation(),
                    new ShoppingListTransferRequest(request.category(), request.quantity(), request.unit(),
                            request.expirationDate(), request.contentAmount(), request.contentUnit()), userID));
        } catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @PostMapping("/complete-batch") public ResponseEntity<?> completeBatch(@RequestBody ShoppingListBulkCompleteRequest request,
            @RequestAttribute("authenticatedUserID") String userID) {
        try { return ResponseEntity.ok(service.completeBatch(request, userID)); }
        catch (IllegalArgumentException error) { return ResponseEntity.badRequest().body(Map.of("message", error.getMessage())); }
    }
    @DeleteMapping("/completed") public ResponseEntity<?> clearCompleted(@RequestAttribute("authenticatedUserID") String userID) {
        return ResponseEntity.ok(Map.of("deleted", service.clearTransferred(userID)));
    }
}
