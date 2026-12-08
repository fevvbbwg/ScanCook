package org.example.backend.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;

import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class RecipeAdaptationModelTests {
    @Test
    void sendsStructuredRequestAndReadsCompletedOutput() throws Exception {
        ObjectMapper json = new ObjectMapper();
        AtomicReference<JsonNode> received = new AtomicReference<>();
        AtomicReference<String> authorization = new AtomicReference<>();
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/v1/responses", exchange -> {
            authorization.set(exchange.getRequestHeaders().getFirst("Authorization"));
            received.set(json.readTree(exchange.getRequestBody()));
            String output = json.writeValueAsString(java.util.Map.of("status", "completed", "output",
                    List.of(java.util.Map.of("content", List.of(java.util.Map.of("type", "output_text",
                            "text", json.writeValueAsString(java.util.Map.of("reason", "마지막에 참기름을 넣어요.",
                                    "steps", List.of("달걀을 익혀 밥에 올려요.", "간장과 참기름을 넣어요.")))))))));
            byte[] bytes = output.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var body = exchange.getResponseBody()) { body.write(bytes); }
        });
        server.start();
        try {
            var model = new RecipeAdaptationModel(json, "test-key", "gpt-4o-mini",
                    URI.create("http://localhost:" + server.getAddress().getPort() + "/v1/responses"));
            var result = model.rewrite("간장계란밥", "밥에 버터와 달걀을 올린다.", "버터", "참기름", 1,
                    List.of(new RecipeAdaptationModel.IngredientUse("밥", 1, "팩", 1, 0, 0, 0),
                            new RecipeAdaptationModel.IngredientUse("참기름", 10, "ml", 10, 0, 0, 0)),
                    "참기름은 마지막에 넣는다.");
            assertEquals("마지막에 참기름을 넣어요.", result.reason());
            assertEquals(2, result.steps().size());
            assertEquals("Bearer test-key", authorization.get());
            assertFalse(received.get().path("store").asBoolean());
            assertEquals("json_schema", received.get().path("text").path("format").path("type").asText());
            assertTrue(received.get().path("input").toString().contains("허용 재료"));
            assertTrue(received.get().path("input").toString().contains("참기름 필요 10ml"));
        } finally { server.stop(0); }
    }
}
