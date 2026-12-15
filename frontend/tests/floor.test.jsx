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
