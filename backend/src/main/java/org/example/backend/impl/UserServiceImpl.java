package org.example.backend.impl;

import org.example.backend.Repository.UserRepository;
import org.example.backend.Service.UserService;
import org.example.backend.Service.PasswordService;
import org.example.backend.Dto.UserDTO;
import org.example.backend.Dto.LoginDTO;
import org.example.backend.Entity.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import java.util.Optional;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

@Service
public class UserServiceImpl implements UserService {

    private final UserRepository userRepository;
    private final PasswordService passwords;

    @Autowired
    public UserServiceImpl(UserRepository userRepository, PasswordService passwords) {
        this.userRepository = userRepository;
        this.passwords = passwords;
    }

    @Override
    public boolean checkUserIDExists(String userID) {
        return userRepository.existsByUserID(userID);
    }

    @Override
    public void register(UserDTO userDTO) {
        if (userDTO.getUserID() == null || !userDTO.getUserID().matches("[a-zA-Z0-9_]{4,30}")
                || userDTO.getUsername() == null || userDTO.getUsername().isBlank() || userDTO.getUsername().trim().length() > 100
                || userDTO.getEmail() == null || userDTO.getEmail().length() > 254 || !userDTO.getEmail().matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")
                || userDTO.getPhone() != null && userDTO.getPhone().length() > 20
                || !validBirthdate(userDTO.getBirthdate())
                || userDTO.getPassword() == null || userDTO.getPassword().length() < 8
                || userDTO.getPassword().length() > PasswordService.MAX_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("아이디, 이름, 이메일과 8~128자 비밀번호를 확인해 주세요.");
        }
        if (userRepository.existsByUserID(userDTO.getUserID())) {
            throw new IllegalArgumentException("이미 존재하는 아이디입니다.");
        }

        User user = new User();
        user.setUserID(userDTO.getUserID());
        user.setUsername(userDTO.getUsername().trim());
        user.setPassword(passwords.hash(userDTO.getPassword()));
        user.setEmail(userDTO.getEmail().trim());
        user.setPhone(userDTO.getPhone() == null ? null : userDTO.getPhone().trim());
        user.setBirthdate(userDTO.getBirthdate() == null ? null : userDTO.getBirthdate().trim());

        userRepository.save(user);
    }

    @Override
    public User registerUser(User user) {
        return userRepository.save(user);
    }

    @Override
    public boolean isUserIDAvailable(String userID) {
        return !userRepository.existsByUserID(userID);
    }

    @Override
    public String login(LoginDTO loginDTO) {
        if (loginDTO == null || loginDTO.getUserID() == null || loginDTO.getUserID().isBlank()
                || loginDTO.getPassword() == null || loginDTO.getPassword().length() > PasswordService.MAX_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("아이디 또는 비밀번호를 확인해 주세요.");
        }
        User user = userRepository.findByUserID(loginDTO.getUserID()).orElse(null);

        if (user == null || !passwords.matches(loginDTO.getPassword(), user.getPassword())) {
            throw new IllegalArgumentException("아이디 또는 비밀번호가 일치하지 않습니다.");
        }
        if (passwords.isLegacy(user.getPassword())) {
            user.setPassword(passwords.hash(loginDTO.getPassword()));
            userRepository.save(user);
        }
        return user.getUserID();
    }

    @Override
    public String findUserId(String username, String phone) {
        User user = userRepository.findByUsernameAndPhone(username, phone)
                .orElseThrow(() -> new RuntimeException("일치하는 사용자 정보가 없습니다."));
        return user.getUserID();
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
