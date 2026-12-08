package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;
import java.time.LocalDate;

@Entity
@Getter
@Setter
@Table(name = "shopping_plan", uniqueConstraints = @UniqueConstraint(columnNames = {"userID", "requestId"}))
public class ShoppingPlan {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    @Column(nullable = false, length = 80)
    private String requestId;
    @Column(length = 64)
    private String payloadHash;
    @Column(length = 40)
    private String recipeType;
    private Long recipeId;
    private Long variantId;
    @Column(length = 120)
    private String recipeTitle;
    private Integer servings;
    private LocalDate plannedCookDate;
    private Long groupId;
    private LocalDateTime createdAt;
    private LocalDateTime canceledAt;
    private LocalDateTime completedAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = LocalDateTime.now(); }
}
