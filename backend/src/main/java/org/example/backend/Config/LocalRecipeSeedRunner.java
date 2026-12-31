package org.example.backend.Config;

import org.example.backend.Entity.RecipeDetail;
import org.example.backend.Repository.RecipeDetailRepository;
import org.example.backend.Repository.IngredientRepository;
import org.example.backend.Entity.Ingredient;
import org.example.backend.Service.InventoryLedger;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

import java.util.List;
import java.util.HashMap;
import java.util.Map;

@Configuration
@Profile("local")
public class LocalRecipeSeedRunner {

    @Bean
    CommandLineRunner seedLocalRecipes(RecipeDetailRepository repository, IngredientRepository ingredientRepository,
                                       InventoryLedger ledger) {
        return args -> {
            List<RecipeDetail> recipes = List.of(
                    recipe(900001, "김치볶음밥", "볶기", "밥 1팩, 김치 100g, 대파 1개, 달걀 1개, 참기름 10ml, 식용유 5ml [선택]", "김치와 대파를 잘게 썬다. 팬에 기름을 두르고 대파와 김치를 볶는다. 밥을 넣어 고루 볶고 참기름을 둘러 달걀프라이와 낸다.", "1인분", "쉬움", "15분", "밥,김치,달걀"),
                    recipe(900002, "간장계란밥", "비비기", "밥 1팩, 달걀 1개, 간장 10ml, 버터 10g, 김가루 1봉", "따뜻한 밥 위에 버터를 올린다. 반숙 달걀프라이를 얹고 간장을 둘러 김가루와 비벼 먹는다.", "1인분", "쉬움", "10분", "계란,밥"),
                    recipe(900003, "참치마요 덮밥", "비비기", "밥 200g, 참치캔 100g, 마요네즈 15g, 양파 30g, 김가루 2g", "양파를 얇게 썰어 찬물에 담갔다 물기를 뺀다. 기름을 뺀 참치에 마요네즈를 섞는다. 밥 위에 양파와 참치마요를 올리고 김가루를 뿌린다.", "1인분", "쉬움", "10분", "참치,밥"),
                    recipe(900004, "두부조림", "조리기", "두부 300g, 양파 50g, 대파 20g, 간장 30ml, 고춧가루 5g, 식용유 5ml, 물 100ml [선택]", "두부를 두툼하게 썰어 노릇하게 굽는다. 간장, 고춧가루, 물을 섞어 양념장을 만든다. 양파와 양념장을 넣고 자작하게 졸인 뒤 대파를 올린다.", "2인분", "쉬움", "20분", "두부,양파"),
                    recipe(900005, "된장찌개", "끓이기", "된장 30g, 두부 150g, 애호박 100g, 양파 50g, 감자 100g, 대파 20g, 멸치육수 500ml", "멸치육수에 된장을 풀어 끓인다. 감자와 양파를 먼저 넣고 익힌다. 애호박과 두부를 넣어 끓인 뒤 대파로 마무리한다.", "2인분", "쉬움", "25분", "두부,애호박,양파,감자"),
                    recipe(900006, "순두부찌개", "끓이기", "순두부 300g, 달걀 1개, 양파 50g, 대파 20g, 고춧가루 5g, 돼지고기 100g, 물 300ml [선택]", "냄비에 돼지고기와 고춧가루를 볶는다. 물과 양파를 넣고 끓인다. 순두부를 큼직하게 넣어 끓이고 달걀과 대파를 올린다.", "2인분", "보통", "20분", "두부,달걀,돼지고기"),
                    recipe(900007, "소고기 미역국", "끓이기", "소고기 150g, 미역 10g, 국간장 15ml, 참기름 5ml, 마늘 5g, 물 900ml", "불린 미역과 소고기를 참기름에 볶는다. 물을 붓고 25분 이상 끓인다. 국간장과 다진 마늘로 간을 맞춘다.", "3인분", "쉬움", "40분", "소고기,미역"),
                    recipe(900008, "감자채볶음", "볶기", "감자 300g, 양파 50g, 당근 50g, 소금 3g, 식용유 10ml", "감자와 당근을 가늘게 채 썰어 찬물에 헹군다. 팬에 기름을 두르고 감자를 볶다가 양파와 당근을 넣는다. 소금으로 간한다.", "2인분", "쉬움", "15분", "감자,양파,당근"),
                    recipe(900009, "애호박전", "부치기", "애호박 250g, 달걀 2개, 밀가루 40g, 소금 3g, 식용유 15ml", "애호박을 동그랗게 썰어 소금을 살짝 뿌린다. 밀가루를 묻힌 뒤 달걀물을 입힌다. 약불에서 앞뒤로 노릇하게 부친다.", "2인분", "쉬움", "15분", "애호박,달걀"),
                    recipe(900010, "계란말이", "부치기", "달걀 4개, 대파 20g, 당근 30g, 소금 3g, 식용유 10ml", "달걀을 풀고 잘게 썬 대파와 당근, 소금을 섞는다. 달군 팬에 얇게 붓고 반쯤 익으면 말아 올린다. 남은 달걀물을 나누어 부어 계속 만다.", "2인분", "보통", "15분", "계란,당근"),
                    recipe(900011, "토마토 달걀볶음", "볶기", "토마토 200g, 달걀 2개, 대파 15g, 소금 2g, 식용유 10ml", "달걀을 풀어 부드럽게 먼저 볶아 덜어둔다. 대파와 토마토를 볶아 즙이 나오면 달걀을 다시 넣는다. 소금으로 간한다.", "1인분", "쉬움", "12분", "토마토,계란"),
                    recipe(900012, "닭가슴살 샐러드", "무치기", "닭가슴살 120g, 양상추 80g, 방울토마토 100g, 오이 50g, 올리브유 10ml", "닭가슴살을 익혀 한입 크기로 찢는다. 양상추, 오이, 방울토마토를 씻어 담는다. 닭가슴살과 올리브유 드레싱을 곁들인다.", "1인분", "쉬움", "15분", "닭가슴살,토마토,오이"),
                    recipe(900013, "돼지고기 김치찌개", "끓이기", "돼지고기 200g, 김치 200g, 두부 150g, 양파 50g, 대파 20g, 물 500ml [선택]", "돼지고기를 냄비에 볶다가 김치를 넣어 함께 볶는다. 물을 붓고 20분 끓인다. 양파와 두부를 넣어 익히고 대파를 올린다.", "2인분", "쉬움", "30분", "돼지고기,김치,두부"),
                    recipe(900014, "제육볶음", "볶기", "돼지고기 300g, 양파 100g, 대파 30g, 고추장 30g, 간장 15ml, 마늘 10g, 식용유 5ml", "돼지고기에 고추장, 간장, 다진 마늘을 버무려 10분 둔다. 팬에서 고기를 볶다가 양파를 넣는다. 고기가 익으면 대파를 넣어 마무리한다.", "2인분", "보통", "25분", "돼지고기,양파"),
                    recipe(900015, "소고기 숙주볶음", "볶기", "소고기 200g, 숙주 200g, 대파 30g, 간장 15ml, 참기름 5ml", "팬을 센 불로 달궈 소고기를 빠르게 볶는다. 숙주와 대파를 넣고 숨이 살짝 죽을 때까지 볶는다. 간장과 참기름으로 간한다.", "2인분", "쉬움", "15분", "소고기,숙주"),
                    recipe(900016, "고등어구이", "굽기", "고등어 2개, 소금 3g, 식용유 5ml, 레몬 30g", "고등어 표면의 물기를 닦고 소금을 뿌려 10분 둔다. 달군 팬에 껍질 쪽부터 굽는다. 속까지 익혀 레몬을 곁들인다.", "2인분", "쉬움", "20분", "고등어,레몬"),
                    recipe(900017, "새우볶음밥", "볶기", "새우 100g, 밥 200g, 달걀 1개, 대파 20g, 당근 30g, 간장 15ml, 식용유 10ml", "새우의 물기를 닦는다. 달걀을 스크램블해 덜어둔다. 대파와 당근, 새우를 볶고 밥과 달걀을 넣어 간장으로 간한다.", "1인분", "쉬움", "15분", "새우,밥,계란"),
                    recipe(900018, "잔치국수", "끓이기", "소면 200g, 멸치육수 800ml, 애호박 80g, 당근 50g, 달걀 1개, 간장 15ml, 식용유 5ml", "멸치육수를 끓이고 간장으로 간한다. 소면을 삶아 찬물에 헹군다. 애호박과 당근을 볶아 고명으로 얹고 뜨거운 육수를 붓는다.", "2인분", "보통", "25분", "소면,애호박,당근,계란"),
                    recipe(900019, "카레라이스", "끓이기", "카레 100g, 감자 200g, 당근 100g, 양파 100g, 돼지고기 200g, 밥 600g, 물 600ml [선택], 식용유 10ml", "감자, 당근, 양파와 돼지고기를 깍둑썰기한다. 고기를 볶고 채소와 물을 넣어 익힌다. 불을 줄이고 카레를 풀어 밥 위에 담는다.", "3인분", "쉬움", "30분", "감자,당근,양파,돼지고기"),
                    recipe(900020, "오이무침", "무치기", "오이 300g, 양파 50g, 고춧가루 10g, 식초 15ml, 설탕 5g, 참기름 5ml, 소금 3g", "오이를 어슷 썰고 소금을 뿌려 5분 둔 뒤 물기를 뺀다. 양파와 고춧가루, 식초, 설탕을 넣어 무친다. 참기름을 조금 더한다.", "2인분", "쉬움", "10분", "오이,양파"),
                    recipe(900021, "두부김치", "볶기", "두부 300g, 김치 200g, 돼지고기 150g, 양파 50g, 참기름 5ml", "두부를 따뜻한 물에 데워 물기를 뺀다. 돼지고기와 김치, 양파를 볶는다. 두부를 썰어 볶은 김치와 함께 낸다.", "2인분", "쉬움", "20분", "두부,김치,돼지고기"),
                    recipe(900022, "바나나 오트밀", "끓이기", "오트밀 50g, 우유 200ml, 바나나 1개, 꿀 10g, 견과류 15g", "냄비에 오트밀과 우유를 넣고 약불에서 저어가며 끓인다. 걸쭉해지면 그릇에 담는다. 바나나와 견과류, 꿀을 올린다.", "1인분", "쉬움", "8분", "바나나,우유"),
                    recipe(900023, "감자수프", "끓이기", "감자 300g, 양파 50g, 우유 300ml, 버터 10g, 소금 3g, 물 200ml [선택]", "감자와 양파를 작게 썰어 버터에 볶는다. 물을 조금 넣고 감자가 부드러워질 때까지 끓인 뒤 으깬다. 우유를 넣고 데워 소금으로 간한다.", "2인분", "쉬움", "25분", "감자,양파,우유"),
                    recipe(900024, "참치김치전", "부치기", "김치 150g, 참치캔 100g, 부침가루 150g, 물 150ml [선택], 대파 20g, 식용유 20ml", "김치를 잘게 썰고 기름을 뺀 참치, 부침가루, 물과 섞는다. 대파를 넣고 반죽한다. 달군 팬에 얇게 펴 앞뒤로 바삭하게 부친다.", "2인분", "쉬움", "20분", "김치,참치")
            );

            if (repository.count() == 0) {
                repository.saveAll(recipes);
            } else {
                Map<Long, RecipeDetail> curated = new HashMap<>();
                recipes.forEach(recipe -> curated.put(recipe.getRcpSno(), recipe));
                List<RecipeDetail> existing = repository.findAll();
                for (RecipeDetail item : existing) {
                    RecipeDetail seed = curated.get(item.getRcpSno());
                    if (seed != null) {
                        item.setSteps(seed.getSteps());
                        item.setCkgMtrlCn(seed.getCkgMtrlCn());
                        item.setCkgInbunNm(seed.getCkgInbunNm());
                        item.setRcpImgUrl(seed.getRcpImgUrl());
                    }
                }
                repository.saveAll(existing);
            }

            // Real common groceries with practical expiry dates for the local demo account.
            // Seed once per account; these are editable inventory records, not placeholder rows.
            if (ingredientRepository.findByUserID("scancook_demo").isEmpty()) {
                List<Ingredient> ingredients = List.of(
                        ingredient("쌀", "곡류", "2027-05-13"),
                        ingredient("달걀", "달걀·난류", "2026-11-27"),
                        ingredient("배추김치", "기타", "2026-12-13"),
                        ingredient("두부", "기타", "2026-11-16"),
                        ingredient("양파", "채소", "2026-11-27"),
                        ingredient("감자", "채소", "2026-12-13"),
                        ingredient("대파", "채소", "2026-11-20"),
                        ingredient("다진 마늘", "채소", "2026-12-13"),
                        ingredient("우유", "유제품", "2026-11-18"),
                        ingredient("토마토", "채소", "2026-11-17"),
                        ingredient("당근", "채소", "2026-11-27"),
                        ingredient("애호박", "채소", "2026-11-17"),
                        ingredient("닭가슴살", "육류", "2026-11-15"),
                        ingredient("냉동 새우", "냉동식품", "2027-05-13"),
                        ingredient("참치캔", "기타", "2028-11-13"),
                        ingredient("오이", "채소", "2026-11-16")
                );
                ingredientRepository.saveAllAndFlush(ingredients);
            }
            ingredientRepository.findByUserID("scancook_demo").forEach(item ->
                    ledger.baseline(item, item.getQuantity() == null ? 1 : item.getQuantity()));
        };
    }

    private Ingredient ingredient(String name, String category, String expirationDate) {
        Ingredient ingredient = new Ingredient();
        ingredient.setName(name);
        ingredient.setCategory(category);
        ingredient.setExpirationDate(expirationDate);
        ingredient.setUserID("scancook_demo");
        return ingredient;
    }

    private RecipeDetail recipe(long id, String title, String method, String ingredients, String steps,
                                 String servings, String difficulty, String minutes, String keywords) {
        RecipeDetail recipe = new RecipeDetail();
        recipe.setRcpSno(id);
        recipe.setRcpTtl(title);
        recipe.setCkgNm(title);
        recipe.setRgtrId("local-curated");
        recipe.setRgtrNm("ScanCook 레시피북");
        recipe.setInqCnt(0);
        recipe.setRcmmCnt(0);
        recipe.setSrapCnt(0);
        recipe.setCkgMthActoNm(method);
        recipe.setCkgStaActoNm("가정식");
        recipe.setCkgMtrlActoNm(keywords);
        recipe.setCkgKndActoNm("한식");
        recipe.setCkgIpdc(title + "을 집에서 간단히 만드는 방법입니다.");
        recipe.setCkgMtrlCn(ingredients);
        recipe.setCkgInbunNm(servings);
        recipe.setCkgDodfNm(difficulty);
        recipe.setCkgTimeNm(minutes);
        recipe.setFirstRegDt("20261113000000");
        recipe.setSteps(steps);
        recipe.setRcpImgUrl(imageFor(id));
        return recipe;
    }

    private String imageFor(long id) {
        String kimchiRice = "https://images.unsplash.com/photo-1600688654899-379ec76aca42?auto=format&fit=crop&w=900&q=80";
        String eggRice = "/images/soy-egg-rice.png";
        String tunaRice = "/images/tuna-mayo-rice.png";
        String braisedTofu = "/images/tofu-braise.png";
        String rice = "https://images.unsplash.com/photo-1768326119244-6b7055143e5f?auto=format&fit=crop&w=900&q=80";
        String bibimbap = "https://images.unsplash.com/photo-1741295017668-c8132acd6fc0?auto=format&fit=crop&w=900&q=80";
        String meal = "https://images.unsplash.com/photo-1775883376447-655984a514bd?auto=format&fit=crop&w=900&q=80";
        String spicy = "https://images.unsplash.com/photo-1635363638580-c2809d049eee?auto=format&fit=crop&w=900&q=80";
        String meat = "https://images.unsplash.com/photo-1770966666358-e9f8c4f37daf?auto=format&fit=crop&w=900&q=80";
        String chickenSalad = "https://images.unsplash.com/photo-1636044992119-be0892f9de94?auto=format&fit=crop&w=900&q=80";
        String salad = "https://images.unsplash.com/photo-1648141383711-90448b584ba0?auto=format&fit=crop&w=900&q=80";
        String fish = "https://images.unsplash.com/photo-1777891257650-5dedbba89dd4?auto=format&fit=crop&w=900&q=80";

        return switch ((int) id) {
            case 900001 -> kimchiRice;
            case 900002 -> eggRice;
            case 900003 -> tunaRice;
            case 900004 -> braisedTofu;
            case 900017, 900019 -> rice;
            case 900005, 900006, 900007, 900013, 900021, 900023 -> meal;
            case 900008, 900009, 900010, 900011 -> bibimbap;
            case 900012 -> chickenSalad;
            case 900014, 900015 -> meat;
            case 900016 -> fish;
            case 900018, 900024 -> spicy;
            case 900022 -> rice;
            case 900020 -> salad;
            default -> bibimbap;
        };
    }
}
