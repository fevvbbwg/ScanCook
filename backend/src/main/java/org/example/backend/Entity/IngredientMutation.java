package org.example.backend.Entity;

import jakarta.persistence.*;

@Entity
@Table(name = "ingredient_mutation", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "kind", "request_id"}))
public class IngredientMutation {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "user_id", nullable = false, length = 100)
    private String userID;
    @Column(nullable = false, length = 20)
    private String kind;
    @Column(name = "request_id", nullable = false, length = 80)
    private String requestId;
    @Column(name = "payload_hash", nullable = false, length = 64)
    private String payloadHash;
    @Column(name = "result_value", nullable = false)
    private int resultValue;

    public String getPayloadHash() { return payloadHash; }
    public int getResultValue() { return resultValue; }
    public void setUserID(String value) { userID = value; }
    public void setKind(String value) { kind = value; }
    public void setRequestId(String value) { requestId = value; }
    public void setPayloadHash(String value) { payloadHash = value; }
    public void setResultValue(int value) { resultValue = value; }
}
