package org.example.backend.Config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.example.backend.Service.AuthTokenService;
import org.example.backend.Repository.UserRepository;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class AuthFilter extends OncePerRequestFilter {
    private final AuthTokenService tokens;
    private final UserRepository users;

    public AuthFilter(AuthTokenService tokens, UserRepository users) {
        this.tokens = tokens;
        this.users = users;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        if ("OPTIONS".equals(request.getMethod()) || !requiresAuth(path)) {
            chain.doFilter(request, response);
            return;
        }
        String header = request.getHeader("Authorization");
        AuthTokenService.Identity identity = header != null && header.startsWith("Bearer ")
                ? tokens.verify(header.substring(7)) : null;
        boolean valid = identity != null && users.findById(identity.userID())
                .map(user -> (user.getAuthVersion() == null ? 0 : user.getAuthVersion()) == identity.version())
                .orElse(false);
        if (!valid) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"message\":\"로그인이 필요합니다.\"}");
            return;
        }
        request.setAttribute("authenticatedUserID", identity.userID());
        chain.doFilter(request, response);
    }

    private boolean requiresAuth(String path) {
        if (path.startsWith("/api/meal-preview") || path.startsWith("/api/meal-plans")
                || path.equals("/api/ai/recipes/by-ingredients") || path.startsWith("/api/recipe-adaptations")
                || path.startsWith("/api/recipe-variants")) return true;
        if (path.startsWith("/api/ingredient/") || path.startsWith("/api/shopping-list") || path.startsWith("/api/mypage/")
                || path.equals("/api/barcodes") || path.startsWith("/api/barcodes/")
                || path.startsWith("/api/recipe-history/") || path.startsWith("/api/user-recipes/")) return true;
        if (!path.startsWith("/api/users/")) return false;
        return !(path.equals("/api/users/login") || path.equals("/api/users/register")
                || path.equals("/api/users/check-userID") || path.equals("/api/users/kakao-login")
                || path.equals("/api/users/find-id") || path.equals("/api/users/recovery/reset"));
    }
}
