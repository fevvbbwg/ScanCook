package org.example.backend.Service;

import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.InventoryMovement;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.InventoryMovementRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;

@Service
public class InventoryLedger {
    public record Timeline(String name, String unit, int current, int recorded,
                           List<InventoryMovement> movements) {}

    private final InventoryMovementRepository movements;
    private final IngredientRepository ingredients;

    public InventoryLedger(InventoryMovementRepository movements, IngredientRepository ingredients) {
        this.movements = movements;
        this.ingredients = ingredients;
    }

    public static String canonical(String name) {
        String value = name == null ? "" : name.replaceAll("\\s+", "").toLowerCase();
        return "계란".equals(value) ? "달걀" : value;
    }

    public void change(Ingredient item, int delta, String reason, Long sourceId) {
        if (delta == 0) return;
        InventoryMovement movement = new InventoryMovement();
        movement.setUserID(item.getUserID());
        movement.setIngredientId(item.getId());
        movement.setCanonicalName(canonical(item.getName()));
        movement.setUnit(item.getUnit() == null ? "개" : item.getUnit());
        movement.setDelta(delta);
        movement.setReason(reason);
        movement.setSourceId(sourceId);
        movements.save(movement);
    }

    public void baseline(Ingredient item, int previousQuantity) {
        if (item.getId() != null && !movements.existsByUserIDAndIngredientId(item.getUserID(), item.getId()))
            change(item, previousQuantity, "BASELINE", null);
    }

    @Transactional(readOnly = true)
    public Timeline timeline(String userID, String name, String unit) {
        if (name == null || name.isBlank() || name.length() > 80 || unit == null || unit.isBlank() || unit.length() > 20)
            throw new IllegalArgumentException("재료 이름과 단위를 확인해 주세요.");
        String key = canonical(name);
        List<InventoryMovement> history = movements.findByUserIDAndCanonicalNameAndUnitOrderByIdAsc(userID, key, unit);
        int current = ingredients.findByUserID(userID).stream()
                .filter(item -> key.equals(canonical(item.getName())) && unit.equals(item.getUnit()))
                .mapToInt(item -> item.getQuantity() == null ? 1 : item.getQuantity()).sum();
        int recorded = history.stream().mapToInt(InventoryMovement::getDelta).sum();
        return new Timeline(name, unit, current, recorded, history);
    }
}
