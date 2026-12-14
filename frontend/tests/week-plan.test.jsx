// @vitest-environment jsdom

import React from "react";

import {
  it,
  expect,
  vi
} from "vitest";

import {
  render,
  fireEvent,
  cleanup
} from "@testing-library/react";

import WeekPlan from "../src/WeekPlan";

it(
  "previews without publishing and clears stale proposals",

  async()=>{

    const mock=vi.fn(

      async()=>({

        ok:true,

        json:async()=>({

          picks:[],

          warnings:["Short"]
        })
      })
    );

    vi.stubGlobal("fetch",mock);

    try {

      const ui=render(

        <WeekPlan

          day="2030-01-01"

          url="/api/admin/roster"

          secret="test"

          done={()=>{}}

        />
      );

      fireEvent.click(
        ui.getByText("Preview week")
      );

      await ui.findByText("Short");

      expect(

        JSON.parse(
          mock.mock.calls[0][1].body
        ).approved

      ).toBeNull();

      expect(

        ui.getByText(
          "Publish week"
        ).disabled

      ).toBe(true);

      fireEvent.change(

        ui.getByLabelText(
          "Chefs per shift"
        ),

        {
          target:{
            value:"2"
          }
        }
      );

      expect(

        ui.queryByText(
          "Publish week"
        )

      ).toBeNull();

    } finally {

      cleanup();

      vi.unstubAllGlobals();
    }
  }
);
