package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "recipe_adaptation_draft", uniqueConstraints = @UniqueConstraint(columnNames = {"userID", "requestId"}))
public class RecipeAdaptationDraft {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    @Column(nullable = false, length = 80)
    private String requestId;
    @Column(nullable = false, length = 64)
    private String payloadHash;
    @Column(nullable = false)
    private Long recipeId;
    @Column(nullable = false, length = 64)
    private String sourceHash;
    @Column(nullable = false, length = 64)
    private String inventoryHash;
    @Column(nullable = false, length = 30)
    private String status;
    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String resultJson;
    @Column(nullable = false)
    private LocalDateTime expiresAt;
    @Column(nullable = false)
    private LocalDateTime createdAt = LocalDateTime.now();
    private Long confirmedVariantId;
    @Column(length = 80)
    private String confirmRequestId;
    @Column(length = 30)
    private String confirmAction;
}
