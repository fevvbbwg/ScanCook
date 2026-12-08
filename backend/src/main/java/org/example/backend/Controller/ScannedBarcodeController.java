package org.example.backend.Controller;


import org.example.backend.Entity.ScannedBarcode;
import org.example.backend.Service.ScannedBarcodeService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/barcodes")
public class ScannedBarcodeController {

    private final ScannedBarcodeService service;

    public ScannedBarcodeController(ScannedBarcodeService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<?> saveBarcode(@RequestBody ScannedBarcode barcode,
                                         @RequestAttribute("authenticatedUserID") String userID) {
        if (barcode.getBarcodeValue() == null || barcode.getBarcodeValue().isBlank()
                || barcode.getBarcodeValue().length() > 128) {
            return ResponseEntity.badRequest().body(java.util.Map.of("message", "바코드 값은 1~128자로 입력해 주세요."));
        }
        return ResponseEntity.ok(service.save(new ScannedBarcode(barcode.getBarcodeValue().trim(), userID)));
    }

    @GetMapping
    public ResponseEntity<List<ScannedBarcode>> getUserBarcodes(
            @RequestAttribute("authenticatedUserID") String userID) {
        return ResponseEntity.ok(service.getByUserID(userID));
    }
}
