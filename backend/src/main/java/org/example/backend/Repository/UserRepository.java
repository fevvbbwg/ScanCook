package org.example.backend.Repository;

import org.example.backend.Entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, String> {

    // userID (로그인 아이디)로 유저 존재 여부 확인
    boolean existsByUserID(String userID);

    // userID로 사용자 정보 조회
    Optional<User> findByUserID(String userID);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.userID = :userID")
    Optional<User> findByIdForUpdate(@Param("userID") String userID);

    java.util.List<User> findByUsernameAndPhoneInOrderByUserIDAsc(String username, java.util.Collection<String> phones);

    Optional<User> findByUsernameAndPhone(String username, String phone);

    // userID, username, email 기준 존재 여부 확인
    boolean existsByUserIDAndUsernameAndEmail(String userID, String username, String email);

}
