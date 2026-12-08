package org.example.backend.Entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "shopping_trip", indexes = @Index(name = "idx_shopping_trip_user", columnList = "userID, endedAt"))
public class ShoppingTrip {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 100)
    private String userID;
    private LocalDateTime startedAt;
    private LocalDateTime endedAt;

    @PrePersist
    void onCreate() { if (startedAt == null) startedAt = LocalDateTime.now(); }
}
