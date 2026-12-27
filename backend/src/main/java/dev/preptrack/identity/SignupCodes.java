package dev.preptrack.identity;

import java.time.Duration;
import java.security.SecureRandom;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class SignupCodes {
    private final SignupMail mail;
    private final PasswordEncoder encoder;
    private final SecureRandom random = new SecureRandom();
    private final Map<String,Challenge> pending=new ConcurrentHashMap<>();
    private record Challenge(String hash,long deadline,int tries) {}

    SignupCodes(SignupMail mail,PasswordEncoder encoder) {
        this.mail=mail;
        this.encoder=encoder;
    }

    String sender() {return mail.sender();}

    void issue(String from,String email) {
        if(from.isBlank())throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        pending.values().removeIf(c->c.deadline()<=System.nanoTime());
        String code=String.format(Locale.ROOT,"%06d",random.nextInt(1000000));
        mail.deliver(from,email,code);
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
