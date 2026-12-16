package com.khaidai.backend.controller;

import com.khaidai.backend.controller.MenuController.MenuItem;
import com.khaidai.backend.service.MenuCatalog;
import java.util.*;
import java.math.BigDecimal;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/admin/menu/studio")
@CrossOrigin(originPatterns={
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://192.168.*:*",
    "http://10.*:*",
    "http://172.*:*"
})
public class MenuStudio {

    final JdbcTemplate db;

    final String key;

    static final ObjectMapper json = new ObjectMapper();

    public MenuStudio(
        JdbcTemplate db,
        @org.springframework.beans.factory.annotation.Value(
            "${khaidai.admin.api-key:}"
        ) String key
    ){
        this.db = db;
        this.key = key;

        db.execute(
            "create table if not exists menu_edits(" +
            "id integer primary key," +
            "rev integer not null," +
            "body text not null)"
        );

        db.execute(
            "create sequence if not exists menu_ids start with 1000"
        );
    }

    public record Edit(
        int rev,
        MenuItem item
    ){}

    static List<Edit> edits(JdbcTemplate db){

        return db.query(
            "select rev,body from menu_edits order by id",
            (r,i) -> new Edit(
                r.getInt(1),
                json.readValue(
                    r.getString(2),
                    MenuItem.class
                )
            )
        );
    }

    static MenuItem copy(
        MenuItem m,
        int id,
        boolean available
    ){
        return new MenuItem(
            id,
            m.name().trim(),
            m.category().trim(),
            m.description(),
            m.price(),
            m.time(),
            m.defaultSpice(),
            m.spiceOptions(),
            m.ingredients(),
            m.allergens(),
            m.addons(),
            m.image(),
            available
        );
    }

    public static List<MenuCatalog.FoodItem> foods(
        JdbcTemplate db
    ){
        return new MenuController(db)
            .menu()
            .stream()
            .map(m -> new MenuCatalog.FoodItem(
                m.id(),
                m.name(),
                m.price(),
                m.time(),
                Set.copyOf(m.spiceOptions()),
                m.addons()
                    .stream()
                    .collect(
                        java.util.stream.Collectors.toMap(
                            MenuCatalog.Addon::id,
                            a -> a
                        )
                    )
            ))
            .toList();
    }

    public static MenuCatalog.FoodItem find(
        JdbcTemplate db,
        Integer id
    ){
        return foods(db)
            .stream()
            .filter(f -> f.id().equals(id))
            .findFirst()
            .orElse(null);
    }

    void auth(String k){

        if(key.isBlank() || !key.equals(k)){
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED
            );
        }
    }

    @GetMapping
    public List<Edit> list(
        @RequestHeader("X-Admin-Key") String k
    ){
        auth(k);

        Map<Integer,Edit> rows = new TreeMap<>();

        new MenuController(db)
            .defaults()
            .forEach(m -> rows.put(
                m.id(),
                new Edit(0,m)
            ));

        edits(db).forEach(
            e -> rows.put(e.item.id(),e)
        );

        return List.copyOf(rows.values());
    }

    static void check(boolean ok){

        if(!ok){
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST
            );
        }
    }

    static boolean text(String s,int n){

        return s != null &&
            !s.isBlank() &&
            s.length() <= n;
    }

    static boolean price(BigDecimal p){

        return p != null &&
            p.signum() >= 0 &&
            p.scale() <= 2 &&
            p.compareTo(
                BigDecimal.valueOf(100000)
            ) <= 0;
    }

    @PostMapping
    @org.springframework.transaction.annotation.Transactional
    public Edit save(
        @RequestHeader("X-Admin-Key") String k,
        @RequestBody Edit e
    ){
        auth(k);

        var m = e.item;

        check(
            m != null &&
            text(m.name(),80) &&
            text(m.category(),40) &&
            !m.category()
                .trim()
                .equalsIgnoreCase("All")
        );

        check(
            price(m.price()) &&
            m.price().signum() > 0 &&
            m.time() > 0 &&
            m.time() <= 240 &&
            text(m.description(),500)
        );

        check(
            m.spiceOptions() != null &&
            m.defaultSpice() != null &&
            m.spiceOptions().contains(m.defaultSpice()) &&
            List.of(
                "Not Spicy",
                "Mild",
                "Medium",
                "Hot"
            ).containsAll(m.spiceOptions())
        );

        check(
            m.ingredients() != null &&
            m.allergens() != null &&
            !m.ingredients().isEmpty() &&
            !m.allergens().isEmpty()
        );

        for(var a : List.of(
            m.ingredients(),
            m.allergens()
        )){
            check(
                a.size() <= 50 &&
                a.stream().allMatch(
                    s -> text(s,100)
                )
            );
        }

        check(
            text(m.image(),400000) &&
            (
                m.image().startsWith("https://") ||
                m.image().matches(
                    "data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*"
                )
            )
        );

        Set<String> ids = new HashSet<>();

        check(
            m.addons() != null &&
            m.addons().size() <= 20
        );

        for(var a : m.addons()){

            check(
                a != null &&
                text(a.name(),60) &&
                price(a.price()) &&
                a.id() != null &&
                a.id().matches("[a-z0-9-]{1,40}") &&
                ids.add(a.id())
            );
        }

        int id = m.id();

        if(id == 0){

            id = db.queryForObject(
                "select nextval('menu_ids')",
                Integer.class
            );

        }else{

            check(
                id > 0 &&
                (
                    e.rev > 0 ||
                    MenuCatalog.findById(id) != null
                )
            );
        }

        var result = copy(m,id,true);

        String body = json.writeValueAsString(result);

        try{

            if(e.rev == 0){

                db.update(
                    "insert into menu_edits(id,rev,body) values(?,1,?)",
                    id,
                    body
                );

            }else if(

                db.update(
                    "update menu_edits " +
                    "set body=?,rev=rev+1 " +
                    "where id=? and rev=?",
                    body,
                    id,
                    e.rev
                ) == 0

            ){
                throw new ResponseStatusException(
                    HttpStatus.CONFLICT
                );
            }

        }catch(
            org.springframework.dao.DuplicateKeyException ex
        ){

            throw new ResponseStatusException(
                HttpStatus.CONFLICT
            );
        }

        return new Edit(e.rev+1,result);
    }
}
