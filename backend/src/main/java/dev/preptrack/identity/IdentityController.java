package dev.preptrack.identity;

import dev.preptrack.learning.QuestionPages;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.security.SecureRandom;
import java.util.Base64;

@RestController
@RequestMapping("/api/auth")
public class IdentityController {
    private final JdbcTemplate jdbc;
    private final QuestionPages pages;
    private final SignupCodes codes;
    private static final org.slf4j.Logger log=org.slf4j.LoggerFactory.getLogger(IdentityController.class);
    private final PasswordEncoder passwords;
    private final AuthenticationManager authenticationManager;
    private final AuthAttemptRateLimiter rateLimiter;
    private static final SecureRandom RANDOM = new SecureRandom();

    public IdentityController(JdbcTemplate jdbc, PasswordEncoder passwords, AuthenticationManager authenticationManager,
                              AuthAttemptRateLimiter rateLimiter, QuestionPages pages, SignupCodes codes) {
        this.codes=codes;
        this.pages=pages;
        this.jdbc = jdbc;
        this.passwords = passwords;
        this.authenticationManager = authenticationManager;
        this.rateLimiter = rateLimiter;
    }

    // One private, non-cacheable bootstrap response for the current browser.
    @GetMapping("/session")
    ResponseEntity<?> session(Authentication auth, HttpServletRequest request) {
        var result = new java.util.HashMap<String,Object>();
        result.put("signupEnabled", acceptingRegistrations());
        if (auth == null || !auth.isAuthenticated() ||
                auth instanceof org.springframework.security.authentication.AnonymousAuthenticationToken) {
            result.put("csrf", csrf(request));
        } else {
            result.put("user", profile(auth.getName()));
        }
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.noStore()).body(result);
    }

    @GetMapping("/csrf")
    Map<String, String> csrf(HttpServletRequest request) {
        var token = (org.springframework.security.web.csrf.CsrfToken) request.getAttribute("_csrf");
        return Map.of("headerName", token.getHeaderName(), "token", token.getToken());
    }

    @PostMapping("/bootstrap")
    ResponseEntity<?> bootstrap(@Valid @RequestBody BootstrapRequest body,
                                @RequestHeader("X-PrepTrack-Bootstrap") String secret,
                                HttpServletRequest request) {
        requireAttempt("bootstrap", 5);
        String expected = System.getenv("PREPTRACK_INVITE_SECRET");
        if (expected == null || expected.length() < 24 || !constantTimeEquals(expected, secret)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        }
        Integer count = jdbc.queryForObject("SELECT count(*) FROM user_account", Integer.class);
        if (count != null && count > 0) throw new ResponseStatusException(HttpStatus.CONFLICT, "Owner account already initialized");
        String email = normalize(body.email());
        UUID id = jdbc.queryForObject("INSERT INTO user_account(email, password_hash, role) VALUES (?, ?, 'ADMIN') RETURNING id",
            UUID.class, email, passwords.encode(body.password()));
        jdbc.update("INSERT INTO user_preference(user_id) VALUES (?)", id);
        jdbc.update("INSERT INTO audit_event(actor_user_id, event_type) VALUES (?, 'OWNER_BOOTSTRAP')", id);
        login(email, body.password(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", id, "email", email, "role", "ADMIN"));
    }

    @org.springframework.beans.factory.annotation.Value("${PREPTRACK_SIGNUP:false}")
    private boolean signupEnabled;

    @GetMapping("/signup")
    Map<String,Boolean> signupMode() {
        // The Windows deployment health check uses enabled to check the configured feature flag.
        return Map.of("enabled",signupEnabled,"acceptingRegistrations",acceptingRegistrations(),"otpRequired",true);
    }

    private boolean acceptingRegistrations(){
        return signupEnabled && !codes.sender().isBlank() && Boolean.TRUE.equals(jdbc.queryForObject(
            "SELECT EXISTS(SELECT 1 FROM user_account WHERE role='ADMIN' AND status='ACTIVE')",Boolean.class));
    }

    @PostMapping("/signup/code")
    ResponseEntity<?> sendCode(@Valid @RequestBody CreateInviteRequest body){
        if(!acceptingRegistrations())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        String email=normalize(body.email());
        requireAttempt("code:"+email,3);
        requireAttempt("code-total",50);
        codes.issue(codes.sender(),email);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/signup")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<?> signup(@Valid @RequestBody SignupRequest body, HttpServletRequest request) {
        if(!acceptingRegistrations())throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        String name=body.displayName().strip();
        if(name.length()<2 || name.chars().anyMatch(Character::isISOControl))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String email=normalize(body.email());
        requireAttempt("signup:"+email,5);
        requireAttempt("signup-total",60);
        if(!codes.consume(email,body.code()))throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        var ids=jdbc.queryForList("""
            INSERT INTO user_account(email,password_hash,role,display_name,email_verified_at) VALUES (?,?,'USER',?,now())
            ON CONFLICT DO NOTHING RETURNING id
            """,UUID.class,email,passwords.encode(body.password()),name);
        if (ids.isEmpty()) throw new ResponseStatusException(HttpStatus.CONFLICT);
        jdbc.update("INSERT INTO user_preference(user_id) VALUES (?)",ids.getFirst());
        jdbc.update("INSERT INTO audit_event(actor_user_id,event_type) VALUES (?, 'SIGNUP')",ids.getFirst());
        login(email,body.password(),request);
        return ResponseEntity.status(HttpStatus.CREATED).body(profile(email));
    }

    @PostMapping("/login")
    ResponseEntity<?> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
                            @RequestParam(defaultValue="false") boolean start) {
        String email = normalize(body.email());
        requireAttempt("login:" + email, 10);
        login(email, body.password(), request);
        var user=profile(email);
        if (start) {
            // Authentication has succeeded. A catalogue outage must not block sign-in.
            try { user.put("firstQuestions", pages.firstPage(email)); }
            catch (org.springframework.dao.DataAccessException unavailable) {
                log.warn("Skipping initial question page after database error", unavailable);
            }
        }
        return ResponseEntity.ok(user);
    }

    @GetMapping("/me")
    Map<String, Object> me(Authentication authentication) { return profile(authentication.getName()); }

    @PostMapping("/preferences")
    Map<String, Object> preferences(Authentication authentication, @Valid @RequestBody PreferencesRequest body) {
        jdbc.update("UPDATE user_preference SET show_difficulty=?, timezone=?, theme=?, updated_at=now() " +
            "WHERE user_id=(SELECT id FROM user_account WHERE email=?)", body.showDifficulty(), body.timezone(), body.theme(), authentication.getName());
        return profile(authentication.getName());
    }

    @PostMapping("/invites/accept")
    ResponseEntity<?> acceptInvite(@Valid @RequestBody AcceptInviteRequest body) {
        String email = normalize(body.email());
        requireAttempt("invite:" + email, 10);
        // Argon2 hashes are salted, so verify each active invite hash with the password encoder.
        var invite = jdbc.query("SELECT id, role, token_hash FROM invite WHERE lower(email)=? AND accepted_at IS NULL AND expires_at>now()",
            (rs, n) -> new InviteRow(rs.getObject("id", UUID.class), rs.getString("role"), rs.getString("token_hash")), email);
        var match = invite.stream().filter(i -> passwords.matches(body.token(), i.tokenHash())).findFirst()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invite is invalid or expired"));
        if (jdbc.queryForObject("SELECT count(*) FROM user_account WHERE email=?", Integer.class, email) > 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account already exists");
        jdbc.update("INSERT INTO user_account(email,password_hash,role) VALUES (?,?,?)", email, passwords.encode(body.password()), match.role());
        jdbc.update("INSERT INTO user_preference(user_id) SELECT id FROM user_account WHERE email=?", email);
        jdbc.update("UPDATE invite SET accepted_at=now() WHERE id=?", match.id());
        jdbc.update("INSERT INTO audit_event(event_type,safe_metadata) VALUES ('INVITE_ACCEPTED', jsonb_build_object('email', ?))", email);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("accepted", true));
    }

    @PostMapping("/admin/invites")
    ResponseEntity<?> createInvite(Authentication authentication, @Valid @RequestBody CreateInviteRequest body) {
        String email = normalize(body.email());
        if (jdbc.queryForObject("SELECT count(*) FROM user_account WHERE email=?", Integer.class, email) > 0)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Account already exists");
        String token = newToken();
        UUID id = jdbc.queryForObject("INSERT INTO invite(email,role,token_hash,expires_at,created_by) " +
            "SELECT ?, 'USER', ?, ?, id FROM user_account WHERE email=? RETURNING id", UUID.class,
            email, passwords.encode(token), Instant.now().plus(7, ChronoUnit.DAYS), authentication.getName());
        jdbc.update("INSERT INTO audit_event(actor_user_id,event_type,safe_metadata) " +
            "SELECT id,'INVITE_CREATED',jsonb_build_object('email',?) FROM user_account WHERE email=?", email, authentication.getName());
        // The raw token is returned once so the owner can share it through a channel they control.
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("inviteId", id, "email", email, "token", token,
            "expiresAt", Instant.now().plus(7, ChronoUnit.DAYS)));
    }

    private void login(String email, String rawPassword, HttpServletRequest request) {
        Authentication authentication = authenticationManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(email, rawPassword));
        if (request.getSession(false) != null) request.changeSessionId();
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        request.getSession(true).setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
        jdbc.update("INSERT INTO audit_event(actor_user_id, event_type) SELECT id, 'LOGIN' FROM user_account WHERE email = ?", email);
    }

    private Map<String, Object> profile(String email) {
        return jdbc.queryForMap("SELECT u.id, u.email, u.role, u.display_name AS \"displayName\", (u.email_verified_at IS NOT NULL) AS \"emailVerified\", p.show_difficulty AS \"showDifficulty\", p.timezone, p.theme " +
            "FROM user_account u JOIN user_preference p ON p.user_id=u.id WHERE u.email=? AND u.status='ACTIVE'", email);
    }

    private static String normalize(String email) { return email.trim().toLowerCase(Locale.ROOT); }
    private void requireAttempt(String key, int limit) {
        if (!rateLimiter.allow(key, limit)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Too many attempts. Try again in 15 minutes.");
        }
    }
    private static boolean constantTimeEquals(String a, String b) {
        return java.security.MessageDigest.isEqual(a.getBytes(java.nio.charset.StandardCharsets.UTF_8), b.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    private static String newToken() { byte[] bytes = new byte[32]; RANDOM.nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }

    record SignupRequest(@Email @NotBlank @Size(max=254) String email,
                         @NotBlank @Size(min=12,max=128) String password,
                         @NotBlank @Size(min=2,max=80) String displayName,
                         @NotBlank @jakarta.validation.constraints.Pattern(regexp="[0-9]{6}") String code) {}
    record BootstrapRequest(@Email @NotBlank @Size(max=254) String email, @NotBlank @Size(min=12, max=128) String password) {}
    record LoginRequest(@Email @NotBlank @Size(max=254) String email, @NotBlank @Size(max=128) String password) {}
    record PreferencesRequest(boolean showDifficulty, @NotBlank @Size(max=64) String timezone,
                              @NotBlank @jakarta.validation.constraints.Pattern(regexp="dark|light|system") String theme) {}
    record AcceptInviteRequest(@Email @NotBlank @Size(max=254) String email, @NotBlank String token,
                              @NotBlank @Size(min=12, max=128) String password) {}
    record CreateInviteRequest(@Email @NotBlank @Size(max=254) String email) {}
    record InviteRow(UUID id, String role, String tokenHash) {
        InviteRow(UUID id, String role) { this(id, role, ""); }
    }
}
