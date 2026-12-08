package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
@Table(name = "shopping_plan_need", indexes = @Index(name = "idx_plan_need_user", columnList = "userID, planId"))
public class ShoppingPlanNeed {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    @Column(nullable = false)
    private Long planId;
    @Column(nullable = false, length = 80)
    private String name;
    private Integer quantity;
    @Column(length = 10)
    private String unit;
}
