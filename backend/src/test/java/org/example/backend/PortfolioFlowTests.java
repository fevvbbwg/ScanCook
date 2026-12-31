package org.example.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.example.backend.Entity.ReceiptImport;
import org.example.backend.Repository.ReceiptImportRepository;
import org.example.backend.Service.PasswordService;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("local")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:portfolio_flow;MODE=MySQL;DATABASE_TO_LOWER=TRUE;NON_KEYWORDS=USER",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class PortfolioFlowTests {
    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private ReceiptImportRepository receiptImports;

    @Autowired
    private PasswordService passwordService;

    private final HttpClient http = HttpClient.newHttpClient();

    @Test
    void localBraisedTofuRecipeUsesItsMatchingStaticImage() throws Exception {
        HttpResponse<String> recipeResponse = send("GET", "/api/recipes/900004", null, null);
        assertEquals(200, recipeResponse.statusCode());
        assertEquals("/images/tofu-braise.png", json(recipeResponse).path("rcpImgUrl").asText());

        HttpResponse<String> imageResponse = send("GET", "/images/tofu-braise.png", null, null);
        assertEquals(200, imageResponse.statusCode());
        assertTrue(imageResponse.headers().firstValue("Content-Type").orElse("").startsWith("image/png"));
    }

    @Test
    void existingPlanUsesManualShoppingCoverageBeforeNewMealComparison() throws Exception {
        String userID = "coverage_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "배분검증", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
        assertEquals(200, send("POST", "/api/shopping-list", Map.of(
                "name", "간장", "category", "조미료", "quantity", 10, "unit", "ml"), token).statusCode());
        JsonNode prior = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "coverage_" + UUID.randomUUID().toString().replace("-", ""),
                "recipeType", "public", "recipeId", 900004, "recipeTitle", "기존 요리",
                "servings", 1, "plannedCookDate", today, "items", List.of(),
                "needs", List.of(Map.of("name", "간장", "quantity", 10, "unit", "ml",
                        "quantityConfirmed", true))), token));
        assertEquals(today, prior.path("plannedCookDate").asText());
        JsonNode compared = json(send("POST", "/api/meal-preview/compare", Map.of(
                "firstRecipeId", 900004, "secondRecipeId", 900002,
                "firstServings", 2, "secondServings", 2, "firstDate", today), token));
        assertEquals(200, compared.path("_status").asInt());
        JsonNode firstSoy = mealLine(compared.path("firstThenSecond").path("days").get(0), "간장");
        assertEquals(0, firstSoy.path("alreadyListed").asInt());
        assertEquals(firstSoy.path("needed").asInt(), firstSoy.path("toAdd").asInt());
    }

    @Test
    void twoMealOrderChangesTofuShoppingAndSavesBothDaysOnce() throws Exception {
        String userID = "future_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "미래검증", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "두부", "category", "기타", "quantity", 300, "unit", "g",
                "expirationDate", today), token).statusCode());
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "간장", "category", "조미료", "quantity", 40, "unit", "ml"), token).statusCode());
        assertEquals(200, send("POST", "/api/shopping-list", Map.of(
                "name", "간장", "category", "조미료", "quantity", 10, "unit", "ml"), token).statusCode());
        Map<String, Object> pair = Map.of("firstRecipeId", 900004, "secondRecipeId", 900002,
                "firstServings", 2, "secondServings", 2, "firstDate", today);
        JsonNode result = json(send("POST", "/api/meal-preview/compare", pair, token));
        assertEquals(200, result.path("_status").asInt());
        assertEquals(300, mealLine(result.path("firstThenSecond").path("days").get(0), "두부").path("fromStock").asInt());
        assertEquals(0, mealLine(result.path("firstThenSecond").path("days").get(1), "간장").path("toAdd").asInt());
        assertEquals(300, mealLine(result.path("secondThenFirst").path("days").get(1), "두부").path("toAdd").asInt());
        Map<String, Object> save = new java.util.HashMap<>(Map.of("requestId", "meal_" + UUID.randomUUID().toString().replace("-", ""),
                "meals", pair, "swapped", false, "fingerprint", result.path("fingerprint").asText()));
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "간장", "category", "조미료", "quantity", 1, "unit", "ml"), token).statusCode());
        assertEquals(409, send("POST", "/api/meal-plans", save, token).statusCode());
        save.put("fingerprint", json(send("POST", "/api/meal-preview/compare", pair, token)).path("fingerprint").asText());
        long groupId = json(send("POST", "/api/meal-plans", save, token)).path("id").asLong();
        assertTrue(groupId > 0);
        assertEquals(groupId, json(send("POST", "/api/meal-plans", save, token)).path("id").asLong());
        assertEquals(2, json(send("GET", "/api/meal-plans/" + groupId, null, token)).path("planIds").size());
        JsonNode pending = json(send("GET", "/api/shopping-list", null, token));
        long boughtId = -1;
        for (JsonNode item : pending) if (!item.path("planId").isNull()) { boughtId = item.path("id").asLong(); break; }
        assertTrue(boughtId > 0);
        assertEquals(200, send("PATCH", "/api/shopping-list/" + boughtId,
                Map.of("purchased", true), token).statusCode());
        JsonNode canceled = json(send("POST", "/api/meal-plans/" + groupId + "/cancel", Map.of(), token));
        assertTrue(canceled.path("canceled").asBoolean());
        assertTrue(canceled.path("nextDay").isNull());
        assertEquals(0, json(send("GET", "/api/shopping-list/plans", null, token)).size());
        boolean keptPurchase = false;
        for (JsonNode item : json(send("GET", "/api/shopping-list", null, token)))
            if (item.path("id").asLong() == boughtId)
                keptPurchase = item.path("purchased").asBoolean() && item.path("planId").isNull();
        assertTrue(keptPurchase);

        Map<String, Object> need = Map.of("name", "간장", "quantity", 10, "unit", "ml", "quantityConfirmed", true);
        long singlePlanId = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "new_day_" + UUID.randomUUID().toString().replace("-", ""),
                "recipeType", "public", "recipeId", 900002, "recipeTitle", "간장계란밥",
                "servings", 2, "items", List.of(), "needs", List.of(need)), token)).path("id").asLong();
        assertEquals(today, json(send("PATCH", "/api/shopping-list/plans/" + singlePlanId + "/date",
                Map.of("date", today), token)).path("plannedCookDate").asText());
    }

    @Test
    void receiptAndActualCookingRecalculateNextDayWithTraceableAmounts() throws Exception {
        String userID = "ledger_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "변화검증", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "두부", "category", "기타", "quantity", 300, "unit", "g",
                "expirationDate", today), token).statusCode());
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "간장", "category", "조미료", "quantity", 40, "unit", "ml"), token).statusCode());
        Map<String, Object> pair = Map.of("firstRecipeId", 900004, "secondRecipeId", 900002,
                "firstServings", 2, "secondServings", 2, "firstDate", today);
        JsonNode compared = json(send("POST", "/api/meal-preview/compare", pair, token));
        assertEquals(200, compared.path("_status").asInt());
        Map<String, Object> save = Map.of("requestId", "ledger_meal_" + UUID.randomUUID().toString().replace("-", ""),
                "meals", pair, "swapped", false, "fingerprint", compared.path("fingerprint").asText());
        JsonNode group = json(send("POST", "/api/meal-plans", save, token));
        long groupId = group.path("id").asLong();
        long firstPlanId = group.path("planIds").get(0).asLong();
        assertEquals(30, mealLine(group.path("nextDay"), "간장").path("needed").asInt());
        assertEquals(400, send("POST", "/api/shopping-list/plans/" + firstPlanId + "/cooked", Map.of(), token).statusCode());

        Map<String, Object> receipt = Map.of("requestId", "ledger_receipt_" + UUID.randomUUID().toString().replace("-", ""),
                "items", List.of(Map.of("name", "간장", "category", "조미료", "quantity", 1,
                        "unit", "병", "contentAmount", 500, "contentUnit", "ml", "storageLocation", "PANTRY")));
        assertEquals(1, json(send("POST", "/api/ingredient/receipt-batch", receipt, token)).path("savedCount").asInt());
        assertEquals(1, json(send("POST", "/api/ingredient/receipt-batch", receipt, token)).path("savedCount").asInt());
        for (JsonNode item : json(send("GET", "/api/shopping-list", null, token)))
            assertFalse("간장".equals(item.path("name").asText()) &&
                    item.path("completedAt").isNull() && !item.path("purchased").asBoolean());
        JsonNode stock = json(send("GET", "/api/ingredient/list", null, token));
        long tofuId = -1;
        long soyId = -1;
        for (JsonNode row : stock) {
            if ("두부".equals(row.path("name").asText())) tofuId = row.path("id").asLong();
            if ("간장".equals(row.path("name").asText()) && row.path("quantity").asInt() == 500)
                soyId = row.path("id").asLong();
        }
        assertTrue(tofuId > 0 && soyId > 0);
        JsonNode before = json(send("GET", "/api/ingredient/timeline?name=%EA%B0%84%EC%9E%A5&unit=ml", null, token));
        assertEquals(540, before.path("current").asInt());
        assertEquals(540, before.path("recorded").asInt());
        JsonNode receiptMovement = before.path("movements").get(1);
        assertEquals("RECEIPT", receiptMovement.path("reason").asText());
        assertEquals(500, receiptMovement.path("delta").asInt());
        assertEquals(500, json(send("GET", "/api/ingredient/receipt-item/" + receiptMovement.path("sourceId").asLong(),
                null, token)).path("storedQuantity").asInt());
        String other = "other_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of("userID", other,
                "username", "다른사용자", "email", other + "@example.com", "password", "StrongPass123!"), null).statusCode());
        String otherToken = json(send("POST", "/api/users/login", Map.of(
                "userID", other, "password", "StrongPass123!"), null)).path("token").asText();
        assertEquals(0, json(send("GET", "/api/ingredient/timeline?name=%EA%B0%84%EC%9E%A5&unit=ml",
                null, otherToken)).path("current").asInt());
        assertEquals(404, send("GET", "/api/ingredient/receipt-item/" + receiptMovement.path("sourceId").asLong(),
                null, otherToken).statusCode());

        Map<String, Object> used = Map.of("userID", userID, "items", List.of(
                Map.of("id", tofuId, "quantity", 300), Map.of("id", soyId, "quantity", 35)));
        String path = "/api/ingredient/consume-and-complete/" + firstPlanId;
        String key = "ledger_cook_" + UUID.randomUUID().toString().replace("-", "");
        assertEquals(200, sendWithKey("POST", path, used, token, key).statusCode());
        assertEquals(200, sendWithKey("POST", path, used, token, key).statusCode());
        JsonNode after = json(send("GET", "/api/ingredient/timeline?name=%EA%B0%84%EC%9E%A5&unit=ml", null, token));
        assertEquals(505, after.path("current").asInt());
        assertEquals(505, after.path("recorded").asInt());
        assertEquals(-35, after.path("movements").get(2).path("delta").asInt());
        assertEquals(firstPlanId, after.path("movements").get(2).path("sourceId").asLong());
        JsonNode remaining = json(send("GET", "/api/meal-plans/" + groupId, null, token));
        assertEquals(900002, remaining.path("nextDay").path("recipeId").asInt());
        assertEquals(20, mealLine(remaining.path("nextDay"), "간장").path("fromStock").asInt());
        assertEquals(485, mealLine(remaining.path("nextDay"), "간장").path("projectedTotal").asInt());
        JsonNode soyDifference = null;
        for (JsonNode difference : remaining.path("usageDifferences"))
            if ("간장".equals(difference.path("name").asText())) soyDifference = difference;
        assertNotNull(soyDifference);
        assertEquals(30, soyDifference.path("planned").asInt());
        assertEquals(35, soyDifference.path("actual").asInt());
        assertEquals(5, soyDifference.path("difference").asInt());
        assertEquals(485, after.path("current").asInt() -
                mealLine(remaining.path("nextDay"), "간장").path("fromStock").asInt());
    }

    private JsonNode mealLine(JsonNode day, String name) {
        for (JsonNode line : day.path("lines")) if (name.equals(line.path("name").asText())) return line;
        throw new AssertionError("재료를 찾지 못했어요: " + name);
    }

    @Test
    void anotherRecipePairSharesOneCarrotLotAcrossBothOrders() throws Exception {
        String userID = "carrot_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "다른요리", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "당근", "category", "채소", "quantity", 50, "unit", "g"), token).statusCode());
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
        JsonNode compared = json(send("POST", "/api/meal-preview/compare", Map.of(
                "firstRecipeId", 900008, "secondRecipeId", 900010,
                "firstServings", 2, "secondServings", 2, "firstDate", today), token));
        assertEquals(200, compared.path("_status").asInt());
        JsonNode a = compared.path("firstThenSecond").path("days");
        JsonNode b = compared.path("secondThenFirst").path("days");
        assertEquals(50, mealLine(a.get(0), "당근").path("fromStock").asInt());
        assertEquals(0, mealLine(a.get(1), "당근").path("fromStock").asInt());
        assertEquals(30, mealLine(b.get(0), "당근").path("fromStock").asInt());
        assertEquals(20, mealLine(b.get(1), "당근").path("fromStock").asInt());
    }

    @Test
    void cookingConsumesStockAndFinishesPlanTogether() throws Exception {
        String userID = "cook_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "요리검증", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        assertEquals(200, send("POST", "/api/ingredient/save", Map.of(
                "name", "간장", "category", "조미료", "quantity", 3, "unit", "ml"), token).statusCode());
        long ingredientId = json(send("GET", "/api/ingredient/list", null, token)).get(0).path("id").asLong();
        Map<String, Object> need = Map.of("name", "간장", "quantity", 2, "unit", "ml", "quantityConfirmed", true);
        long planId = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "cook_plan_" + UUID.randomUUID().toString().replace("-", ""),
                "recipeType", "public", "recipeId", 900002, "recipeTitle", "간장계란밥",
                "servings", 1, "items", List.of(), "needs", List.of(need)), token)).path("id").asLong();
        String path = "/api/ingredient/consume-and-complete/" + planId;
        Map<String, Object> tooMuch = Map.of("userID", userID, "items", List.of(Map.of("id", ingredientId, "quantity", 4)));
        assertEquals(400, sendWithKey("POST", path, tooMuch, token, "cook_bad_12345678").statusCode());
        assertEquals(3, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));
        assertEquals(1, json(send("GET", "/api/shopping-list/plans", null, token)).size());

        Map<String, Object> used = Map.of("userID", userID, "items", List.of(Map.of("id", ingredientId, "quantity", 2)));
        String key = "cook_good_12345678";
        assertTrue(json(sendWithKey("POST", path, used, token, key)).path("planCompleted").asBoolean());
        assertTrue(json(sendWithKey("POST", path, used, token, key)).path("planCompleted").asBoolean());
        assertEquals(1, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));
        assertEquals(0, json(send("GET", "/api/shopping-list/plans", null, token)).size());
        assertEquals(400, sendWithKey("POST", path, used, token, "cook_again_12345678").statusCode());
        assertEquals(1, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));
    }

    @Test
    void confirmedPackageAmountReconcilesShoppingAndInventory() throws Exception {
        String userID = "package_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "포장검증", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        JsonNode shopping = json(send("POST", "/api/shopping-list", Map.of(
                "name", "간장", "category", "조미료", "quantity", 10, "unit", "ml"), token));
        long shoppingId = shopping.path("id").asLong();
        Map<String, Object> need = Map.of("name", "간장", "quantity", 10, "unit", "ml", "quantityConfirmed", true);
        long planId = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "package_plan_" + UUID.randomUUID().toString().replace("-", ""),
                "recipeType", "public", "recipeId", 900002, "recipeTitle", "간장계란밥",
                "servings", 1, "items", List.of(), "needs", List.of(need)), token)).path("id").asLong();
        Map<String, Object> bottle = Map.of("name", "간장", "category", "조미료", "quantity", 1,
                "unit", "병", "storageLocation", "PANTRY", "shoppingItemId", shoppingId);
        assertEquals(400, send("POST", "/api/ingredient/receipt-batch", Map.of(
                "requestId", "package_missing_" + UUID.randomUUID().toString().replace("-", ""),
                "items", List.of(bottle)), token).statusCode());
        assertEquals(0, json(send("GET", "/api/ingredient/list", null, token)).size());
        Map<String, Object> measuredBottle = new java.util.HashMap<>(bottle);
        measuredBottle.put("contentAmount", 500);
        measuredBottle.put("contentUnit", "ml");
        assertEquals(1, json(send("POST", "/api/ingredient/receipt-batch", Map.of(
                "requestId", "package_verified_" + UUID.randomUUID().toString().replace("-", ""),
                "items", List.of(measuredBottle)), token)).path("savedCount").asInt());
        JsonNode inventory = json(send("GET", "/api/ingredient/list", null, token));
        assertEquals(1, inventory.size());
        assertEquals(500, inventory.get(0).path("quantity").asInt());
        assertEquals("ml", inventory.get(0).path("unit").asText());
        assertTrue(inventory.get(0).path("note").asText().contains("500ml"));
        JsonNode rows = json(send("GET", "/api/shopping-list", null, token));
        assertEquals(500, rows.get(0).path("quantity").asInt());
        assertFalse(rows.get(0).path("completedAt").isNull());
        long ingredientId = inventory.get(0).path("id").asLong();
        Map<String, Object> cooking = Map.of("userID", userID,
                "items", List.of(Map.of("id", ingredientId, "quantity", 10)));
        String cookKey = "package_cook_" + UUID.randomUUID().toString().replace("-", "");
        String cookPath = "/api/ingredient/consume-and-complete/" + planId;
        assertTrue(json(sendWithKey("POST", cookPath, cooking, token, cookKey)).path("planCompleted").asBoolean());
        assertTrue(json(sendWithKey("POST", cookPath, cooking, token, cookKey)).path("planCompleted").asBoolean());
        assertEquals(490, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));
        assertEquals(0, json(send("GET", "/api/shopping-list/plans", null, token)).size());
    }

    @Test
    void ingredientChangesAreSafeToRetry() throws Exception {
        String userID = "retry_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register", Map.of(
                "userID", userID, "username", "재시도", "email", userID + "@example.com",
                "password", "StrongPass123!"), null).statusCode());
        String token = json(send("POST", "/api/users/login", Map.of(
                "userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        Map<String, Object> apple = Map.of("name", "사과", "category", "과일", "quantity", 1, "unit", "개");
        String saveKey = "save_" + UUID.randomUUID().toString().replace("-", "");
        assertEquals(200, sendWithKey("POST", "/api/ingredient/save", apple, token, saveKey).statusCode());
        assertEquals(200, sendWithKey("POST", "/api/ingredient/save", apple, token, saveKey).statusCode());
        assertEquals(409, sendWithKey("POST", "/api/ingredient/save", Map.of(
                "name", "배", "category", "과일", "quantity", 1, "unit", "개"), token, saveKey).statusCode());
        JsonNode inventory = json(send("GET", "/api/ingredient/list", null, token));
        assertEquals(1, inventory.size());
        long id = inventory.get(0).path("id").asLong();
        String increaseKey = "increase_" + UUID.randomUUID().toString().replace("-", "");
        Map<String, Object> increase = Map.of("quantity", 2, "unit", "개");
        assertEquals(3, json(sendWithKey("POST", "/api/ingredient/increase/" + id,
                increase, token, increaseKey)).path("quantity").asInt());
        assertEquals(3, json(sendWithKey("POST", "/api/ingredient/increase/" + id,
                increase, token, increaseKey)).path("quantity").asInt());
        String consumeKey = "consume_" + UUID.randomUUID().toString().replace("-", "");
        Map<String, Object> consume = Map.of("userID", userID, "items", List.of(Map.of("id", id, "quantity", 1)));
        assertEquals(1, json(sendWithKey("POST", "/api/ingredient/consume", consume, token, consumeKey)).path("changed").asInt());
        assertEquals(1, json(sendWithKey("POST", "/api/ingredient/consume", consume, token, consumeKey)).path("changed").asInt());
        assertEquals(2, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), id));
    }

    @Test
    void accountInventoryReceiptAndRecipeFlow() throws Exception {
        String first = "flow_" + UUID.randomUUID().toString().substring(0, 8);
        String second = "flow_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(400, send("POST", "/api/users/register",
                Map.of("userID", "longpass", "username", "테스터", "password", "x".repeat(129),
                        "email", "longpass@example.com"), null).statusCode());
        assertEquals(400, send("POST", "/api/users/check-userID", Map.of("userID", "x"), null).statusCode());
        assertEquals(404, send("POST", "/api/users/find-id",
                Map.of("username", "", "phone", "", "recoveryCode", ""), null).statusCode());
        assertEquals(400, send("POST", "/api/users/recovery/reset", Map.of(), null).statusCode());
        assertEquals(401, send("POST", "/api/users/kakao-login", Map.of(), null).statusCode());
        JsonNode registration = json(send("POST", "/api/users/register",
                Map.of("userID", first, "username", "테스터", "password", "StrongPass123!",
                        "email", first + "@example.com", "phone", "010-1234-5678"), null));
        assertEquals(200, registration.path("_status").asInt());
        String recoveryCode = registration.path("recoveryCode").asText();
        assertFalse(recoveryCode.isBlank());
        assertEquals(first, send("POST", "/api/users/find-id",
                Map.of("username", "테스터", "phone", "01012345678", "recoveryCode", recoveryCode), null).body());
        JsonNode secondRegistration = json(send("POST", "/api/users/register",
                Map.of("userID", second, "username", "테스터", "password", "StrongPass123!",
                        "email", second + "@example.com", "phone", "010-1234-5678"), null));
        assertEquals(200, secondRegistration.path("_status").asInt());
        String secondRecoveryCode = secondRegistration.path("recoveryCode").asText();
        assertFalse(secondRecoveryCode.isBlank());
        assertEquals(second, send("POST", "/api/users/find-id",
                Map.of("username", "테스터", "phone", "01012345678", "recoveryCode", secondRecoveryCode), null).body());

        String token = json(send("POST", "/api/users/login",
                Map.of("userID", first, "password", "StrongPass123!"), null)).path("token").asText();
        String otherToken = json(send("POST", "/api/users/login",
                Map.of("userID", second, "password", "StrongPass123!"), null)).path("token").asText();
        assertEquals(401, send("GET", "/api/ingredient/list", null, null).statusCode());
        assertEquals(400, send("POST", "/api/users/login", mapper.nullNode(), null).statusCode());
        assertEquals(400, send("POST", "/api/users/change-password", mapper.nullNode(), token).statusCode());
        assertFalse(passwordService.matches("not-a-password", "pbkdf2$2147483647$c2FsdHNhbHQ=$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="));
        assertEquals(401, send("GET", "/api/barcodes", null, null).statusCode());
        assertEquals(200, send("POST", "/api/barcodes",
                Map.of("barcodeValue", "8801234567890", "userID", second), token).statusCode());
        JsonNode firstBarcodes = json(send("GET", "/api/barcodes", null, token));
        assertEquals(1, firstBarcodes.size());
        assertEquals(first, firstBarcodes.get(0).path("userID").asText());
        assertEquals(0, json(send("GET", "/api/barcodes", null, otherToken)).size());
        assertEquals(400, send("POST", "/api/barcodes",
                Map.of("barcodeValue", "x".repeat(129)), token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/save",
                Map.of("name", "", "category", "기타", "quantity", 1, "unit", "개"), token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/save",
                Map.of("name", "쌀", "category", "곡류", "quantity", 100001, "unit", "g"), token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/save",
                Map.of("name", "쌀", "category", "곡류", "quantity", 1, "unit", "상자"), token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/save",
                Map.of("name", "쌀", "category", "임의 분류", "quantity", 1, "unit", "개"), token).statusCode());

        assertEquals(200, send("POST", "/api/ingredient/save",
                Map.of("userID", second, "name", "달걀", "category", "유제품",
                        "quantity", 1, "unit", "개"), token).statusCode());
        JsonNode inventory = json(send("GET", "/api/ingredient/list", null, token));
        assertEquals(1, inventory.size());
        assertEquals(first, inventory.get(0).path("userID").asText());
        long ingredientId = inventory.get(0).path("id").asLong();
        assertEquals(0, json(send("GET", "/api/ingredient/list?userID=" + first, null, otherToken)).size());
        assertEquals(403, send("DELETE", "/api/ingredient/delete/" + ingredientId, null, otherToken).statusCode());
        assertEquals(3, json(send("POST", "/api/ingredient/increase/" + ingredientId,
                Map.of("quantity", 2, "unit", "개"), token)).path("quantity").asInt());

        String requestId = "receipt_" + UUID.randomUUID().toString().replace("-", "");
        Map<String, Object> receipt = Map.of("requestId", requestId, "items", List.of(
                Map.of("name", "우유", "category", "유제품", "quantity", 2, "unit", "팩"),
                Map.of("name", "두부", "category", "기타", "quantity", 1, "unit", "개")));
        assertEquals(400, send("POST", "/api/ingredient/receipt-batch",
                Map.of("requestId", "receipt_invalid_1", "items", List.of(
                        Map.of("name", "쌀", "category", "곡류", "quantity", 100001, "unit", "g"))), token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/receipt-batch",
                Map.of("requestId", "receipt_invalid_2", "items", List.of(
                        Map.of("name", "우유", "category", "미분류", "quantity", 1, "unit", "팩"))), token).statusCode());
        assertEquals(2, json(send("POST", "/api/ingredient/receipt-batch", receipt, token))
                .path("savedCount").asInt());
        Map<String, Object> reorderedReceipt = Map.of("requestId", requestId, "items", List.of(
                Map.of("name", "두부", "category", "기타", "quantity", 1, "unit", "개"),
                Map.of("name", "우유", "category", "유제품", "quantity", 2, "unit", "팩")));
        assertEquals(2, json(send("POST", "/api/ingredient/receipt-batch", reorderedReceipt, token))
                .path("savedCount").asInt());
        Map<String, Object> changedReceipt = Map.of("requestId", requestId, "items", List.of(
                Map.of("name", "우유", "category", "유제품", "quantity", 3, "unit", "팩"),
                Map.of("name", "두부", "category", "기타", "quantity", 1, "unit", "개")));
        var changedReceiptResponse = send("POST", "/api/ingredient/receipt-batch", changedReceipt, token);
        assertEquals(409, changedReceiptResponse.statusCode());
        assertTrue(json(changedReceiptResponse).path("message").asText().contains("새로고침"));
        String legacyRequestId = "legacy_" + UUID.randomUUID().toString().replace("-", "");
        ReceiptImport legacyImport = new ReceiptImport();
        legacyImport.setUserID(first);
        legacyImport.setRequestId(legacyRequestId);
        legacyImport.setSavedCount(1);
        receiptImports.saveAndFlush(legacyImport);
        Map<String, Object> legacyReceipt = Map.of("requestId", legacyRequestId, "items", List.of(
                Map.of("name", "우유", "category", "유제품", "quantity", 2, "unit", "팩")));
        assertEquals(409, send("POST", "/api/ingredient/receipt-batch", legacyReceipt, token).statusCode());
        assertEquals(3, json(send("GET", "/api/ingredient/list", null, token)).size());
        String concurrentRequestId = "receipt_" + UUID.randomUUID().toString().replace("-", "");
        Map<String, Object> concurrentReceipt = Map.of("requestId", concurrentRequestId, "items", List.of(
                Map.of("name", "사과", "category", "과일", "quantity", 1, "unit", "개")));
        var saveA = CompletableFuture.supplyAsync(() -> sendUncheckedWithToken(
                "POST", "/api/ingredient/receipt-batch", concurrentReceipt, token));
        var saveB = CompletableFuture.supplyAsync(() -> sendUncheckedWithToken(
                "POST", "/api/ingredient/receipt-batch", concurrentReceipt, token));
        assertEquals(200, saveA.join().statusCode());
        assertEquals(200, saveB.join().statusCode());
        assertEquals(4, json(send("GET", "/api/ingredient/list", null, token)).size());
        assertEquals(401, send("POST", "/api/ai/recipes/by-ingredients", List.of("달걀"), null).statusCode());
        JsonNode recommendations = json(send("POST", "/api/ai/recipes/by-ingredients",
                List.of("달걀"), token));
        assertTrue(recommendations.isArray());
        assertTrue(recommendations.size() > 0);
        assertTrue(recommendations.toString().contains("달걀") || recommendations.toString().contains("계란"));
        assertEquals(400, send("POST", "/api/ai/recipes/by-ingredients",
                Collections.nCopies(51, "달걀"), token).statusCode());
        assertEquals(400, send("POST", "/api/ai/recipes/by-ingredients",
                List.of("x".repeat(81)), token).statusCode());
        JsonNode searchResults = json(send("GET", "/api/recipes/search?keyword=%EA%B9%80%EC%B9%98", null, null));
        assertTrue(searchResults.isArray());
        assertTrue(searchResults.toString().contains("김치볶음밥"));
        assertEquals(400, send("GET", "/api/recipes/not-a-number", null, null).statusCode());
        assertEquals(400, send("GET", "/api/recipes/today-more?page=0&size=10", null, null).statusCode());
        assertEquals(400, send("GET", "/api/recipes/popular-more?page=1&size=999", null, null).statusCode());
        assertEquals(400, send("GET", "/api/recipes/search?keyword=" + "x".repeat(81), null, null).statusCode());
        JsonNode today = json(send("GET", "/api/recipes/today", null, null));
        JsonNode todayMore = json(send("GET", "/api/recipes/today-more?page=1&size=10", null, null));
        assertEquals(4, today.size());
        for (int i = 0; i < today.size(); i++) {
            assertEquals(today.get(i).path("rcpSno").asLong(), todayMore.get(i).path("rcpSno").asLong());
        }
        JsonNode popular = json(send("GET", "/api/recipes/popular?page=1&size=4", null, null));
        JsonNode popularMore = json(send("GET", "/api/recipes/popular-more?page=1&size=10", null, null));
        assertEquals(4, popular.size());
        for (int i = 0; i < popular.size(); i++) {
            assertEquals(popular.get(i).path("rcpSno").asLong(), popularMore.get(i).path("rcpSno").asLong());
        }
        JsonNode viewedRecipe = searchResults.get(0);
        long viewedRecipeId = viewedRecipe.path("rcpSno").asLong();
        String viewedRecipeTitle = viewedRecipe.path("rcpTtl").asText();
        assertEquals(200, send("POST", "/api/recipe-history/save?userID=" + first
                + "&title=위조한%20제목&recipeId=" + viewedRecipeId + "&imageUrl=https%3A%2F%2Fevil.example%2Ffake.jpg",
                null, token).statusCode());
        assertEquals(200, send("POST", "/api/recipe-history/save?userID=" + first
                + "&recipeId=" + viewedRecipeId, null, token).statusCode());
        JsonNode history = json(send("GET", "/api/recipe-history/" + first, null, token));
        assertEquals(1, history.size());
        assertEquals(viewedRecipeTitle, history.get(0).path("title").asText());
        assertEquals(400, send("POST", "/api/recipe-history/save?userID=" + first
                + "&recipeId=not-a-number", null, token).statusCode());
        JsonNode categories = json(send("GET", "/api/ai/recipes/categorized", null, null));
        assertTrue(categories.has("재료별 요리"));

        assertEquals(403, send("POST", "/api/ingredient/consume",
                Map.of("userID", second, "items", List.of(Map.of("id", ingredientId, "quantity", 1))),
                token).statusCode());
        assertEquals(400, send("POST", "/api/ingredient/consume",
                Map.of("userID", first, "items", List.of(Map.of("id", ingredientId, "quantity", 4))),
                token).statusCode());
        assertEquals(3, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));
        assertEquals(1, json(send("POST", "/api/ingredient/consume",
                Map.of("userID", first, "items", List.of(Map.of("id", ingredientId, "quantity", 1))),
                token)).path("changed").asInt());
        assertEquals(2, quantityFor(json(send("GET", "/api/ingredient/list", null, token)), ingredientId));

        assertEquals(400, send("POST", "/api/user-recipes/create",
                Map.of("title", "x".repeat(151), "ingredients", "재료", "steps", "조리"), token).statusCode());
        assertEquals(400, send("POST", "/api/user-recipes/create",
                Map.of("title", "잘못된 사진", "ingredients", "재료", "steps", "조리",
                        "imageBase64", "c3Zn", "imageMimeType", "image/svg+xml"), token).statusCode());
        JsonNode recipe = json(send("POST", "/api/user-recipes/create",
                Map.of("title", "달걀 요리", "ingredients", "달걀, 소금", "steps", "달걀을 익힌다.",
                        "imageBase64", "dGVzdA==", "imageMimeType", "image/png"), token));
        long recipeId = recipe.path("id").asLong();
        assertTrue(recipeId > 0);
        JsonNode cookbook = json(send("GET", "/api/user-recipes/list", null, token));
        assertTrue(cookbook.get(0).path("hasImage").asBoolean());
        assertFalse(cookbook.get(0).has("imageBase64"));
        assertEquals("dGVzdA==", json(send("GET", "/api/user-recipes/" + recipeId, null, token))
                .path("imageBase64").asText());
        assertEquals("image/png", json(send("GET", "/api/user-recipes/" + recipeId, null, token))
                .path("imageMimeType").asText());
        assertEquals(403, send("GET", "/api/user-recipes/" + recipeId, null, otherToken).statusCode());
        assertEquals("달걀 요리", json(send("GET", "/api/user-recipes/" + recipeId, null, token))
                .path("title").asText());
        assertEquals(200, send("PUT", "/api/user-recipes/" + recipeId,
                Map.of("title", "수정한 달걀 요리", "ingredients", "달걀, 소금", "steps", "달걀을 굽는다."),
                token).statusCode());
        assertEquals("수정한 달걀 요리", json(send("GET", "/api/user-recipes/" + recipeId, null, token))
                .path("title").asText());

        JsonNode reset = json(send("POST", "/api/users/recovery/reset",
                Map.of("userID", first, "recoveryCode", recoveryCode, "newPassword", "NewStrongPass456!"), null));
        assertFalse(reset.path("recoveryCode").asText().isBlank());
        assertEquals(401, send("GET", "/api/ingredient/list", null, token).statusCode());
        String newToken = json(send("POST", "/api/users/login",
                Map.of("userID", first, "password", "NewStrongPass456!"), null)).path("token").asText();
        assertEquals(400, send("PUT", "/api/users/profile",
                Map.of("username", "새 이름", "email", first + "@example.com", "birthdate", "2026-99-99"), newToken).statusCode());
        assertEquals(200, send("PUT", "/api/users/profile",
                Map.of("username", "새 이름", "email", second + "@example.com"), newToken).statusCode());
        assertEquals(200, send("PUT", "/api/users/profile",
                Map.of("username", "새 이름", "email", first + "@example.com", "birthdate", "1998-04-15"), newToken).statusCode());
        assertEquals("새 이름", json(send("GET", "/api/mypage/me", null, newToken))
                .path("username").asText());
        assertEquals("1998-04-15", json(send("GET", "/api/mypage/me", null, newToken))
                .path("birthdate").asText());
        assertEquals(200, send("POST", "/api/users/logout", null, newToken).statusCode());
        assertEquals(401, send("GET", "/api/ingredient/list", null, newToken).statusCode());
    }

    @Test
    void recoveryCodeCannotRotateTwiceConcurrently() throws Exception {
        String userID = "recovery_" + UUID.randomUUID().toString().substring(0, 8);
        String code = json(send("POST", "/api/users/register",
                Map.of("userID", userID, "username", "복구 테스트", "password", "StrongPass123!",
                        "email", userID + "@example.com"), null)).path("recoveryCode").asText();

        var first = CompletableFuture.supplyAsync(() -> sendUnchecked("POST", "/api/users/recovery/reset",
                Map.of("userID", userID, "recoveryCode", code, "newPassword", "FirstStrong456!")));
        var second = CompletableFuture.supplyAsync(() -> sendUnchecked("POST", "/api/users/recovery/reset",
                Map.of("userID", userID, "recoveryCode", code, "newPassword", "SecondStrong456!")));
        int firstStatus = first.join().statusCode();
        int secondStatus = second.join().statusCode();
        assertTrue((firstStatus == 200 && secondStatus == 401) || (firstStatus == 401 && secondStatus == 200));
    }

    @Test
    void concurrentInventoryConsumptionCannotOverspend() throws Exception {
        String userID = "stock_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register",
                Map.of("userID", userID, "username", "재고 동시성", "password", "StrongPass123!",
                        "email", userID + "@example.com"), null).statusCode());
        String token = json(send("POST", "/api/users/login",
                Map.of("userID", userID, "password", "StrongPass123!"), null)).path("token").asText();
        assertEquals(200, send("POST", "/api/ingredient/save",
                Map.of("name", "테스트 감자", "category", "채소", "quantity", 5, "unit", "개"), token).statusCode());
        long ingredientId = json(send("GET", "/api/ingredient/list", null, token)).get(0).path("id").asLong();

        Map<String, Object> consumeFour = Map.of("userID", userID, "items", List.of(Map.of("id", ingredientId, "quantity", 4)));
        Map<String, Object> consumeThree = Map.of("userID", userID, "items", List.of(Map.of("id", ingredientId, "quantity", 3)));
        var first = CompletableFuture.supplyAsync(() -> sendUncheckedWithToken(
                "POST", "/api/ingredient/consume", consumeFour, token));
        var second = CompletableFuture.supplyAsync(() -> sendUncheckedWithToken(
                "POST", "/api/ingredient/consume", consumeThree, token));
        int firstStatus = first.join().statusCode();
        int secondStatus = second.join().statusCode();
        assertTrue((firstStatus == 200 && secondStatus == 400) || (firstStatus == 400 && secondStatus == 200));

        JsonNode remaining = json(send("GET", "/api/ingredient/list", null, token));
        assertEquals(1, remaining.size());
        int quantity = remaining.get(0).path("quantity").asInt();
        assertTrue(quantity == 1 || quantity == 2);
    }

    @Test
    void shoppingPlansKeepQuantitiesPurchasesAndReceiptLinksSeparate() throws Exception {
        String userID = "shop_" + UUID.randomUUID().toString().substring(0, 8);
        assertEquals(200, send("POST", "/api/users/register",
                Map.of("userID", userID, "username", "장보기 테스트", "password", "StrongPass123!",
                        "email", userID + "@example.com"), null).statusCode());
        String token = json(send("POST", "/api/users/login",
                Map.of("userID", userID, "password", "StrongPass123!"), null)).path("token").asText();

        Map<String, Object> twoOnions = Map.of("name", "양파", "quantity", 2, "unit", "개", "quantityConfirmed", true);
        JsonNode firstPlan = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "plan_first_12345", "recipeType", "public", "recipeId", 101,
                "recipeTitle", "첫 번째 요리", "items", List.of(twoOnions), "needs", List.of(twoOnions)), token));
        assertEquals(200, firstPlan.path("_status").asInt());
        long firstPlanId = firstPlan.path("id").asLong();
        assertEquals(firstPlanId, json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "plan_first_12345", "recipeType", "public", "recipeId", 101,
                "recipeTitle", "첫 번째 요리", "items", List.of(twoOnions), "needs", List.of(twoOnions)), token)).path("id").asLong());
        assertEquals(400, send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "plan_first_12345", "recipeType", "public", "recipeId", 101,
                "recipeTitle", "첫 번째 요리", "items", List.of(), "needs", List.of(twoOnions)), token).statusCode());
        Map<String, Object> oneOnion = Map.of("name", "양파", "quantity", 1, "unit", "개", "quantityConfirmed", true);
        long secondPlanId = json(send("POST", "/api/shopping-list/plans", Map.of(
                "requestId", "plan_second_12345", "recipeType", "public", "recipeId", 102,
                "recipeTitle", "두 번째 요리", "items", List.of(oneOnion), "needs", List.of(oneOnion)), token))
                .path("id").asLong();
        JsonNode rows = json(send("GET", "/api/shopping-list", null, token));
        assertEquals(2, rows.size());
        long firstItemId = rows.get(0).path("planId").asLong() == firstPlanId
                ? rows.get(0).path("id").asLong() : rows.get(1).path("id").asLong();
        JsonNode partial = json(send("POST", "/api/shopping-list/" + firstItemId + "/purchase-details",
                Map.of("actualName", "양파", "actualQuantity", 1), token));
        assertEquals(2, partial.size());
        assertTrue(partial.get(0).path("purchased").asBoolean());
        assertFalse(partial.get(1).path("purchased").asBoolean());
        long remainderId = partial.get(1).path("id").asLong();

        long newTripId = json(send("POST", "/api/shopping-list/trips/start", null, token)).path("id").asLong();
        rows = json(send("GET", "/api/shopping-list", null, token));
        for (JsonNode row : rows) {
            if (!row.path("purchased").asBoolean()) assertEquals(newTripId, row.path("tripId").asLong());
        }
        assertEquals(200, send("DELETE", "/api/shopping-list/plans/" + secondPlanId, null, token).statusCode());
        rows = json(send("GET", "/api/shopping-list", null, token));
        assertEquals(2, rows.size());

        Map<String, Object> receipt = Map.of("requestId", "receipt_shopping_12345", "items", List.of(Map.of(
                "name", "양파", "category", "채소", "quantity", 1, "unit", "개",
                "storageLocation", "PANTRY", "shoppingItemId", remainderId)));
        assertEquals(1, json(send("POST", "/api/ingredient/receipt-batch", receipt, token)).path("savedCount").asInt());
        assertEquals(1, json(send("POST", "/api/ingredient/receipt-batch", receipt, token)).path("savedCount").asInt());
        assertEquals(1, json(send("GET", "/api/ingredient/list", null, token)).size());
        rows = json(send("GET", "/api/shopping-list", null, token));
        for (JsonNode row : rows) if (row.path("id").asLong() == remainderId) {
            assertTrue(row.path("purchased").asBoolean());
            assertEquals("PANTRY", row.path("storageLocation").asText());
            assertTrue(row.path("fridgeIngredientId").asLong() > 0);
        }
        assertEquals(200, send("POST", "/api/shopping-list/plans/" + firstPlanId + "/cooked", null, token).statusCode());
        assertEquals(0, json(send("GET", "/api/shopping-list/plans/needs", null, token)).size());

        JsonNode milk = json(send("POST", "/api/shopping-list", Map.of("name", "우유"), token));
        assertEquals(200, send("PATCH", "/api/shopping-list/" + milk.path("id").asLong(),
                Map.of("purchased", true), token).statusCode());
        assertEquals(200, send("POST", "/api/shopping-list/batch",
                Map.of("names", List.of("우유"), "recipeTitle", "새 요리"), token).statusCode());
        rows = json(send("GET", "/api/shopping-list", null, token));
        assertEquals(2, countNamed(rows, "우유"));
        long pendingMilkId = 0;
        for (JsonNode row : rows) if ("우유".equals(row.path("name").asText()) && !row.path("purchased").asBoolean())
            pendingMilkId = row.path("id").asLong();
        assertTrue(pendingMilkId > 0);
        assertEquals(200, send("PATCH", "/api/shopping-list/purchase-batch",
                Map.of("ids", List.of(pendingMilkId), "purchased", true), token).statusCode());
        assertEquals(200, send("POST", "/api/shopping-list/complete-batch",
                Map.of("items", List.of(Map.of("id", pendingMilkId, "storageLocation", "PANTRY"))), token).statusCode());
        rows = json(send("GET", "/api/shopping-list", null, token));
        for (JsonNode row : rows) if (row.path("id").asLong() == pendingMilkId)
            assertEquals("PANTRY", row.path("storageLocation").asText());

        JsonNode plannedSoySauce = json(send("POST", "/api/shopping-list", Map.of("name", "간장",
                "category", "조미료", "quantity", 10, "unit", "ml"), token));
        long soySauceId = plannedSoySauce.path("id").asLong();
        assertEquals(200, send("PATCH", "/api/shopping-list/" + soySauceId,
                Map.of("purchased", true), token).statusCode());
        assertEquals(200, send("POST", "/api/shopping-list/complete-batch", Map.of("items", List.of(Map.of(
                "id", soySauceId, "storageLocation", "PANTRY", "quantity", 2, "unit", "병",
                "contentAmount", 500, "contentUnit", "ml"))), token).statusCode());
        JsonNode inventory = json(send("GET", "/api/ingredient/list", null, token));
        assertTrue(java.util.stream.StreamSupport.stream(inventory.spliterator(), false)
                .anyMatch(row -> "간장".equals(row.path("name").asText())
                        && row.path("quantity").asInt() == 1000 && "ml".equals(row.path("unit").asText())));

        JsonNode seaweed = json(send("POST", "/api/shopping-list", Map.of("name", "김가루"), token));
        long seaweedId = seaweed.path("id").asLong();
        assertEquals(200, send("PATCH", "/api/shopping-list/" + seaweedId,
                Map.of("purchased", true), token).statusCode());
        assertEquals(200, send("POST", "/api/shopping-list/" + seaweedId + "/complete",
                Map.of("storageLocation", "PANTRY", "category", "기타", "quantity", 1,
                        "unit", "개", "expirationDate", "2030-12-01"), token).statusCode());
        JsonNode storedIngredients = json(send("GET", "/api/ingredient/list", null, token));
        boolean seaweedWithDate = false;
        for (JsonNode ingredient : storedIngredients) {
            if ("김가루".equals(ingredient.path("name").asText())) {
                seaweedWithDate = "PANTRY".equals(ingredient.path("storageLocation").asText())
                        && "2030-12-01".equals(ingredient.path("expirationDate").asText());
            }
        }
        assertTrue(seaweedWithDate);
        JsonNode eggs = json(send("POST", "/api/shopping-list", Map.of("name", "계란"), token));
        assertEquals("달걀·난류", eggs.path("category").asText());
    }

    private int countNamed(JsonNode rows, String name) {
        int count = 0;
        for (JsonNode row : rows) if (name.equals(row.path("name").asText())) count++;
        return count;
    }

    private HttpResponse<String> sendUnchecked(String method, String path, Object body) {
        try {
            return send(method, path, body, null);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private HttpResponse<String> sendUncheckedWithToken(String method, String path, Object body, String token) {
        try {
            return send(method, path, body, token);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    private HttpResponse<String> send(String method, String path, Object body, String token) throws Exception {
        return sendWithKey(method, path, body, token, null);
    }

    private HttpResponse<String> sendWithKey(String method, String path, Object body, String token, String key) throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (method.equals("POST") && (path.equals("/api/ingredient/save")
                || path.equals("/api/ingredient/consume") || path.startsWith("/api/ingredient/consume-and-complete/")
                || path.startsWith("/api/ingredient/increase/")))
            request.header("Idempotency-Key", key == null ? "test_" + java.util.UUID.randomUUID().toString().replace("-", "") : key);
        if (body == null) request.method(method, HttpRequest.BodyPublishers.noBody());
        else request.header("Content-Type", "application/json")
                .method(method, HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)));
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private int quantityFor(JsonNode inventory, long ingredientId) {
        for (JsonNode item : inventory) {
            if (item.path("id").asLong() == ingredientId) return item.path("quantity").asInt();
        }
        throw new AssertionError("재료를 찾을 수 없습니다: " + ingredientId);
    }

    private JsonNode json(HttpResponse<String> response) throws Exception {
        JsonNode node = mapper.readTree(response.body());
        if (node.isObject()) ((com.fasterxml.jackson.databind.node.ObjectNode) node).put("_status", response.statusCode());
        return node;
    }
}
