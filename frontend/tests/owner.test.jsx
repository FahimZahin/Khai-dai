// @vitest-environment jsdom

import React from "react";

import {
    render,
    fireEvent,
    cleanup
} from "@testing-library/react";

import {
    it,
    vi,
    expect
} from "vitest";

import OwnerCenter from "../src/OwnerCenter";

it("creates a host and hides the one-time key",async()=>{

    const mock=vi.fn(async(url,opt)=>({

        ok:true,

        json:async()=>opt.method==="POST"

            ?{secret:"KDU-demo"}

            :{
                users:[],
                history:[],
                backup:"checked"
            }
    }));

    vi.stubGlobal("fetch",mock);

    try{

        const ui=render(
            <OwnerCenter adminKey="demo"/>
        );

        fireEvent.click(
            ui.getByText("Owner Control Center")
        );

        await ui.findByText(/checked/);

        fireEvent.change(
            ui.getByLabelText("Login ID"),
            {target:{value:"north"}}
        );

        fireEvent.click(
            ui.getByText("Create account")
        );

        await ui.findByText("KDU-demo");

        expect(
            JSON.parse(
                mock.mock.calls[1][1].body
            )
        ).toMatchObject({
            name:"north",
            role:"host",
            cap:0
        });

        fireEvent.click(
            ui.getByText("Hide key")
        );

        expect(
            ui.queryByText("KDU-demo")
        ).toBeNull();

    }finally{

        cleanup();

        vi.unstubAllGlobals();
    }
});
