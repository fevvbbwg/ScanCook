package org.example.backend.Repository;

import org.example.backend.Entity.ShoppingListItem;
import org.springframework.data.jpa.repository.JpaRepository;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ShoppingListRepository extends JpaRepository<ShoppingListItem, Long> {
    List<ShoppingListItem> findByUserIDOrderByPurchasedAscIdDesc(String userID);
    Optional<ShoppingListItem> findByIdAndUserID(Long id, String userID);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select item from ShoppingListItem item where item.id = :id and item.userID = :userID")
    Optional<ShoppingListItem> findOwnedForUpdate(@Param("id") Long id, @Param("userID") String userID);
    Optional<ShoppingListItem> findFirstByUserIDAndNormalizedNameAndFridgeIngredientIdIsNull(String userID, String normalizedName);
    Optional<ShoppingListItem> findFirstByUserIDAndNameIgnoreCaseAndFridgeIngredientIdIsNull(String userID, String name);
    Optional<ShoppingListItem> findFirstByUserIDAndNormalizedNameAndFridgeIngredientIdIsNullAndPurchasedFalse(String userID, String normalizedName);
    Optional<ShoppingListItem> findFirstByUserIDAndNameIgnoreCaseAndFridgeIngredientIdIsNullAndPurchasedFalse(String userID, String name);
    Optional<ShoppingListItem> findFirstByUserIDAndNormalizedNameAndFridgeIngredientIdIsNullAndPurchasedFalseAndPlanIdIsNull(String userID, String normalizedName);
    Optional<ShoppingListItem> findFirstByUserIDAndNameIgnoreCaseAndFridgeIngredientIdIsNullAndPurchasedFalseAndPlanIdIsNull(String userID, String name);
    long deleteByUserIDAndFridgeIngredientIdIsNotNull(String userID);
    long deleteByUserIDAndCompletedAtIsNotNull(String userID);
    List<ShoppingListItem> findByUserIDAndPlanId(String userID, Long planId);
}
