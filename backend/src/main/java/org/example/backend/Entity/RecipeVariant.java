package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "recipe_variant")
public class RecipeVariant {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    @Column(nullable = false)
    private Long sourceRecipeId;
    @Column(nullable = false, length = 120)
    private String title;
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String resultJson;
    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
}
