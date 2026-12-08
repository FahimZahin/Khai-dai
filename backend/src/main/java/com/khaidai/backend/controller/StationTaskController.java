package com.khaidai.backend.controller;

import com.khaidai.backend.entity.KitchenStation;
import com.khaidai.backend.service.*;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
@CrossOrigin(originPatterns={"http://localhost:*","http://127.0.0.1:*","http://192.168.*:*","http://10.*:*","http://172.*:*"})
public class StationTaskController {
    private final StationTasks tasks;
    private final KitchenStationService manager;
    private final ChefAuthService chefs;
    private final WaiterAuthService waiters;
    private final JdbcTemplate db;

    public StationTaskController(StationTasks tasks, KitchenStationService manager,
            ChefAuthService chefs, WaiterAuthService waiters, JdbcTemplate db) {
        this.tasks=tasks; this.manager=manager; this.chefs=chefs; this.waiters=waiters; this.db=db;
    }

    public record Coverage(long id, String name, String station) {}
    public record Board(List<StationTasks.Ticket> tickets, List<Coverage> chefs) {}
    public record Change(String state) {}
    public record Routing(KitchenStation station) {}

    @GetMapping("/admin/station-tasks")
    public Board overview(@RequestHeader("X-Admin-Key") String key) {
        manager.validate(key);
        return new Board(tasks.board("manager",0), db.query(
            "select id,name,kitchen_station from staff_members where active and role='CHEF' order by name,id",
            (r,n) -> new Coverage(r.getLong(1),r.getString(2),r.getString(3))));
    }
    @PutMapping("/admin/station-tasks/coverage/{id}")
    public void coverage(@RequestHeader("X-Admin-Key") String key, @PathVariable long id, @RequestBody Routing body) {
        manager.validate(key);
        if (db.update("update staff_members set kitchen_station=? where id=? and active and role='CHEF'",
                body.station()==null ? null : body.station().name(),id) != 1)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
    @GetMapping("/{role:chef|waiter}/station-tasks")
    public Board mine(@PathVariable String role, @RequestHeader("Authorization") String auth) {
        return new Board(tasks.board(role, actor(role,auth)), List.of());
    }
    @PatchMapping("/{role:chef|waiter}/station-tasks/{number}/{id}")
    public void progress(@PathVariable String role, @PathVariable String number, @PathVariable long id,
            @RequestHeader("Authorization") String auth, @RequestBody Change body) {
        tasks.progress(number,id,role,actor(role,auth),body.state());
    }
    private long actor(String role, String auth) {
        return ("chef".equals(role) ? chefs.authenticate(auth) : waiters.authenticate(auth)).chefId();
    }
}
