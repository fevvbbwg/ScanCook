package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "receipt_import", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "request_id"}))
public class ReceiptImport {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id", nullable = false)
    private String userID;
    @Column(name = "request_id", nullable = false)
    private String requestId;
    @Column(name = "payload_hash", length = 64)
    private String payloadHash;
    private Integer savedCount;
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
    }
}
