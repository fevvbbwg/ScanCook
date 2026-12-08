package org.example.backend.Repository;

import org.example.backend.Entity.RecipeAdaptationDraft;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.time.LocalDateTime;

public interface RecipeAdaptationDraftRepository extends JpaRepository<RecipeAdaptationDraft, Long> {
    Optional<RecipeAdaptationDraft> findByUserIDAndRequestId(String userID, String requestId);
    Optional<RecipeAdaptationDraft> findByIdAndUserID(Long id, String userID);
    long countByUserIDAndCreatedAtAfter(String userID, LocalDateTime createdAt);
}
