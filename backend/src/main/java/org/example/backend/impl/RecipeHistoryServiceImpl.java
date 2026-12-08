package org.example.backend.impl;

import org.example.backend.Dto.RecipeHistoryDTO;
import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Entity.RecipeHistory;
import org.example.backend.Entity.User;
import org.example.backend.Repository.RecipeDetailRepository;
import org.example.backend.Repository.RecipeHistoryRepository;
import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.RecipeHistoryService;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;

import java.util.List;
import java.util.LinkedHashMap;
import java.time.LocalDateTime;
import java.util.stream.Collectors;

@Service
public class RecipeHistoryServiceImpl implements RecipeHistoryService {

    private final RecipeHistoryRepository recipeHistoryRepository;
    private final UserRepository userRepository;
    private final RecipeDetailRepository recipeDetailRepository;

    public RecipeHistoryServiceImpl(RecipeHistoryRepository recipeHistoryRepository,
                                    UserRepository userRepository,
                                    RecipeDetailRepository recipeDetailRepository) {
        this.recipeHistoryRepository = recipeHistoryRepository;
        this.userRepository = userRepository;
        this.recipeDetailRepository = recipeDetailRepository;
    }

    @Override
    public void saveRecipeHistory(String userID, String recipeIdStr) {
        User user = userRepository.findById(userID)
                .orElseThrow(() -> new IllegalArgumentException("사용자를 찾을 수 없습니다."));

        // 🔹 RCP_SNO(Long) 조회
        Long recipeId;
        try {
            recipeId = Long.valueOf(recipeIdStr);
        } catch (NumberFormatException exception) {
            throw new IllegalArgumentException("레시피를 다시 선택해 주세요.");
        }
        RecipeDetail recipeDetail = recipeDetailRepository.findByRcpSnoNative(recipeId)
                .orElseThrow(() -> new IllegalArgumentException("레시피를 찾을 수 없습니다."));

        RecipeHistory history = recipeHistoryRepository
                .findFirstByUser_UserIDAndRecipeDetail_RcpSno(userID, recipeId)
                .orElseGet(RecipeHistory::new);
        history.setUser(user);
        history.setTitle(recipeDetail.getRcpTtl());
        history.setRecipeDetail(recipeDetail);
        history.setImageUrl(recipeDetail.getRcpImgUrl());
        history.setCreatedAt(LocalDateTime.now());

        recipeHistoryRepository.save(history);
    }

    @Override
    public List<RecipeHistoryDTO> getUserRecipeHistory(String userID) {
        LinkedHashMap<Long, RecipeHistoryDTO> latest = new LinkedHashMap<>();
        for (RecipeHistory item : recipeHistoryRepository.findByUser_UserIDOrderByCreatedAtDesc(
                userID, PageRequest.of(0, 100))) {
            if (item.getRecipeDetail() != null) {
                latest.putIfAbsent(item.getRecipeDetail().getRcpSno(), new RecipeHistoryDTO(item));
            }
            if (latest.size() >= 30) break;
        }
        return List.copyOf(latest.values());
    }
}
