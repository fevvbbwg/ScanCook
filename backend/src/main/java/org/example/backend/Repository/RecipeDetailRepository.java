package org.example.backend.Repository;

import org.example.backend.Entity.RecipeDetail;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@Repository
public interface RecipeDetailRepository extends JpaRepository<RecipeDetail, Long> {

    // 랜덤 조회
    @Query(value = "SELECT * FROM recipe ORDER BY RAND() LIMIT :count", nativeQuery = true)
    List<RecipeDetail> findRandomRecipes(@Param("count") int count);

    // RCP_SNO(Long)로 조회
    @Query(value = "SELECT * FROM recipe WHERE RCP_SNO = :rcpSno", nativeQuery = true)
    Optional<RecipeDetail> findByRcpSnoNative(@Param("rcpSno") Long rcpSno);

    Page<RecipeDetail> findByRcpTtlContainingIgnoreCaseOrCkgNmContainingIgnoreCase(
            String titleKeyword, String nameKeyword, Pageable pageable);

    // 홈 카드와 더보기 페이지의 결과가 일치하도록 ID 기준으로 안정된 순서를 사용한다.
    @Query(value = "SELECT * FROM recipe ORDER BY RCP_SNO ASC LIMIT :size OFFSET :offset", nativeQuery = true)
    List<RecipeDetail> findRecipesByPage(@Param("offset") int offset, @Param("size") int size);

    // 추천수가 같을 때도 홈·더보기 사이 페이지 순서를 고정한다.
    @Query(value = "SELECT * FROM recipe ORDER BY RCMM_CNT DESC, RCP_SNO ASC LIMIT :size OFFSET :offset", nativeQuery = true)
    List<RecipeDetail> findPopularRecipes(@Param("offset") int offset, @Param("size") int size);
}
