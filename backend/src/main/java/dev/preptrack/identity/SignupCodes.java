package dev.preptrack.identity;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
class SignupCodes {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final ObjectMapper json;
    private final String key;
    private final SecureRandom random = new SecureRandom();
    private final HttpClient mail=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Map<String,Challenge> pending=new ConcurrentHashMap<>();
    private record Challenge(String hash,long deadline,int tries) {}

    SignupCodes(JdbcTemplate jdbc,PasswordEncoder encoder,ObjectMapper json,@Value("${RESEND_API_KEY:}") String key) {
        this.jdbc=jdbc; this.encoder=encoder; this.json=json; this.key=key;
    }

    String sender() {
        if(key.isBlank())return "";
        String from=jdbc.queryForObject("SELECT coalesce((SELECT sender_email FROM signup_sender),'')",String.class);
        return from!=null && from.matches("[^@\\s<>]+@[^@\\s<>]+\\.[A-Za-z]{2,}") &&
            !from.toLowerCase(Locale.ROOT).endsWith("@resend.dev") ? from : "";
    }

    void issue(String from,String email) {
        if(from.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        pending.values().removeIf(c->c.deadline()<=System.nanoTime());
        String code=String.format(Locale.ROOT,"%06d",random.nextInt(1000000));
        var payload=Map.of("from",from,"to",List.of(email),"subject","Your PrepTrack signup code",
            "text","Your PrepTrack verification code is "+code+". It expires in 10 minutes. If you didn't request it, ignore this message.");
        try {
            var request=HttpRequest.newBuilder(URI.create("https://api.resend.com/emails"))
                .timeout(Duration.ofSeconds(12)).header("Authorization","Bearer "+key)
                .header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
            if(mail.send(request,HttpResponse.BodyHandlers.discarding()).statusCode()/100!=2)
                throw new java.io.IOException();
        }catch(java.io.IOException | InterruptedException e){
            if(e instanceof InterruptedException)Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        }
        remember(email,code);
    }

    void remember(String email,String code){
        pending.put(email,new Challenge(encoder.encode(code),System.nanoTime()+Duration.ofMinutes(10).toNanos(),5));
    }

    boolean consume(String email,String code){
        if(code==null||!code.matches("[0-9]{6}"))return false;
        var ok=new java.util.concurrent.atomic.AtomicBoolean();
        pending.computeIfPresent(email,(k,c)->{
            if(c.deadline()<=System.nanoTime())return null;
            if(encoder.matches(code,c.hash())){ok.set(true);return null;}
            return c.tries()>1?new Challenge(c.hash(),c.deadline(),c.tries()-1):null;
        });
        return ok.get();
    }
}
