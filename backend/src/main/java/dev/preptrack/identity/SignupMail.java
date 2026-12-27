package dev.preptrack.identity;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.encrypt.Encryptors;
import org.springframework.security.crypto.encrypt.TextEncryptor;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
class SignupMail {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final String resend;
    private final TextEncryptor vault;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    SignupMail(JdbcTemplate db,ObjectMapper json,@Value("${RESEND_API_KEY:}") String resend,
               @Value("${SPRING_DATASOURCE_PASSWORD:}") String secret) {
        this.db=db;
        this.json=json;
        this.resend=resend;
        this.vault=secret.isBlank()?null:Encryptors.delux(secret,"b5c2e50df37b826dbacd82128ae6035a");
    }

    String seal(String key) {
        if(vault==null)throw unavailable();
        return vault.encrypt(key);
    }

    private String open(String encrypted) {
        if(vault==null)throw unavailable();
        try {return vault.decrypt(encrypted);}
        catch(IllegalStateException | IllegalArgumentException ex){throw unavailable();}
    }

    String sender() {
        return db.query("SELECT sender_email,brevo_credential FROM signup_sender",rs->{
            if(!rs.next())return "";
            String from=rs.getString(1), encrypted=rs.getString(2);
            if(encrypted!=null){
                try {open(encrypted);} catch(ResponseStatusException e){return "";}
            }else if(resend.isBlank() || from.toLowerCase(Locale.ROOT).endsWith("@resend.dev"))return "";
            return from.matches("[^@\\s<>]+@[^@\\s<>]+\\.[A-Za-z]{2,}") ? from : "";
        });
    }

    void deliver(String from,String recipient,String code){
        var saved=db.queryForList("SELECT brevo_credential FROM signup_sender WHERE sender_email=?",String.class,from);
        if(saved.isEmpty())throw unavailable();
        String text="Your PrepTrack verification code is "+code+". It expires in 10 minutes. If you didn't request it, ignore this message.";
        if(saved.getFirst()==null) {
            send("https://api.resend.com/emails","Authorization","Bearer "+resend,
                Map.of("from",from,"to",List.of(recipient),"subject","Your PrepTrack signup code","text",text));
        } else {
            brevo(from,recipient,open(saved.getFirst()),"Your PrepTrack signup code",text);
        }
    }

    void brevo(String from,String recipient,String key,String subject,String text){
        int reserved=db.update("""
            INSERT INTO signup_mail_budget(day,sent) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
            ON CONFLICT(day) DO UPDATE SET sent=signup_mail_budget.sent+1 WHERE signup_mail_budget.sent<300
            """);
        if(reserved!=1)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        send("https://api.brevo.com/v3/smtp/email","api-key",key,Map.of("sender",Map.of("name","PrepTrack","email",from),
            "to",List.of(Map.of("email",recipient)),"subject",subject,"textContent",text));
    }

    void send(String url,String header,String key,Map<String,?> body){
        try {
            var request=HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(12))
                .header(header,key).header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
            int status=client.send(request,HttpResponse.BodyHandlers.discarding()).statusCode();
            if(status==429)throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
            if(status/100!=2)throw unavailable();
        }catch(java.io.IOException | InterruptedException | IllegalArgumentException e){
            if(e instanceof InterruptedException)Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    private static ResponseStatusException unavailable(){
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
    }
}
