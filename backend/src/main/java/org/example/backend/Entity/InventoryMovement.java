package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "inventory_movement", indexes = @Index(columnList = "user_id,canonical_name,unit"))
public class InventoryMovement {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id", nullable = false)
    private String userID;
    @Column(name = "ingredient_id", nullable = false)
    private Long ingredientId;
    @Column(name = "canonical_name", nullable = false)
    private String canonicalName;
    @Column(nullable = false)
    private String unit;
    @Column(nullable = false)
    private Integer delta;
    @Column(nullable = false)
    private String reason;
    private Long sourceId;
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() { createdAt = LocalDateTime.now(); }
}
