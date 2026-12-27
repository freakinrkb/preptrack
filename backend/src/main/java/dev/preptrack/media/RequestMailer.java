package dev.preptrack.media;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.Map;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public class RequestMailer {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final String token, inbox, reviewUrl;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public RequestMailer(JdbcTemplate db, ObjectMapper json,
        @Value("${RESEND_API_KEY:}") String token,
        @Value("${LECTURE_INBOX:}") String inbox,
        @Value("${LECTURE_REVIEW_URL:}") String reviewUrl) {
        this.db=db; this.json=json; this.token=token; this.inbox=inbox; this.reviewUrl=reviewUrl;
    }

    // The database is the queue. Limit outgoing mail and retry transient failures across restarts.
    @Scheduled(fixedDelay=30000, initialDelay=5000)
    public void deliver() {
        if (token.isBlank() || inbox.isBlank() || !reviewUrl.startsWith("https://")) return;
        var rows=db.queryForList("""
            UPDATE lecture_access SET retry_after=now()+interval '10 minutes', attempts=attempts+1
            WHERE user_id=(SELECT user_id FROM lecture_access WHERE status='PENDING'
              AND notified_at IS NULL AND retry_after<=now()
              ORDER BY retry_after LIMIT 1 FOR UPDATE SKIP LOCKED)
            AND status='PENDING'
            RETURNING user_id,(SELECT email FROM user_account WHERE id=lecture_access.user_id) AS email
            """);
        for (var row:rows) {
            try {
                send(row.get("user_id").toString(),row.get("email").toString());
                db.update("UPDATE lecture_access SET notified_at=now() WHERE user_id=?",row.get("user_id"));
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (java.io.IOException e) {
                System.getLogger(getClass().getName()).log(System.Logger.Level.WARNING,
                    "Lecture notification failed. Check Resend settings. Retry scheduled.");
            }
        }
    }

    protected void send(String id, String email) throws java.io.IOException, InterruptedException {
        boolean verified=Boolean.TRUE.equals(db.queryForObject("SELECT email_verified_at IS NOT NULL FROM user_account WHERE id=?::uuid",Boolean.class,id));
        String text="A learner requested the entire PrepTrack lecture library.\n\n"+
            (verified?"Verified email: ":"Self-reported email (unverified): ")+email+"\nAccount ID: "+id+
            "\n\nConfirm their identity before approving. Open this private link with Tailscale connected. Sign in with your administrator account, then choose LLD video library > Lecture requests:\n"+java.net.URI.create(reviewUrl).resolve("/?review=lectures")+
            "\nOpening this link does not grant access.";
        var payload=Map.of("from","PrepTrack <onboarding@resend.dev>","to",List.of(inbox),
            "subject","PrepTrack lecture access request","text",text);
        var request=HttpRequest.newBuilder(URI.create("https://api.resend.com/emails"))
            .timeout(Duration.ofSeconds(12)).header("Authorization","Bearer "+token)
            .header("Content-Type","application/json").header("Idempotency-Key","lecture-"+id)
            .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
        int code=client.send(request,HttpResponse.BodyHandlers.discarding()).statusCode();
        if (code/100!=2) throw new java.io.IOException("Resend rejected notification");
    }
}
