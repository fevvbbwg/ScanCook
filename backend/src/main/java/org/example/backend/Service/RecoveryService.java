package org.example.backend.Service;

import org.example.backend.Entity.User;
import org.example.backend.Repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Base64;

@Service
public class RecoveryService {
    private final UserRepository users;
    private final PasswordService passwords;
    private final SecureRandom random = new SecureRandom();

    public RecoveryService(UserRepository users, PasswordService passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    @Transactional
    public String rotate(String userID) {
        User user = users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("계정을 찾을 수 없습니다."));
        String code = newCode();
        user.setRecoveryCodeHash(passwords.hash(code));
        users.save(user);
        return code;
    }

    @Transactional
    public String ensureCode(String userID) {
        User user = users.findByIdForUpdate(userID).orElseThrow();
        return user.getRecoveryCodeHash() == null ? rotate(userID) : null;
    }

    @Transactional
    public String reset(String userID, String code, String newPassword) {
        if (userID == null || userID.isBlank() || code == null || code.isBlank()) {
            throw new IllegalArgumentException("복구 정보를 확인해 주세요.");
        }
        User user = users.findByIdForUpdate(userID).orElseThrow(() -> new IllegalArgumentException("복구 정보를 확인해 주세요."));
        if (user.getRecoveryCodeHash() == null || !passwords.matches(code, user.getRecoveryCodeHash())) {
            throw new IllegalArgumentException("복구 정보를 확인해 주세요.");
        }
        user.setPassword(passwords.hash(newPassword));
        user.setAuthVersion((user.getAuthVersion() == null ? 0 : user.getAuthVersion()) + 1);
        String nextCode = newCode();
        user.setRecoveryCodeHash(passwords.hash(nextCode));
        users.save(user);
        return nextCode;
    }

    private String newCode() {
        byte[] bytes = new byte[18];
        random.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
