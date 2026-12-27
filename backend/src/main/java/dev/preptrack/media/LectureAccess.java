package dev.preptrack.media;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class LectureAccess {
    private final JdbcTemplate db;
    public LectureAccess(JdbcTemplate db) { this.db = db; }

    private String status(Authentication auth) {
        return db.queryForObject("""
            SELECT CASE WHEN u.role='ADMIN' THEN 'APPROVED' ELSE coalesce(a.status,'NONE') END
            FROM user_account u LEFT JOIN lecture_access a ON u.id=a.user_id
            WHERE u.email=? AND u.status='ACTIVE'
            """, String.class, auth.getName());
    }

    void requireAccess(Authentication auth) {
        if (!"APPROVED".equals(status(auth))) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    @GetMapping("/api/lectures/access")
    Map<String,String> access(Authentication auth) { return Map.of("status", status(auth)); }

    @PostMapping("/api/lectures/access")
    Map<String,String> request(Authentication auth) {
        db.update("""
            INSERT INTO lecture_access(user_id)
            SELECT id FROM user_account WHERE email=? AND role='USER' AND status='ACTIVE'
            ON CONFLICT DO NOTHING
            """, auth.getName());
        return access(auth);
    }

    @GetMapping("/api/admin/lectures")
    List<Map<String,Object>> requests() {
        return db.queryForList("""
            SELECT a.user_id AS id,u.email,(u.email_verified_at IS NOT NULL) AS "emailVerified",a.status,a.requested_at AS "requestedAt",
                   a.notified_at IS NOT NULL AS notified
            FROM lecture_access a JOIN user_account u ON a.user_id=u.id
            ORDER BY (a.status='PENDING') DESC,a.requested_at DESC
            """);
    }

    @PostMapping("/api/admin/lectures/{id}/{decision}")
    void decide(@PathVariable UUID id, @PathVariable String decision, Authentication auth) {
        if (!List.of("APPROVED","DENIED","REVOKED").contains(decision))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        int changed = db.update("""
            UPDATE lecture_access SET status=?,decided_at=now(),
              decided_by=(SELECT id FROM user_account WHERE email=?)
            WHERE user_id=? AND status=?
            """, decision,auth.getName(),id,decision.equals("REVOKED")?"APPROVED":"PENDING");
        if (changed!=1) throw new ResponseStatusException(HttpStatus.CONFLICT);
    }
}
