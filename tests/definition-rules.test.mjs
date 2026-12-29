import test from "node:test";
import assert from "node:assert/strict";
import {buildTaskOccurrences,nextFormVersion} from "../src/definition-rules.js";

test("form version increments without changing prior versions",()=>{
 const versions=[{formId:"f1",version:1},{formId:"f1",version:3},{formId:"f2",version:9}];
 assert.equal(nextFormVersion(versions,"f1"),4);
 assert.equal(nextFormVersion(versions,"new-form"),1);
});
test("daily and weekly recurring tasks generate inclusive occurrences",()=>{
 const daily=buildTaskOccurrences({date:"2026-12-29",startTime:"08:00",endTime:"09:00",repeat:"daily",repeatUntil:"2027-01-01"});
 assert.equal(daily.length,4);
 assert.equal(daily[3].occurrenceDate,"2027-01-01");
 const weekly=buildTaskOccurrences({date:"2026-12-29",startTime:"08:00",endTime:"09:00",repeat:"weekly",repeatUntil:"2027-01-19"});
 assert.equal(weekly.length,4);
});
test("monthly recurrence clamps short months and preserves the original anchor day",()=>{
 const monthly=buildTaskOccurrences({date:"2027-01-31",startTime:"08:00",endTime:"09:00",repeat:"monthly",repeatUntil:"2027-03-31"});
 assert.deepEqual(monthly.map(x=>x.occurrenceDate),["2027-01-31","2027-02-28","2027-03-31"]);
});
test("overnight task windows end on the next day",()=>{
 const [task]=buildTaskOccurrences({date:"2026-12-29",startTime:"22:00",endTime:"06:00"});
 assert.equal(new Date(task.dueAt).getDate(),30);
});
test("recurrence rejects missing end dates and excessive occurrence counts",()=>{
 assert.throws(()=>buildTaskOccurrences({date:"2026-12-29",startTime:"08:00",endTime:"09:00",repeat:"daily"}),/bitiş tarihi zorunludur/i);
 assert.throws(()=>buildTaskOccurrences({date:"2026-01-01",startTime:"08:00",endTime:"09:00",repeat:"daily",repeatUntil:"2026-06-01"}),/90 kez/i);
});
