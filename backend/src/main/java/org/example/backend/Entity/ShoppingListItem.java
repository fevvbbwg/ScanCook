package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "shopping_list_item", indexes = {
        @Index(name = "idx_shopping_item_user", columnList = "userID, purchased, id"),
        @Index(name = "idx_shopping_item_active_name", columnList = "userID, normalizedName, fridgeIngredientId")
})
public class ShoppingListItem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 80)
    private String name;

    @Column(nullable = false, length = 80)
    private String normalizedName;

    @Column(length = 40)
    private String category = "기타";

    @Column
    private Integer quantity = 1;

    @Column(length = 10)
    private String unit = "개";

    @Column(length = 300)
    private String note;

    @Column(nullable = false)
    private boolean purchased = false;

    @Column(length = 1000)
    private String sourceRecipeTitles;

    private Long planId;
    private Long tripId;

    private Boolean quantityConfirmed = true;

    @Column(length = 20)
    private String storageLocation = "FRIDGE";

    @Column(length = 80)
    private String requestedName;

    private LocalDateTime completedAt;

    private Long fridgeIngredientId;

    @Column(updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime purchasedAt;

    private LocalDateTime transferredAt;

    @Column(nullable = false, length = 100)
    private String userID;

    @PrePersist
    void onCreate() {
        if (createdAt == null) createdAt = LocalDateTime.now();
    }
}
