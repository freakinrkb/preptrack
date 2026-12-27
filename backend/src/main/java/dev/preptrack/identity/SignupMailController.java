package dev.preptrack.identity;

import java.security.Principal;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin/signup-mail")
class SignupMailController {
    private final JdbcTemplate db;
    private final SignupMail mail;
    private final PasswordEncoder encoder;
    private final AuthAttemptRateLimiter limiter;
    private final String inbox;
    private final SecureRandom random=new SecureRandom();
    private Trial pending;
    private record Trial(String owner,String sender,String encrypted,String hash,long expiry,int tries) {}
    record Setup(String sender,String key) {
        @Override public String toString(){return "[mail setup]";}
    }
    record Confirmation(String code) {}

    SignupMailController(JdbcTemplate db,SignupMail mail,PasswordEncoder encoder,AuthAttemptRateLimiter limiter,
                         @Value("${LECTURE_INBOX:}") String inbox){
        this.db=db;this.mail=mail;this.encoder=encoder;this.limiter=limiter;this.inbox=inbox;
    }

    @GetMapping
    Map<String,String> status(){return Map.of("sender",mail.sender(),"inbox",inbox);}

    @PostMapping("/test")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    synchronized void test(Principal admin,@RequestBody Setup body){
        if(!limiter.allow("admin-mail-test",5))throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS);
        if(inbox.isBlank()||body.sender()==null||!body.sender().matches("[^@\\s<>]{1,64}@[^@\\s<>]{1,180}\\.[a-zA-Z]{2,24}")
            ||body.key()==null||!body.key().matches("[!-~]{20,512}"))throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        String encrypted=mail.seal(body.key());
        String code=String.format(Locale.ROOT,"%06d",random.nextInt(1000000));
        mail.brevo(body.sender(),inbox,body.key(),"Confirm your PrepTrack sender",
            "Enter "+code+" in the private PrepTrack administrator panel to enable public registration. This code expires in 10 minutes. Never share it.");
        pending=new Trial(admin.getName(),body.sender(),encrypted,encoder.encode(code),
            System.nanoTime()+Duration.ofMinutes(10).toNanos(),5);
    }

    @PostMapping("/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    synchronized void confirm(Principal admin,@RequestBody Confirmation body){
        Trial t=pending;
        if(t==null||!t.owner().equals(admin.getName())||t.expiry()<=System.nanoTime())
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        pending=null;
        if(body.code()==null||!body.code().matches("[0-9]{6}")||!encoder.matches(body.code(),t.hash())){
            if(t.tries()>1)pending=new Trial(t.owner(),t.sender(),t.encrypted(),t.hash(),t.expiry(),t.tries()-1);
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_ENTITY);
        }
        db.update("""
            INSERT INTO signup_sender(sender_email,brevo_credential) VALUES (?,?)
            ON CONFLICT(singleton) DO UPDATE SET sender_email=excluded.sender_email,brevo_credential=excluded.brevo_credential
            """,t.sender(),t.encrypted());
    }

    @PostMapping("/pause")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    synchronized void pause(){pending=null;db.update("DELETE FROM signup_sender");}
}
