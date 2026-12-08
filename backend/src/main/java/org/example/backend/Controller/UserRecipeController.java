package org.example.backend.Controller;

import org.example.backend.Entity.UserRecipe;
import org.example.backend.Dto.UserRecipeSummaryDTO;
import org.example.backend.Repository.UserRecipeRepository;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/user-recipes")
public class UserRecipeController {
    private final UserRecipeRepository repository;

    public UserRecipeController(UserRecipeRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/list")
    public List<UserRecipeSummaryDTO> list(@RequestAttribute("authenticatedUserID") String userID) {
        return repository.findSummariesByUserId(userID);
    }

    @GetMapping("/{id}")
    public UserRecipe detail(@PathVariable Long id, @RequestAttribute("authenticatedUserID") String userID) {
        return ownedRecipe(id, userID);
    }

    @PostMapping("/create")
    public Map<String, Long> create(@RequestBody UserRecipe request,
                                    @RequestAttribute("authenticatedUserID") String userID) {
        validate(request);
        UserRecipe recipe = new UserRecipe();
        copy(request, recipe);
        recipe.setUserId(userID);
        return Map.of("id", repository.save(recipe).getId());
    }

    @PutMapping("/{id}")
    public Map<String, Boolean> update(@PathVariable Long id, @RequestBody UserRecipe request,
                                       @RequestAttribute("authenticatedUserID") String userID) {
        validate(request);
        UserRecipe recipe = ownedRecipe(id, userID);
        copy(request, recipe);
        repository.save(recipe);
        return Map.of("success", true);
    }

    @DeleteMapping("/{id}")
    public Map<String, Boolean> delete(@PathVariable Long id,
                                       @RequestAttribute("authenticatedUserID") String userID) {
        repository.delete(ownedRecipe(id, userID));
        return Map.of("success", true);
    }

    private UserRecipe ownedRecipe(Long id, String userID) {
        UserRecipe recipe = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "레시피를 찾을 수 없습니다."));
        if (!userID.equals(recipe.getUserId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "권한이 없습니다.");
        }
        return recipe;
    }

    private void validate(UserRecipe request) {
        if (request == null || request.getTitle() == null || request.getTitle().isBlank()
                || request.getSteps() == null || request.getSteps().isBlank()
                || request.getIngredients() == null || request.getIngredients().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "제목, 재료, 조리 순서를 입력해 주세요.");
        }
        if (request.getTitle().trim().length() > 150
                || request.getDescription() != null && request.getDescription().length() > 2000
                || request.getIngredients().length() > 2000
                || request.getSteps().length() > 10000
                || request.getCategory() != null && request.getCategory().length() > 255
                || request.getServings() != null && request.getServings().length() > 255
                || request.getCookingTime() != null && request.getCookingTime().length() > 255) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "레시피 입력 글자 수를 확인해 주세요.");
        }
        if (request.getImageBase64() != null && request.getImageBase64().length() > 7_000_000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "이미지 크기를 줄여 주세요.");
        }
        if (request.getImageBase64() != null && !request.getImageBase64().isBlank()) {
            String mimeType = request.getImageMimeType() == null ? "image/jpeg" : request.getImageMimeType().trim().toLowerCase();
            if (!List.of("image/jpeg", "image/png", "image/webp", "image/heic", "image/heif").contains(mimeType)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "지원하는 이미지 형식을 확인해 주세요.");
            }
        }
    }

    private void copy(UserRecipe source, UserRecipe target) {
        target.setTitle(source.getTitle().trim());
        target.setDescription(source.getDescription());
        target.setIngredients(source.getIngredients().trim());
        target.setSteps(source.getSteps().trim());
        target.setCategory(source.getCategory());
        target.setServings(source.getServings());
        target.setCookingTime(source.getCookingTime());
        String image = source.getImageBase64();
        target.setImageBase64(image == null || image.isBlank() ? null : image);
        target.setImageMimeType(image == null || image.isBlank()
                ? null : source.getImageMimeType() == null ? "image/jpeg" : source.getImageMimeType().trim().toLowerCase());
    }
}
