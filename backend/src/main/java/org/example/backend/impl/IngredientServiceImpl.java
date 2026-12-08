package org.example.backend.impl;

import org.example.backend.Dto.IngredientDTO;
import org.example.backend.Dto.ConsumeIngredientsRequest;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.IngredientService;
import org.example.backend.Service.IngredientCategories;
import org.example.backend.Service.InventoryLedger;
import org.example.backend.Service.MealPlanService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.Comparator;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.stream.Collectors;

@Service
public class IngredientServiceImpl implements IngredientService {

    private final IngredientRepository ingredientRepository;
    private final InventoryLedger ledger;
    private final UserRepository users;
    private final MealPlanService mealPlans;

    public IngredientServiceImpl(IngredientRepository ingredientRepository, InventoryLedger ledger, UserRepository users,
                                 MealPlanService mealPlans) {
        this.ingredientRepository = ingredientRepository;
        this.ledger = ledger;
        this.users = users;
        this.mealPlans = mealPlans;
    }

    // 🔹 등록 (Create)
    @Override
    @Transactional
    public void saveIngredient(IngredientDTO ingredientDTO) {
        if (ingredientDTO == null) throw new IllegalArgumentException("식재료 정보를 확인해 주세요.");
        String name = requireText(ingredientDTO.getName(), "이름", 80);
        String category = requireText(ingredientDTO.getCategory(), "분류", 40);
        validateCategory(category);
        String unit = normalizeUnit(ingredientDTO.getUnit());
        int quantity = ingredientDTO.getQuantity() == null ? 1 : ingredientDTO.getQuantity();
        validateQuantity(quantity, unit);
        validateOptionalText(ingredientDTO.getBarcode(), "바코드", 64);
        validateOptionalText(ingredientDTO.getBrand(), "브랜드", 100);
        validateOptionalText(ingredientDTO.getNote(), "메모", 500);
        validateOptionalText(ingredientDTO.getImage(), "이미지 주소", 2048);
        validateDate(ingredientDTO.getExpirationDate());

        Ingredient ingredient = new Ingredient();
        ingredient.setBarcode(ingredientDTO.getBarcode());
        ingredient.setName(name);
        ingredient.setBrand(ingredientDTO.getBrand());
        ingredient.setCategory(category);
        ingredient.setImage(ingredientDTO.getImage());
        ingredient.setExpirationDate(ingredientDTO.getExpirationDate());
        ingredient.setQuantity(quantity);
        ingredient.setUnit(unit);
        ingredient.setNote(ingredientDTO.getNote());
        ingredient.setUserID(ingredientDTO.getUserID());
        ingredient.setStorageLocation(normalizeLocation(ingredientDTO.getStorageLocation()));

        ingredientRepository.saveAndFlush(ingredient);
        ledger.change(ingredient, quantity, "DIRECT_ADD", null);
        mealPlans.reconcileActiveGroups(ingredient.getUserID());
    }

    // 🔹 조회 (Read)
    @Override
    public List<IngredientDTO> getIngredients(String userID) {
        return ingredientRepository.findByUserID(userID)
                .stream()
                .map(i -> new IngredientDTO(
                        i.getId(),
                        i.getBarcode(),
                        i.getName(),
                        i.getBrand(),
                        i.getCategory(),
                        i.getImage(),
                        i.getExpirationDate(),
                        i.getUserID(),
                        i.getQuantity() == null ? 1 : i.getQuantity(),
                        i.getUnit() == null ? "개" : i.getUnit(),
                        i.getNote(),
                        i.getStorageLocation() == null ? "FRIDGE" : i.getStorageLocation()
                ))
                .collect(Collectors.toList());
    }

    // 🔹 삭제 (Delete)
    @Override
    @Transactional
    public void deleteIngredient(Long id, String userID) {
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        Ingredient ingredient = ownedIngredientForUpdate(id, userID);
        ledger.baseline(ingredient, ingredient.getQuantity() == null ? 1 : ingredient.getQuantity());
        ledger.change(ingredient, -(ingredient.getQuantity() == null ? 1 : ingredient.getQuantity()), "DELETE", null);
        ingredientRepository.delete(ingredient);
        mealPlans.reconcileActiveGroups(userID);
    }

    // 🔹 수정 (Update)
    @Override
    @Transactional
    public void updateIngredient(Long id, IngredientDTO dto, String userID) {
        if (dto == null) throw new IllegalArgumentException("식재료 정보를 확인해 주세요.");
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        Ingredient ingredient = ownedIngredientForUpdate(id, userID);
        int oldQuantity = ingredient.getQuantity() == null ? 1 : ingredient.getQuantity();
        String oldName = ingredient.getName();
        String oldUnit = ingredient.getUnit() == null ? "개" : ingredient.getUnit();

        String name = requireText(dto.getName(), "이름", 80);
        String category = requireText(dto.getCategory(), "분류", 40);
        validateCategory(category);
        String unit = dto.getUnit() == null || dto.getUnit().isBlank()
                ? (ingredient.getUnit() == null ? "개" : ingredient.getUnit())
                : normalizeUnit(dto.getUnit());
        int quantity = dto.getQuantity() == null
                ? (ingredient.getQuantity() == null ? 1 : ingredient.getQuantity())
                : dto.getQuantity();
        validateQuantity(quantity, unit);
        validateOptionalText(dto.getBarcode(), "바코드", 64);
        validateOptionalText(dto.getBrand(), "브랜드", 100);
        validateOptionalText(dto.getNote(), "메모", 500);
        validateOptionalText(dto.getImage(), "이미지 주소", 2048);
        validateDate(dto.getExpirationDate());

        ledger.baseline(ingredient, oldQuantity);
        boolean moved = !InventoryLedger.canonical(oldName).equals(InventoryLedger.canonical(name)) || !oldUnit.equals(unit);
        if (moved) ledger.change(ingredient, -oldQuantity, "EDIT_MOVE_OUT", null);
        ingredient.setBarcode(dto.getBarcode());
        ingredient.setName(name);
        ingredient.setBrand(dto.getBrand());
        ingredient.setCategory(category);
        ingredient.setImage(dto.getImage());
        ingredient.setExpirationDate(dto.getExpirationDate());
        ingredient.setNote(dto.getNote());
        ingredient.setQuantity(quantity);
        ingredient.setUnit(unit);
        ingredient.setStorageLocation(dto.getStorageLocation() == null
                ? ingredient.getStorageLocation() : normalizeLocation(dto.getStorageLocation()));
        ingredientRepository.save(ingredient);
        ledger.change(ingredient, moved ? quantity : quantity - oldQuantity, moved ? "EDIT_MOVE_IN" : "EDIT", null);
        mealPlans.reconcileActiveGroups(userID);
    }

    private String normalizeLocation(String value) {
        String location = value == null || value.isBlank() ? "FRIDGE" : value.trim();
        if (!Set.of("FRIDGE", "PANTRY").contains(location))
            throw new IllegalArgumentException("보관 장소를 확인해 주세요.");
        return location;
    }

    private String requireText(String value, String label, int maxLength) {
        String trimmed = value == null ? "" : value.trim();
        if (trimmed.isEmpty() || trimmed.length() > maxLength) {
            throw new IllegalArgumentException(label + "을(를) 확인해 주세요.");
        }
        return trimmed;
    }

    private void validateOptionalText(String value, String label, int maxLength) {
        if (value != null && value.length() > maxLength) {
            throw new IllegalArgumentException(label + "이(가) 너무 깁니다.");
        }
    }

    private String normalizeUnit(String value) {
        String unit = value == null || value.isBlank() ? "개" : value.trim();
        if (!Set.of("개", "팩", "봉", "병", "통", "g", "ml").contains(unit)) {
            throw new IllegalArgumentException("수량 단위를 확인해 주세요.");
        }
        return unit;
    }

    private void validateQuantity(int quantity, String unit) {
        int maximum = "g".equals(unit) || "ml".equals(unit) ? 100000 : 99;
        if (quantity < 1 || quantity > maximum) {
            throw new IllegalArgumentException("수량은 1부터 " + maximum + "까지 입력해 주세요.");
        }
    }

    private void validateCategory(String category) {
        if (!IngredientCategories.isAllowed(category)) {
            throw new IllegalArgumentException("재료 분류를 목록에서 선택해 주세요.");
        }
    }

    private void validateDate(String value) {
        if (value == null || value.isBlank()) return;
        try {
            LocalDate.parse(value.trim());
        } catch (DateTimeParseException exception) {
            throw new IllegalArgumentException("소비기한을 YYYY-MM-DD 형식으로 입력해 주세요.");
        }
    }

    @Override
    @Transactional
    public int increaseIngredient(Long id, String userID, int amount, String unit) {
        Ingredient ingredient = ownedIngredientForUpdate(id, userID);
        String currentUnit = ingredient.getUnit() == null ? "개" : ingredient.getUnit();
        if (amount < 1 || unit == null || !currentUnit.equals(unit)) {
            throw new IllegalArgumentException("수량과 단위를 확인해 주세요.");
        }
        int next = (ingredient.getQuantity() == null ? 1 : ingredient.getQuantity()) + amount;
        if (next > ("g".equals(unit) || "ml".equals(unit) ? 100000 : 99)) {
            throw new IllegalArgumentException("합친 수량이 최대값을 초과합니다.");
        }
        ledger.baseline(ingredient, next - amount);
        ingredient.setQuantity(next);
        ingredientRepository.save(ingredient);
        ledger.change(ingredient, amount, "INCREASE", null);
        mealPlans.reconcileActiveGroups(userID);
        return next;
    }

    @Override
    @Transactional
    public int consumeIngredients(ConsumeIngredientsRequest request) {
        return consumeIngredients(request, null);
    }

    @Override
    @Transactional
    public int consumeIngredients(ConsumeIngredientsRequest request, Long planId) {
        if (request == null || request.userID() == null || request.userID().isBlank()
                || request.items() == null || request.items().isEmpty() || request.items().size() > 100) {
            throw new IllegalArgumentException("사용할 재료를 선택해 주세요.");
        }

        Set<Long> seen = new HashSet<>();
        for (ConsumeIngredientsRequest.Item item : request.items()) {
            if (item == null || item.id() == null || item.quantity() == null || item.quantity() < 1
                    || !seen.add(item.id())) {
                throw new IllegalArgumentException("사용 수량을 확인해 주세요.");
            }
        }

        List<Ingredient> updates = new ArrayList<>();
        List<Ingredient> removals = new ArrayList<>();
        List<ConsumeIngredientsRequest.Item> orderedItems = request.items().stream()
                .sorted(Comparator.comparing(ConsumeIngredientsRequest.Item::id))
                .toList();
        for (ConsumeIngredientsRequest.Item item : orderedItems) {
            Ingredient ingredient = ingredientRepository.findByIdForUpdate(item.id())
                    .orElseThrow(() -> new IllegalArgumentException("냉장고 재료를 다시 불러와 주세요."));
            if (!request.userID().equals(ingredient.getUserID())) {
                throw new IllegalArgumentException("해당 재료를 사용할 수 없습니다.");
            }
            int available = ingredient.getQuantity() == null ? 1 : ingredient.getQuantity();
            if (item.quantity() > available) {
                throw new IllegalArgumentException(ingredient.getName() + "의 남은 수량을 확인해 주세요.");
            }
            ledger.baseline(ingredient, available);
            ledger.change(ingredient, -item.quantity(), planId == null ? "CONSUME" : "COOK", planId);
            if (item.quantity() == available) removals.add(ingredient);
            else {
                ingredient.setQuantity(available - item.quantity());
                updates.add(ingredient);
            }
        }

        ingredientRepository.saveAll(updates);
        ingredientRepository.deleteAll(removals);
        if (planId == null) mealPlans.reconcileActiveGroups(request.userID());
        return request.items().size();
    }

    private Ingredient ownedIngredientForUpdate(Long id, String userID) {
        Ingredient ingredient = ingredientRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "재료를 찾을 수 없습니다."));
        if (!userID.equals(ingredient.getUserID())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "해당 재료를 사용할 수 없습니다.");
        }
        return ingredient;
    }
}
