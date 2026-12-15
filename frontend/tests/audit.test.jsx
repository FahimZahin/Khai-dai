// @vitest-environment jsdom

import React from "react";

import {
    render,
    fireEvent,
    cleanup
} from "@testing-library/react";

import {
    it,
    expect,
    vi
} from "vitest";

import Audit from "../src/Audit";

it("reviews a drawer shortage and reloads the queue",async()=>{

    let done=false;

    const mock=vi.fn(async(url,opts)=>{

        if(opts.method==="POST"){
            done=true;
        }

        return {

            ok:true,

            json:async()=>({

                pending:done?0:1,

                rows:done?[]:[
                    {
                        id:4,
                        kind:"CLOSE",
                        stamp:1,
                        amount:-200,
                        flag:"Drawer variance"
                    }
                ]
            })
        };
    });

    vi.stubGlobal("fetch",mock);

    vi.stubGlobal(
        "prompt",
        ()=>"Checked register"
    );

    try{

        const ui=render(
            <Audit adminKey="test"/>
        );

        await ui.findByText(
            "BDT -2.00"
        );

        fireEvent.click(
            ui.getByText(/Needs review/)
        );

        fireEvent.click(
            await ui.findByText(
                "Record review"
            )
        );

        await ui.findByText(
            "No matching events."
        );

        expect(
            mock.mock.calls[2][0]
        ).toMatch(/review\/4$/);

        expect(
            JSON.parse(
                mock.mock.calls[2][1].body
            )
        ).toEqual({
            note:"Checked register"
        });

    }finally{

        cleanup();

        vi.unstubAllGlobals();
    }
});
