// @vitest-environment jsdom

import React from "react";

import {
    it,
    expect,
    vi
} from "vitest";

import {
    render,
    cleanup,
    fireEvent
} from "@testing-library/react";

import ManagerDashboard from "../src/ManagerDashboard";

it("host loads only access and floor, then logs out",async()=>{

    const mock=vi.fn(async url=>({

        ok:true,

        json:async()=>

            url.endsWith("/access")

                ?{
                    name:"front",
                    role:"host"
                }

                :{
                    time:"2026-12-16T09:00",
                    desks:[],
                    parties:[]
                }
    }));

    vi.stubGlobal("fetch",mock);

    try{

        const ui=render(
            <ManagerDashboard/>
        );

        fireEvent.change(
            ui.getByLabelText("Access key"),
            {
                target:{
                    value:"test"
                }
            }
        );

        fireEvent.click(
            ui.getByText("Open Dashboard")
        );

        await ui.findByText("Dining floor");

        expect(
            mock.mock.calls.map(
                c=>c[0].split("/").pop()
            )
        ).toEqual([
            "access",
            "floor"
        ]);

        expect(
            ui.queryByText("Staff Management")
        ).toBeNull();

        fireEvent.click(
            ui.getByText("Logout")
        );

        await ui.findByText(
            "Open Dashboard"
        );

    }finally{

        cleanup();

        vi.unstubAllGlobals();
    }
});
