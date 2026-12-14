// @vitest-environment jsdom

import React from "react";

import {
  render,
  fireEvent,
  cleanup
} from "@testing-library/react";

import {
  expect,
  it,
  vi
} from "vitest";

import Cashier,{
  paisa,
  share
} from "../src/Cashier";

it("uses exact paisa and rejects invalid cash",()=>{

  expect(
    paisa("1500.01")
  ).toBe(150001);

  for(const x of [
    "",
    "-1",
    "1.001",
    "1e2"
  ]) {

    expect(
      ()=>paisa(x)
    ).toThrow();
  }
});

it("splits without losing paisa",()=>{

  let left=10000;

  for(const n of [3,2,1]) {

    left-=share(left,n);
  }

  expect(left).toBe(0);
});

it("opens a drawer and requests the latest balance",async()=>{

  let open=false;

  const mock=vi.fn(async(url,opt)=>{

    if(opt.method==="POST") {

      open=true;

      return {ok:true};
    }

    return {

      ok:true,

      json:async()=>({

        tills:open

          ?[{
            active:"OPEN",
            id:"test",
            opening:10000,
            expected:10000
          }]

          :[],

        checks:[],

        bills:[],

        entries:[]
      })
    };
  });

  vi.stubGlobal("fetch",mock);

  vi.stubGlobal("prompt",()=>"100");

  vi.stubGlobal("confirm",()=>true);

  try {

    const ui=render(
      <Cashier adminKey="test"/>
    );

    fireEvent.click(
      await ui.findByText("Open drawer")
    );

    await ui.findByText("Close drawer");

    expect(
      JSON.parse(
        mock.mock.calls[1][1].body
      ).amount
    ).toBe(10000);

  } finally {

    cleanup();

    vi.unstubAllGlobals();
  }
});
