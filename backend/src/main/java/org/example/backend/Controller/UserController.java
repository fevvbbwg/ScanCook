package org.example.backend.Controller;

import lombok.RequiredArgsConstructor;
import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.KakaoLoginService;
import org.example.backend.Service.AuthTokenService;
import org.example.backend.Service.PasswordService;
import org.example.backend.Service.RecoveryService;
import org.example.backend.Service.UserService;
import org.example.backend.Dto.ChangePasswordRequest;
import org.example.backend.Dto.LoginDTO;
import org.example.backend.Dto.UserDTO;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;


@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;
    private final UserService userService; // final로 선언하여 생성자를 통해 주입 받도록
    private final KakaoLoginService kakaoLoginService;
    private final AuthTokenService tokens;
    private final PasswordService passwords;
    private final RecoveryService recovery;


    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody UserDTO userDTO) {
        if (userDTO == null) return ResponseEntity.badRequest().body(Map.of("success", false, "message", "가입 정보를 확인해 주세요."));
        try {
            userService.register(userDTO);
            String recoveryCode = recovery.rotate(userDTO.getUserID());
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "회원가입 성공",
                    "recoveryCode", recoveryCode
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", e.getMessage()));
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity
                    .status(HttpStatus.CONFLICT)
                    .body(Map.of(
                            "success", false,
                            "message", "이미 존재하는 아이디입니다."
                    ));
        } catch (Exception e) {
            return ResponseEntity
                    .status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of(
                            "success", false,
                            "message", "서버 오류가 발생했습니다."
                    ));
        }
    }

    @PostMapping("/find-id")
    public ResponseEntity<String> findUserId(@RequestBody Map<String, String> request) {
        if (request == null || request.get("username") == null || request.get("username").isBlank()
                || request.get("phone") == null || request.get("phone").isBlank()
                || request.get("recoveryCode") == null || request.get("recoveryCode").isBlank()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body("복구 정보를 확인해 주세요.");
        }
        try {
            String username = request.get("username");
            String phone = request.get("phone");

            String code = request.get("recoveryCode");
            var user = userRepository.findByUsernameAndPhoneInOrderByUserIDAsc(
                            username, phoneCandidates(phone)).stream()
                    .filter(candidate -> candidate.getRecoveryCodeHash() != null
                            && passwords.matches(code, candidate.getRecoveryCodeHash()))
                    .findFirst().orElse(null);
            if (user == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body("복구 정보를 확인해 주세요.");
            }
            return ResponseEntity.ok(user.getUserID());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("서버 오류가 발생했습니다.");
        }
    }

    private java.util.List<String> phoneCandidates(String rawPhone) {
        if (rawPhone == null) return java.util.List.of();
        String trimmed = rawPhone.trim();
        String digits = trimmed.replaceAll("\\D", "");
        var candidates = new LinkedHashSet<String>();
        if (!trimmed.isEmpty()) candidates.add(trimmed);
        if (!digits.isEmpty()) candidates.add(digits);
        if (digits.length() == 10) candidates.add(digits.replaceFirst("(\\d{3})(\\d{3})(\\d{4})", "$1-$2-$3"));
        if (digits.length() == 11) candidates.add(digits.replaceFirst("(\\d{3})(\\d{4})(\\d{4})", "$1-$2-$3"));
        return java.util.List.copyOf(candidates);
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginDTO loginDTO) {
        try {
            String userID = userService.login(loginDTO);
            var user = userRepository.findById(userID).orElseThrow();
            Map<String, Object> body = new HashMap<>();
            body.put("userID", userID);
            body.put("token", tokens.issue(userID, user.getAuthVersion() == null ? 0 : user.getAuthVersion()));
            String newRecoveryCode = recovery.ensureCode(userID);
            if (newRecoveryCode != null) body.put("recoveryCode", newRecoveryCode);
            return ResponseEntity.ok(body);
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "아이디 또는 비밀번호를 확인해 주세요."));
        }
    }

    @PostMapping("/kakao-login")
    public ResponseEntity<?> kakaoLogin(@RequestBody Map<String, String> request) {
        try {
            var user = kakaoLoginService.login(request == null ? null : request.get("accessToken"));
            Map<String, Object> body = new HashMap<>();
            body.put("userID", user.getUserID());
            body.put("token", tokens.issue(user.getUserID(), user.getAuthVersion() == null ? 0 : user.getAuthVersion()));
            String recoveryCode = recovery.ensureCode(user.getUserID());
            if (recoveryCode != null) body.put("recoveryCode", recoveryCode);
            return ResponseEntity.ok(body);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of(
                    "success", false,
                    "message", "카카오 로그인을 확인할 수 없습니다."
            ));
        }
    }

    @PostMapping("/check-userID")
    public ResponseEntity<?> checkUserID(@RequestBody Map<String, String> request) {
        String userID = request == null ? null : request.get("userID");
        if (userID == null || !userID.matches("[a-zA-Z0-9_]{4,30}")) {
            return ResponseEntity.badRequest().body(Map.of("message", "아이디를 4~30자의 영문·숫자·밑줄로 입력해 주세요."));
        }
        boolean isAvailable = userService.isUserIDAvailable(userID);
        return ResponseEntity.ok(Map.of("isAvailable", isAvailable));
    }
    // 로그인한 사용자의 비밀번호 변경
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody ChangePasswordRequest request,
                                            @RequestAttribute("authenticatedUserID") String userID) {
        if (request == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "message", "비밀번호 변경 정보를 확인해 주세요."));
        }
        try {
            var user = userRepository.findById(userID).orElseThrow();
            if (!userID.equals(request.getUserId())
                    || !passwords.matches(request.getCurrentPassword(), user.getPassword())) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("success", false, "message", "현재 비밀번호를 확인해 주세요."));
            }
            if (request.getNewPassword() == null || request.getNewPassword().length() < 8
                    || request.getNewPassword().length() > PasswordService.MAX_PASSWORD_LENGTH) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "message", "새 비밀번호는 8~128자로 입력해 주세요."));
            }
            user.setPassword(passwords.hash(request.getNewPassword()));
            user.setAuthVersion((user.getAuthVersion() == null ? 0 : user.getAuthVersion()) + 1);
            userRepository.save(user);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "비밀번호가 성공적으로 변경되었습니다."
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", "비밀번호 변경 실패: " + e.getMessage()
            ));
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "success", false,
                    "message", "서버 오류가 발생했습니다."
            ));
        }
    }

    @PostMapping("/recovery/reset")
    public ResponseEntity<?> resetWithRecoveryCode(@RequestBody Map<String, String> request) {
        try {
            String password = request == null ? null : request.get("newPassword");
            if (password == null || password.length() < 8 || password.length() > PasswordService.MAX_PASSWORD_LENGTH) {
                return ResponseEntity.badRequest().body(Map.of("message", "새 비밀번호는 8~128자로 입력해 주세요."));
            }
            String nextCode = recovery.reset(request.get("userID"), request.get("recoveryCode"), password);
            return ResponseEntity.ok(Map.of("success", true, "recoveryCode", nextCode));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "복구 정보를 확인해 주세요."));
        }
    }

    @PostMapping("/recovery/rotate")
    public ResponseEntity<?> rotateRecoveryCode(@RequestAttribute("authenticatedUserID") String userID) {
        return ResponseEntity.ok(Map.of("recoveryCode", recovery.rotate(userID)));
    }

    @GetMapping("/session")
    public ResponseEntity<?> session(@RequestAttribute("authenticatedUserID") String userID) {
        return ResponseEntity.ok(Map.of("userID", userID));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestAttribute("authenticatedUserID") String userID) {
        var user = userRepository.findById(userID).orElseThrow();
        user.setAuthVersion((user.getAuthVersion() == null ? 0 : user.getAuthVersion()) + 1);
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestAttribute("authenticatedUserID") String userID,
                                           @RequestBody Map<String, String> request) {
        String name = request == null || request.get("username") == null ? "" : request.get("username").trim();
        String email = request == null || request.get("email") == null ? "" : request.get("email").trim();
        String phone = request == null ? null : request.get("phone");
        String birthdate = request == null ? null : request.get("birthdate");
        if (name.isEmpty() || name.length() > 100 || email.length() > 254
                || !email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
                || phone != null && phone.length() > 20 || !validBirthdate(birthdate)) {
            return ResponseEntity.badRequest().body(Map.of("message", "이름, 이메일, 전화번호 또는 생년월일을 확인해 주세요."));
        }
        var user = userRepository.findById(userID).orElseThrow();
        user.setUsername(name);
        user.setEmail(email);
        user.setPhone(phone == null ? null : phone.trim());
        user.setBirthdate(birthdate == null ? null : birthdate.trim());
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("success", true));
    }

    private boolean validBirthdate(String value) {
        if (value == null || value.isBlank()) return true;
        try {
            return !LocalDate.parse(value.trim()).isAfter(LocalDate.now());
        } catch (DateTimeParseException exception) {
            return false;
        }
    }

}
