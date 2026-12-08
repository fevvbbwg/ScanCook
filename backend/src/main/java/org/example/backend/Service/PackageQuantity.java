package org.example.backend.Service;

import java.util.Set;

public final class PackageQuantity {
    public record Resolved(int quantity, String unit, String description) {}

    private PackageQuantity() {}

    public static Resolved resolve(int quantity, String unit, Integer contentAmount, String contentUnit) {
        if (contentAmount == null && (contentUnit == null || contentUnit.isBlank()))
            return new Resolved(quantity, unit, "");
        if (!Set.of("팩", "봉", "병", "통").contains(unit) || contentAmount == null
                || !Set.of("g", "ml").contains(contentUnit == null ? "" : contentUnit))
            throw new IllegalArgumentException("포장 단위와 내용량을 함께 확인해 주세요.");
        long total = (long) quantity * contentAmount;
        if (quantity < 1 || contentAmount < 1 || total > 100000)
            throw new IllegalArgumentException("확인한 총 내용량은 1~100000g/ml로 입력해 주세요.");
        return new Resolved((int) total, contentUnit,
                "포장 확인: " + quantity + unit + " · " + contentAmount + contentUnit + "/" + unit);
    }
}
