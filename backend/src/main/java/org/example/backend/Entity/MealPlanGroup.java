package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "meal_plan_group", uniqueConstraints = @UniqueConstraint(columnNames = {"userID", "requestId"}))
public class MealPlanGroup {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    @Column(nullable = false, length = 80)
    private String requestId;
    @Column(nullable = false, length = 64)
    private String payloadHash;
    private Long firstRecipeId;
    private Long secondRecipeId;
    private Integer firstServings;
    private Integer secondServings;
    private LocalDate firstDate;
    private Boolean swapped;
    private LocalDateTime createdAt;
    private LocalDateTime canceledAt;

    @PrePersist
    void onCreate() { if (createdAt == null) createdAt = LocalDateTime.now(); }
}
