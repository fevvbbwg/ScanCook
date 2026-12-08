package org.example.backend.Controller;

import org.example.backend.Dto.ReceiptBatchRequest;
import org.example.backend.Service.ReceiptImportService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/ingredient/receipt-batch")
public class ReceiptImportController {
    private final ReceiptImportService service;

    public ReceiptImportController(ReceiptImportService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<?> save(@RequestAttribute("authenticatedUserID") String userID,
                                  @RequestBody ReceiptBatchRequest request) {
        try {
            return ResponseEntity.ok(Map.of("savedCount", service.save(userID, request)));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        } catch (ResponseStatusException exception) {
            return ResponseEntity.status(exception.getStatusCode())
                    .body(Map.of("message", exception.getReason() == null
                            ? "영수증 저장 요청을 확인해 주세요." : exception.getReason()));
        }
    }
}
