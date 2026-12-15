// @vitest-environment jsdom

import React from "react";
import {
    render,
    fireEvent,
    cleanup,
    waitFor
} from "@testing-library/react";

import {vi,it,expect} from "vitest";
import Floor from "../src/Floor";

it("blocks cleaning tables and sends the selected table",async()=>{

    const board={
        time:"2026-12-16T18:00",

        desks:["Cleaning","Open"].map(
            (state,id)=>({
                state,
                id,
                num:id+1,
                capacity:4
            })
        ),

        parties:[{
            id:"x",
            label:"Ann",
            guests:2,
            seats:[],
            joined:"2026-12-16T17:55"
        }]
    };

    const mock=vi.fn(async()=>({
        ok:true,
        json:async()=>board
    }));

    vi.stubGlobal("fetch",mock);

    try{

        const ui=render(
            <Floor adminKey="test"/>
        );

        expect(
            (await ui.findByText("Cleaning"))
                .closest("button").disabled
        ).toBe(true);

        fireEvent.click(
            ui.getByText("Open")
        );

        fireEvent.click(
            ui.getByText("Seat here")
        );

        await waitFor(
            ()=>expect(
                mock.mock.calls.length
            ).toBeGreaterThanOrEqual(3)
        );

        expect(
            JSON.parse(
                mock.mock.calls[1][1].body
            )
        ).toMatchObject({
            op:"seat",
            id:"x",
            seats:[1]
        });

    }finally{

        cleanup();
        vi.unstubAllGlobals();
    }
});

it("queues ten guests with revision zero and keeps the selected table",async()=>{

    const board={
        time:"2026-12-16T01:42",
        desks:[
            {
                id:7,
                num:7,
                capacity:5,
                state:"Open"
            }
        ],
        parties:[]
    };

    const mock=vi.fn(async()=>({
        ok:true,
        json:async()=>board
    }));

    vi.stubGlobal("fetch",mock);

    try{

        const ui=render(
            <Floor adminKey="test"/>
        );

        fireEvent.click(
            await ui.findByText("Open")
        );

        fireEvent.change(
            ui.getByLabelText("Party name"),
            {target:{value:"Birthday"}}
        );

        fireEvent.change(
            ui.getByLabelText("Guests"),
            {target:{value:"10"}}
        );

        fireEvent.click(
            ui.getByText("Add walk-in")
        );

        await waitFor(()=>
            expect(mock.mock.calls.length)
                .toBeGreaterThanOrEqual(3)
        );

        expect(
            JSON.parse(mock.mock.calls[1][1].body)
        ).toEqual({
            op:"join",
            label:"Birthday",
            guests:10,
            minutes:60,
            seats:[],
            revision:0
        });

        expect(
            ui.getByText("Open")
                .closest("button")
                .getAttribute("aria-pressed")
        ).toBe("true");

    }finally{

        cleanup();
        vi.unstubAllGlobals();
    }
});
