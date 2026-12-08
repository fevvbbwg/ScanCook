package org.example.backend.impl;

import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Repository.RecipeDetailRepository;
import org.example.backend.Service.RecipeSearchService;
import org.springframework.stereotype.Service;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.util.List;

@Service
public class RecipeSearchServiceImpl implements RecipeSearchService {

    private final RecipeDetailRepository recipeDetailRepository;

    public RecipeSearchServiceImpl(RecipeDetailRepository recipeDetailRepository) {
        this.recipeDetailRepository = recipeDetailRepository;
    }

    @Override
    public List<RecipeDetail> searchRecipes(String keyword) {
        if (keyword == null || keyword.isBlank()) return List.of();
        String query = keyword.trim();
        if (query.length() > 80) throw new IllegalArgumentException("검색어는 80자 이하로 입력해 주세요.");
        return recipeDetailRepository.findByRcpTtlContainingIgnoreCaseOrCkgNmContainingIgnoreCase(
                query, query, PageRequest.of(0, 50, Sort.by(Sort.Direction.ASC, "rcpTtl"))).getContent();
    }
}
