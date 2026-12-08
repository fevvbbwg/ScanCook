package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Getter
@Setter
@Table(name = "receipt_import_item")
public class ReceiptImportItem {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id", nullable = false)
    private String userID;
    private Long importId;
    private Long ingredientId;
    private Long shoppingItemId;
    private String confirmedName;
    private Integer inputQuantity;
    private String inputUnit;
    private Integer contentAmount;
    private String contentUnit;
    private Integer storedQuantity;
    private String storedUnit;
}
