import {it,expect} from "vitest";
import {daily} from "../src/Attendance";

it("splits overnight work and separates breaks",()=>{

  const day="2026-12-15";

  const start=Date.parse(
    day+"T00:00:00+06:00"
  );

  const h=3600000;

  const row={
    worker:1,
    name:"Chef",
    phase:"WORK",
    start:start-h,
    stop:start+h
  };

  const result=daily([

    row,

    {
      ...row,
      phase:"BREAK",
      start:start+h,
      stop:start+2*h
    },

    {
      ...row,
      start:start+2*h,
      stop:null
    }

  ],day,start+10*h);

  expect(result[0][1].work).toBe(9*h);

  expect(result[0][1].rest).toBe(h);
});
