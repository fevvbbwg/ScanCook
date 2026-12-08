package org.example.backend.Service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.example.backend.Entity.IngredientMutation;
import org.example.backend.Repository.IngredientMutationRepository;
import org.example.backend.Repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.function.IntSupplier;

@Service
public class IngredientMutationService {
    private final IngredientMutationRepository mutations;
    private final UserRepository users;
    private final ObjectMapper mapper;

    public IngredientMutationService(IngredientMutationRepository mutations, UserRepository users, ObjectMapper mapper) {
        this.mutations = mutations;
        this.users = users;
        this.mapper = mapper;
    }

    @Transactional
    public int execute(String userID, String kind, String requestId, Object payload, IntSupplier action) {
        if (requestId == null || !requestId.matches("[A-Za-z0-9_-]{8,80}"))
            throw new IllegalArgumentException("요청 ID를 확인해 주세요.");
        String hash = fingerprint(payload);
        users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾지 못했어요."));
        var previous = mutations.findByUserIDAndKindAndRequestId(userID, kind, requestId);
        if (previous.isPresent()) {
            if (previous.get().getPayloadHash().equals(hash)) return previous.get().getResultValue();
            throw new ResponseStatusException(HttpStatus.CONFLICT, "같은 요청 ID로 다른 내용을 저장할 수 없어요. 목록을 새로고침해 주세요.");
        }
        int value = action.getAsInt();
        IngredientMutation mutation = new IngredientMutation();
        mutation.setUserID(userID);
        mutation.setKind(kind);
        mutation.setRequestId(requestId);
        mutation.setPayloadHash(hash);
        mutation.setResultValue(value);
        mutations.save(mutation);
        return value;
    }

    private String fingerprint(Object payload) {
        try {
            byte[] bytes = mapper.writeValueAsString(payload).getBytes(StandardCharsets.UTF_8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (JsonProcessingException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("요청 내용을 확인할 수 없습니다.", error);
        }
    }
}
