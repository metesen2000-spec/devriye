import test from "node:test";
import assert from "node:assert/strict";
import {calculateAnalytics} from "../src/analytics.js";

const now=Date.UTC(2026,11,29,12);
test("analytics filters by form and period, then calculates average score and pass rate",()=>{
 const records=[
  {id:"a",formId:"f1",createdAt:new Date(now-86400000).toISOString(),score:80,passed:true},
  {id:"b",formId:"f1",createdAt:new Date(now-2*86400000).toISOString(),score:60,passed:false},
  {id:"c",formId:"f2",createdAt:new Date(now-86400000).toISOString(),score:100,passed:true},
  {id:"old",formId:"f1",createdAt:new Date(now-40*86400000).toISOString(),score:20,passed:false}
 ];
 const result=calculateAnalytics({records,issues:[],formId:"f1",days:30,now});
 assert.equal(result.recordCount,2);
 assert.equal(result.averageScore,70);
 assert.equal(result.passRate,50);
});
test("analytics calculates average issue close time, overdue rate and root causes",()=>{
 const issues=[
  {id:"a",formId:"f1",status:"Doğrulandı",createdAt:new Date(now-6*3600000).toISOString(),verifiedAt:new Date(now-2*3600000).toISOString(),dueAt:new Date(now-3600000).toISOString(),sourceQuestionLabel:"Cihaz çalışıyor mu?"},
  {id:"b",formId:"f1",status:"İşleniyor",createdAt:new Date(now-3*3600000).toISOString(),dueAt:new Date(now-1000).toISOString(),sourceQuestionLabel:"Hasar var mı?"},
  {id:"c",formId:"f1",status:"İşleniyor",createdAt:new Date(now-2*3600000).toISOString(),dueAt:new Date(now+3600000).toISOString(),sourceQuestionLabel:"Hasar var mı?"}
 ];
 const result=calculateAnalytics({records:[],issues,formId:"all",days:30,now});
 assert.equal(result.averageCloseHours,4);
 assert.equal(result.delayRate,100/3);
 assert.deepEqual(result.rootCauses.map(x=>[x.label,x.count]),[["Hasar var mı?",2],["Cihaz çalışıyor mu?",1]]);
});
test("analytics returns a 14-day score trend derived from records",()=>{
 const records=[{formId:"f",createdAt:new Date(now).toISOString(),score:88,passed:true}];
 const result=calculateAnalytics({records,issues:[],now,days:"all"});
 assert.equal(result.dailyTrend.length,14);
 assert.equal(result.dailyTrend.at(-1).score,88);
 assert.equal(result.dailyTrend.at(-1).count,1);
});
test("analytics returns null metrics for empty data instead of invented values",()=>{
 const result=calculateAnalytics({records:[],issues:[],now});
 assert.equal(result.averageScore,null);
 assert.equal(result.passRate,null);
 assert.equal(result.averageCloseHours,null);
 assert.equal(result.delayRate,null);
 assert.equal(result.recordCount,0);
});
