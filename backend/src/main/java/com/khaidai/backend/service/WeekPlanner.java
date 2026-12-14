package com.khaidai.backend.service;

import java.time.*;
import java.util.*;

public class WeekPlanner {

    public record Person(
        long id,
        String name,
        String role
    ) {}

    public record Duty(
        long worker,
        LocalDate day,
        int begin,
        int finish,
        String decision
    ) {

        boolean work() {

            return !Set.of(
                "PAID",
                "UNPAID"
            ).contains(decision);
        }
    }

    public record Rules(
        LocalDate day,
        int chefs,
        int waiters,
        int hours,
        int streak
    ) {}

    public record Pick(
        Person person,
        LocalDate day,
        int hour,
        String alternate
    ) {}

    public record Draft(
        List<Pick> picks,
        List<String> warnings
    ) {}

    static int minutes(
        List<Duty> all,
        long id,
        LocalDate day
    ) {

        return all.stream()

            .filter(d->
                d.worker==id &&
                d.work() &&
                !d.day.isBefore(day) &&
                d.day.isBefore(day.plusDays(7))
            )

            .mapToInt(d->
                d.finish-d.begin
            )

            .sum();
    }

    static boolean eligible(
        List<Duty> all,
        long id,
        LocalDate day,
        Rules r
    ) {

        Set<LocalDate> worked=new HashSet<>();

        for(var d:all) {

            if(d.worker==id) {

                if(d.day.equals(day)) {
                    return false;
                }

                if(d.work()) {
                    worked.add(d.day);
                }
            }
        }

        int n=1;

        while(
            worked.contains(
                day.minusDays(n)
            )
        ) {
            n++;
        }

        for(
            int i=1;
            worked.contains(day.plusDays(i));
            i++
        ) {
            n++;
        }

        if(n>r.streak) {
            return false;
        }

        for(int i=0;i<7;i++) {

            if(
                minutes(
                    all,
                    id,
                    day.minusDays(i)
                )+480>r.hours*60
            ) {
                return false;
            }
        }

        return true;
    }

    public static Draft make(

        Rules r,

        List<Person> staff,

        List<Duty> saved,

        long now

    ) {

        var all=new ArrayList<>(saved);

        var picks=new ArrayList<Pick>();

        var warnings=new ArrayList<String>();

        // Detect existing workload violations.

        for(var p:staff) {

            for(int i=-6;i<7;i++) {

                if(
                    minutes(
                        all,
                        p.id,
                        r.day.plusDays(i)
                    )>r.hours*60
                ) {

                    warnings.add(
                        p.name+
                        " exceeds the rolling hours limit"
                    );

                    break;
                }
            }
        }

        // Detect leave requests and long existing shifts.

        for(var d:saved) {

            if(
                !d.day.isBefore(r.day) &&
                d.day.isBefore(r.day.plusDays(7))
            ) {

                if(
                    "REQUESTED".equals(
                        d.decision
                    )
                ) {

                    warnings.add(
                        d.day+
                        " pending leave #"+
                        d.worker+
                        " counted until approved"
                    );
                }

                if(
                    d.work() &&
                    d.finish-d.begin>480
                ) {

                    warnings.add(
                        d.day+
                        " over 8 hours #"+
                        d.worker
                    );
                }
            }
        }

        // Generate seven days of assignments.

        for(int i=0;i<7;i++) {

            var day=r.day.plusDays(i);

            for(int hour:new int[]{9,15}) {

                for(String role:List.of(
                    "CHEF",
                    "WAITER"
                )) {

                    String label=
                        day+" "+
                        hour+":00 "+
                        role;

                    int need=
                        role.equals("CHEF")
                        ?r.chefs
                        :r.waiters;

                    var team=staff.stream()

                        .filter(p->
                            role.equals(p.role)
                        )

                        .toList();

                    // Count existing coverage.

                    long covered=all.stream()

                        .filter(d->
                            d.work() &&
                            d.day.equals(day) &&
                            d.begin<=hour*60 &&
                            d.finish>=(hour+8)*60 &&

                            team.stream().anyMatch(
                                p->p.id==d.worker
                            )
                        )

                        .count();

                    long start=day

                        .atTime(hour,0)

                        .atZone(
                            ZoneId.of("Asia/Dhaka")
                        )

                        .toInstant()

                        .toEpochMilli();

                    if(start<=now) {
                        continue;
                    }

                    // Fill uncovered positions only.

                    for(long k=covered;k<need;k++) {

                        var pool=team.stream()

                            .filter(p->
                                eligible(
                                    all,
                                    p.id,
                                    day,
                                    r
                                )
                            )

                            .sorted(

                                Comparator.comparingInt(
                                    (Person p)->minutes(
                                        all,
                                        p.id,
                                        day.minusDays(6)
                                    )
                                )

                                .thenComparingLong(p->

                                    all.stream()

                                        .filter(d->
                                            d.worker==p.id &&
                                            d.work() &&
                                            d.day.isBefore(day) &&
                                            d.begin==hour*60
                                        )

                                        .count()
                                )

                                .thenComparingLong(p->
                                    Math.floorMod(
                                        p.id+day.toEpochDay(),
                                        Math.max(
                                            1,
                                            staff.size()
                                        )
                                    )
                                )

                                .thenComparingLong(
                                    Person::id
                                )
                            )

                            .toList();

                        if(pool.isEmpty()) {

                            warnings.add(
                                label+
                                " short by "+
                                (need-k)
                            );

                            break;
                        }

                        var p=pool.get(0);

                        String alternate=
                            pool.size()>1

                            ?pool.get(1).name+
                                " #"+
                                pool.get(1).id

                            :"None";

                        picks.add(
                            new Pick(
                                p,
                                day,
                                hour,
                                alternate
                            )
                        );

                        all.add(
                            new Duty(
                                p.id,
                                day,
                                hour*60,
                                (hour+8)*60,
                                "PLANNED"
                            )
                        );
                    }
                }
            }
        }

        return new Draft(
            picks,
            warnings
        );
    }
}
