package com.khaidai.backend;

import com.khaidai.backend.service.WeekPlanner;
import com.khaidai.backend.service.WeekPlanner.*;

import java.time.LocalDate;
import java.util.List;

public class WeekPlannerTests {

    @org.junit.jupiter.api.Test
    public void limits() {

        var day=LocalDate.of(
            2030,
            1,
            1
        );

        var staff=List.of(

            new Person(
                1,
                "A",
                "CHEF"
            ),

            new Person(
                2,
                "B",
                "WAITER"
            )
        );

        var saved=List.of(

            new Duty(
                1,
                day,
                540,
                1020,
                "PAID"
            ),

            new Duty(
                2,
                day,
                540,
                1020,
                "PLANNED"
            )
        );

        var d=WeekPlanner.make(

            new Rules(
                day,
                1,
                1,
                16,
                2
            ),

            staff,

            saved,

            0
        );

        if(
            d.picks().size()!=3 ||

            d.picks().stream()
                .anyMatch(p->
                    p.day().equals(day)
                ) ||

            d.warnings().isEmpty()
        ) {

            throw new AssertionError(
                "Leave, existing shift or hours cap"
            );
        }

        var prior=List.of(

            new Duty(
                1,
                day.minusDays(1),
                540,
                1020,
                "PLANNED"
            )
        );

        var next=WeekPlanner.make(

            new Rules(
                day,
                1,
                0,
                48,
                1
            ),

            staff,

            prior,

            0
        );

        if(

            next.picks().size()!=3 ||

            next.picks()
                .get(0)
                .day()
                .equals(day)

        ) {

            throw new AssertionError(
                "Streak"
            );
        }

        if(

            !next.equals(

                WeekPlanner.make(

                    new Rules(
                        day,
                        1,
                        0,
                        48,
                        1
                    ),

                    staff,

                    prior,

                    0
                )
            )

        ) {

            throw new AssertionError(
                "Unstable"
            );
        }
    }
}
