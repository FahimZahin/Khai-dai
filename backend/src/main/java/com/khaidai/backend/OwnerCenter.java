package com.khaidai.backend;

import com.khaidai.backend.controller.Cashier.Bill;
import com.khaidai.backend.service.KitchenStationService;

import jakarta.persistence.*;

import java.util.*;
import java.nio.file.*;
import java.security.*;

import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@RestController
@Transactional
@RequestMapping("/api/admin/owner")
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class OwnerCenter {

    @Entity(name="DeskUser")
    @Table(name="desk_users")
    public static class User {

        @Id
        public String login;

        @Column(unique=true)
        String digest;

        @Column(unique=true)
        String ticket;

        String permit;
        String job;

        boolean enabled;

        int cap;

        long expires;
        long untilAt;

        @Version
        long revision;
    }

    @Entity(name="DeskHistory")
    @Table(name="desk_history")
    public static class History {

        @Id
        @GeneratedValue(strategy=GenerationType.IDENTITY)
        public Long id;

        public String login;
        public String operation;

        public long stamp;
    }

    public record View(
        String name,
        String role,
        boolean enabled,
        int cap,
        long expires,
        long revision,
        String permit
    ){}

    public record Edit(
        String op,
        String name,
        String role,
        int cap,
        long revision,
        String bill
    ){}

    @PersistenceContext
    EntityManager em;

    private final KitchenStationService auth;

    public OwnerCenter(KitchenStationService auth){
        this.auth=auth;
    }

    static String hash(String s){

        try{

            return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256")
                    .digest(
                        s.getBytes(
                            java.nio.charset.StandardCharsets.UTF_8
                        )
                    )
            );

        }catch(Exception e){

            throw new IllegalStateException(e);
        }
    }

    static String random(String prefix){

        byte[] b=new byte[32];

        new SecureRandom().nextBytes(b);

        return prefix+HexFormat.of().formatHex(b);
    }

    static void check(boolean ok){

        if(!ok){

            throw new ResponseStatusException(
                HttpStatus.CONFLICT,
                "Refresh and verify account or bill"
            );
        }
    }

    void owner(String k){

        auth.validate(k);

        if(!ManagerAccess.actor().equals("owner")){

            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN
            );
        }
    }

    void recordEvent(User u,String op){

        History h=new History();

        h.login=u.login;
        h.operation=op;
        h.stamp=System.currentTimeMillis();

        em.persist(h);
    }

    static View view(User u){

        return new View(
            u.login,
            u.job,
            u.enabled,
            u.cap,
            u.expires,
            u.revision,
            u.untilAt>System.currentTimeMillis()
                ?u.permit
                :null
        );
    }

    @PostMapping("/login")
    public Map<String,String> login(
        @RequestHeader("X-Admin-Key") String key
    ){

        var u=em.createQuery(
            "from DeskUser where digest=:k",
            User.class
        )
        .setParameter("k",hash(key))
        .setLockMode(LockModeType.PESSIMISTIC_WRITE)
        .getResultStream()
        .findFirst()
        .orElse(null);

        if(u==null||!u.enabled){

            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED
            );
        }

        String token=random("KDS-");

        u.ticket=hash(token);

        u.expires=System.currentTimeMillis()+28800000L;

        recordEvent(u,"Login");

        return Map.of(
            "name","desk."+u.login,
            "role",u.job,
            "token",token
        );
    }

    public View session(String token){

        return em.createQuery(
            "from DeskUser where ticket=:t "+
            "and enabled=true and expires>:now",
            User.class
        )
        .setParameter("t",hash(token))
        .setParameter("now",System.currentTimeMillis())
        .getResultStream()
        .findFirst()
        .map(OwnerCenter::view)
        .orElse(null);
    }

    @PostMapping("/logout")
    public void logout(
        @RequestHeader("X-Admin-Key") String token
    ){

        em.createQuery(
            "update DeskUser set ticket=null,"+
            "expires=0,revision=revision+1 "+
            "where ticket=:k"
        )
        .setParameter("k",hash(token))
        .executeUpdate();
    }

    static String backup(){

        try{

            var p=Path.of(
                System.getenv("LOCALAPPDATA"),
                "KhaiDai",
                "daily.log"
            );

            try(var lines=Files.lines(p)){

                String last=lines.reduce(
                    (a,b)->b
                ).orElse("");

                if(last.matches("[0-9T:-]{19} PASS kd-.*")){

                    return "Last reported success "+
                        last.substring(0,19);
                }

                if(last.endsWith("FAILED")){
                    return "Last backup failed";
                }
            }

        }catch(Exception ignored){}

        return "Backup status unavailable";
    }

    @GetMapping
    public Map<String,Object> read(
        @RequestHeader("X-Admin-Key") String key
    ){

        owner(key);

        return Map.of(

            "backup",
            backup(),

            "users",
            em.createQuery(
                "from DeskUser order by login",
                User.class
            )
            .getResultList()
            .stream()
            .map(OwnerCenter::view)
            .toList(),

            "history",
            em.createQuery(
                "from DeskHistory order by id desc",
                History.class
            )
            .setMaxResults(50)
            .getResultList()
        );
    }

    @PostMapping
    public Map<String,String> edit(

        @RequestHeader("X-Admin-Key")
        String key,

        @RequestBody
        Edit x

    ){

        owner(key);

        check(
            x.name!=null &&
            x.name.matches("[a-z][a-z0-9_-]{1,31}") &&
            !x.name.equals("owner") &&
            x.op!=null
        );

        User u=em.find(
            User.class,
            x.name,
            LockModeType.PESSIMISTIC_WRITE
        );

        boolean create=x.op.equals("create");

        if(create){

            check(u==null);

            u=new User();

            u.login=x.name;
            u.enabled=true;

        }else{

            check(
                u!=null &&
                x.revision==u.revision
            );
        }

        String secret="";

        if(create||x.op.equals("save")){

            check(
                x.role!=null &&
                Set.of(
                    "cashier",
                    "manager",
                    "inventory",
                    "accountant",
                    "host"
                ).contains(x.role) &&
                x.cap>=0 &&
                x.cap<=100
            );

            u.job=x.role;
            u.cap=x.cap;
        }

        if(create||x.op.equals("reset")){

            secret=random("KDU-");

            u.digest=hash(secret);
        }

        if(x.op.equals("approve")){

            check(
                u.enabled &&
                u.job.equals("manager") &&
                x.bill!=null
            );

            Bill b=em.find(Bill.class,x.bill);

            check(
                b!=null &&
                "PAID".equals(b.state) &&
                b.online==0 &&
                b.cash>0
            );

            u.permit=b.id;

            u.untilAt=System.currentTimeMillis()+600000L;

        }else{

            check(
                Set.of(
                    "create",
                    "reset",
                    "save",
                    "enable",
                    "disable",
                    "logout",
                    "revoke"
                ).contains(x.op)
            );

            if(x.op.equals("enable")){
                u.enabled=true;
            }

            if(x.op.equals("disable")){
                u.enabled=false;
            }

            if(!x.op.equals("revoke")){

                u.ticket=null;

                u.expires=0;
            }

            u.permit=null;
            u.untilAt=0;
        }

        if(create){
            em.persist(u);
        }

        recordEvent(
            u,
            x.op+" "+u.job+
            (
                x.op.equals("approve")
                    ?" "+x.bill
                    :""
            )
        );

        return Map.of("secret",secret);
    }

    public static void enforce(

        EntityManager em,
        long food,
        long discount,
        String refund

    ){

        String who=ManagerAccess.actor();

        if(!who.startsWith("desk.")){
            return;
        }

        var u=em.find(
            User.class,
            who.substring(5),
            LockModeType.PESSIMISTIC_WRITE
        );

        check(
            u!=null &&
            u.enabled &&
            u.expires>System.currentTimeMillis()
        );

        if(refund==null){

            check(
                discount*100<=food*u.cap
            );

        }else{

            check(
                refund.equals(u.permit) &&
                u.untilAt>System.currentTimeMillis()
            );

            u.permit=null;
            u.untilAt=0;
        }
    }
}
