// @vitest-environment jsdom

import React from "react";

import {
  it,
  expect,
  vi
} from "vitest";

import {
  render,
  cleanup
} from "@testing-library/react";

import Payroll from "../src/Payroll";

it("blocks payment for open work",async()=>{

  vi.stubGlobal(
    "fetch",
    vi.fn(async()=>({

      ok:true,

      json:async()=>[{
        id:1,
        name:"A",
        role:"CHEF",
        completed:2,
        unfinished:true,

        sheet:{
          revision:1,
          rate:100,
          extra:150,
          amount:800,
          regularMs:28800000,
          extraMs:0
        }
      }]
    }))
  );

  try {

    const ui=render(
      <Payroll adminKey="test"/>
    );

    expect(
      (
        await ui.findByText(
          "Record saved amount as paid"
        )
      ).disabled
    ).toBe(true);

    expect(
      ui.getByText(/Open work excluded/)
    ).toBeTruthy();

  } finally {

    cleanup();

    vi.unstubAllGlobals();
  }
});
