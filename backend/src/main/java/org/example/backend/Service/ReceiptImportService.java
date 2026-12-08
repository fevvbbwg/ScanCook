package org.example.backend.Service;

import org.example.backend.Dto.ReceiptBatchRequest;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Entity.ReceiptImport;
import org.example.backend.Entity.ReceiptImportItem;
import org.example.backend.Entity.ShoppingListItem;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Repository.ShoppingListRepository;
import org.example.backend.Repository.ReceiptImportRepository;
import org.example.backend.Repository.ReceiptImportItemRepository;
import org.example.backend.Repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.List;
import java.util.HexFormat;
import java.util.HashSet;
import java.util.Set;
import java.time.LocalDateTime;
import java.util.Objects;

@Service
public class ReceiptImportService {
    private final ReceiptImportRepository imports;
    private final IngredientRepository ingredients;
    private final UserRepository users;
    private final ShoppingListRepository shopping;
    private final ReceiptImportItemRepository confirmedItems;
    private final InventoryLedger ledger;
    private final MealPlanService mealPlans;

    public ReceiptImportService(ReceiptImportRepository imports, IngredientRepository ingredients, UserRepository users,
                                ShoppingListRepository shopping, ReceiptImportItemRepository confirmedItems,
                                InventoryLedger ledger, MealPlanService mealPlans) {
        this.imports = imports;
        this.ingredients = ingredients;
        this.users = users;
        this.shopping = shopping;
        this.confirmedItems = confirmedItems;
        this.ledger = ledger;
        this.mealPlans = mealPlans;
    }

    @Transactional
    public int save(String userID, ReceiptBatchRequest request) {
        if (request == null || request.requestId() == null
                || !request.requestId().matches("[A-Za-z0-9_-]{8,80}")
                || request.items() == null || request.items().isEmpty() || request.items().size() > 100) {
            throw new IllegalArgumentException("영수증 항목을 확인해 주세요.");
        }
        List<Ingredient> rows = new ArrayList<>();
        Set<Long> linkedIds = new HashSet<>();
        for (ReceiptBatchRequest.Item item : request.items()) {
            if (item == null || item.name() == null || item.name().isBlank() || item.name().trim().length() > 80
                    || item.category() == null || item.category().isBlank() || item.category().trim().length() > 40
                    || item.quantity() == null) {
                throw new IllegalArgumentException("식품 이름, 분류, 수량을 확인해 주세요.");
            }
            if (!IngredientCategories.isAllowed(item.category())) {
                throw new IllegalArgumentException("재료 분류를 목록에서 선택해 주세요.");
            }
            String unit = item.unit() == null || item.unit().isBlank() ? "개" : item.unit().trim();
            if (!List.of("개", "팩", "봉", "병", "통", "g", "ml").contains(unit)) {
                throw new IllegalArgumentException("수량 단위를 확인해 주세요.");
            }
            int maxQuantity = "g".equals(unit) || "ml".equals(unit) ? 100000 : 99;
            if (item.quantity() < 1 || item.quantity() > maxQuantity) {
                throw new IllegalArgumentException("수량을 확인해 주세요.");
            }
            Ingredient ingredient = new Ingredient();
            String location = item.storageLocation() == null ? "FRIDGE" : item.storageLocation();
            if (!Set.of("FRIDGE", "PANTRY").contains(location))
                throw new IllegalArgumentException("보관 장소를 확인해 주세요.");
            if (item.shoppingItemId() != null && !linkedIds.add(item.shoppingItemId()))
                throw new IllegalArgumentException("한 장보기 항목을 두 번 연결할 수 없어요.");
            PackageQuantity.Resolved measured = PackageQuantity.resolve(item.quantity(), unit,
                    item.contentAmount(), item.contentUnit());
            ingredient.setUserID(userID);
            ingredient.setName(item.name().trim());
            ingredient.setCategory(item.category().trim());
            ingredient.setQuantity(measured.quantity());
            ingredient.setUnit(measured.unit());
            ingredient.setNote(measured.description());
            ingredient.setStorageLocation(location);
            rows.add(ingredient);
        }
        String payloadHash = fingerprint(rows, request.items());
        users.findByIdForUpdate(userID)
                .orElseThrow(() -> new IllegalArgumentException("로그인을 다시 해 주세요."));
        var previous = imports.findByUserIDAndRequestId(userID, request.requestId());
        if (previous.isPresent()) {
            String savedHash = previous.get().getPayloadHash();
            if (savedHash != null && savedHash.equals(payloadHash)) return previous.get().getSavedCount();
            if (savedHash == null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "이전 영수증 요청은 저장 내용을 확인할 수 없습니다. 냉장고 목록을 새로고침해 주세요.");
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "같은 저장 요청 ID에 다른 영수증 항목이 들어왔습니다. 냉장고 목록을 새로고침해 주세요.");
        }

        ReceiptImport imported = new ReceiptImport();
        imported.setUserID(userID);
        imported.setRequestId(request.requestId());
        imported.setPayloadHash(payloadHash);
        imported.setSavedCount(rows.size());
        imported = imports.saveAndFlush(imported);
        List<Ingredient> savedRows = ingredients.saveAllAndFlush(rows);
        for (int index = 0; index < request.items().size(); index++) {
            ReceiptBatchRequest.Item scanned = request.items().get(index);
            Ingredient saved = savedRows.get(index);
            ReceiptImportItem confirmed = new ReceiptImportItem();
            confirmed.setUserID(userID);
            confirmed.setImportId(imported.getId());
            confirmed.setIngredientId(saved.getId());
            confirmed.setShoppingItemId(scanned.shoppingItemId());
            confirmed.setConfirmedName(saved.getName());
            confirmed.setInputQuantity(scanned.quantity());
            confirmed.setInputUnit(scanned.unit());
            confirmed.setContentAmount(scanned.contentAmount());
            confirmed.setContentUnit(scanned.contentUnit());
            confirmed.setStoredQuantity(saved.getQuantity());
            confirmed.setStoredUnit(saved.getUnit());
            confirmedItems.saveAndFlush(confirmed);
            ledger.change(saved, saved.getQuantity(), "RECEIPT", confirmed.getId());
            if (scanned.shoppingItemId() == null) continue;
            ShoppingListItem linked = shopping.findOwnedForUpdate(scanned.shoppingItemId(), userID)
                    .orElseThrow(() -> new IllegalArgumentException("연결할 장보기 항목을 찾지 못했어요."));
            if (linked.getCompletedAt() != null || linked.getFridgeIngredientId() != null)
                throw new IllegalArgumentException("이미 정리된 장보기 항목이에요.");
            if (!Objects.equals(linked.getUnit() == null ? "개" : linked.getUnit(), savedRows.get(index).getUnit()))
                throw new IllegalArgumentException("장보기 항목과 영수증의 수량 단위가 달라요.");
            int planned = linked.getQuantity() == null ? 1 : linked.getQuantity();
            int actual = savedRows.get(index).getQuantity();
            if (actual < planned) {
                ShoppingListItem remainder = new ShoppingListItem();
                remainder.setUserID(userID);
                remainder.setName(linked.getName());
                remainder.setNormalizedName(linked.getNormalizedName());
                remainder.setCategory(linked.getCategory());
                remainder.setQuantity(planned - actual);
                remainder.setUnit(linked.getUnit());
                remainder.setNote(linked.getNote());
                remainder.setPlanId(linked.getPlanId());
                remainder.setTripId(linked.getTripId());
                remainder.setSourceRecipeTitles(linked.getSourceRecipeTitles());
                remainder.setQuantityConfirmed(true);
                shopping.save(remainder);
            }
            if (!linked.getName().equals(savedRows.get(index).getName())) linked.setRequestedName(linked.getName());
            linked.setName(savedRows.get(index).getName());
            linked.setNormalizedName(linked.getName().replaceAll("\\s+", "").toLowerCase());
            linked.setCategory(savedRows.get(index).getCategory());
            linked.setQuantity(actual);
            linked.setPurchased(true);
            linked.setQuantityConfirmed(true);
            linked.setPurchasedAt(LocalDateTime.now());
            linked.setStorageLocation(savedRows.get(index).getStorageLocation());
            linked.setFridgeIngredientId(savedRows.get(index).getId());
            linked.setCompletedAt(LocalDateTime.now());
            linked.setTransferredAt(linked.getCompletedAt());
        }
        mealPlans.reconcileActiveGroups(userID);
        return rows.size();
    }

    private String fingerprint(List<Ingredient> rows, List<ReceiptBatchRequest.Item> sourceItems) {
        List<String> canonicalRows = new ArrayList<>();
        for (int index = 0; index < rows.size(); index++) {
            Ingredient row = rows.get(index);
            StringBuilder item = new StringBuilder();
            appendField(item, row.getName());
            appendField(item, row.getCategory());
            appendField(item, String.valueOf(row.getQuantity()));
            appendField(item, row.getUnit());
            appendField(item, row.getStorageLocation());
            appendField(item, row.getNote() == null ? "" : row.getNote());
            Long shoppingId = sourceItems.get(index).shoppingItemId();
            appendField(item, shoppingId == null ? "" : shoppingId.toString());
            canonicalRows.add(item.toString());
        }
        canonicalRows.sort(String::compareTo);
        StringBuilder canonical = new StringBuilder();
        canonicalRows.forEach(row -> appendField(canonical, row));
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(canonical.toString().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("영수증 요청을 검증할 수 없습니다.", exception);
        }
    }

    private void appendField(StringBuilder output, String value) {
        output.append(value.length()).append(':').append(value);
    }
}
