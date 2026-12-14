import {it,expect} from "vitest";

import {attendance} from "../src/Roster";

it("distinguishes absence, late arrival and leave",()=>{

  const s={

    begin:1000,

    finish:100000,

    arrival:null,

    decision:"PLANNED"
  };

  expect(
    attendance(s,100000)
  ).toBe("Absent");

  expect(
    attendance(
      {...s,arrival:61000},
      100000
    )
  ).toBe("Late 1 min");

  expect(
    attendance(
      {...s,decision:"PAID"},
      100000
    )
  ).toBe("PAID leave");
});
