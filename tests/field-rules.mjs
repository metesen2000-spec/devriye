import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";

const context={TextDecoder,TextEncoder,URL,Uint8Array,ArrayBuffer,DataView,Math,Number,String,RegExp,Error,Object,console};
context.self=context;
vm.runInNewContext(fs.readFileSync("vendor/mgrs.min.js","utf8"),context,{filename:"vendor/mgrs.min.js"});
globalThis.mgrs=context.mgrs;
const rules=await import("../src/field-rules.js");

const normalized=rules.normalizeMgrs("35 SMD 2344-2946");
assert.equal(normalized,"35SMD23442946");
assert.deepEqual({...rules.splitMgrs(normalized)},{zone:35,band:"S",square:"MD",easting:"2344",northing:"2946",normalized});

const known=globalThis.mgrs.forward([0.1,0.1],4);
const center=globalThis.mgrs.toPoint(known);
const inside=rules.validateMgrsPosition({
  target:known,longitude:center[0],latitude:center[1],accuracy:2
});
assert.equal(inside.ok,true,"10m MGRS hücresinin merkezi doğru kabul edilmeli");
assert.equal(inside.precisionMeters,10);

const bounds=globalThis.mgrs.inverse(known);
const outside=rules.validateMgrsPosition({
  target:known,longitude:bounds[2]+0.001,latitude:center[1],accuracy:2
});
assert.equal(outside.ok,false,"MGRS hücresi dışındaki konum reddedilmeli");
assert.match(outside.reason,/dışında/);

const inaccurate=rules.validateMgrsPosition({
  target:known,longitude:center[0],latitude:center[1],accuracy:10.1
});
assert.equal(inaccurate.ok,false,"GPS ±10m eşiği üzerindeki ölçüm reddedilmeli");

assert.throws(()=>rules.normalizeMgrs("35 SMD 2344-29"),/MGRS biçimi geçersiz/);
assert.throws(()=>rules.normalizeMgrs("61 SMD 2344-2946"),/1–60/);

assert.equal(rules.normalizeVerificationToken("DEVRIYE:AbC-123"),"abc-123");
assert.equal(rules.normalizeVerificationToken("https://example.test/app/?verify=AbC-123"),"abc-123");

const tokenBytes=new TextEncoder().encode("DEVRIYE:ABC123");
const ndefBytes=new Uint8Array(3+tokenBytes.length);ndefBytes[0]=2;ndefBytes[1]=101;ndefBytes[2]=110;ndefBytes.set(tokenBytes,3);
const record={recordType:"text",data:new DataView(ndefBytes.buffer)};
assert.equal(rules.decodeNdefTextRecord(record),"abc123");

const questions=[
 {id:"yes",type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
 {id:"clean",type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
 {id:"note",type:"text",required:false,weight:0,scoreable:false},
 {id:"photo",number:4,type:"photo",required:true,weight:0,scoreable:false}
];
const missing=rules.validateFormAnswers(questions,{yes:"yes",clean:"no",note:""});
assert.deepEqual(missing,{ok:false,missing:[4]});
const answers={yes:"yes",clean:"no",note:"Not",photo:{dataUrl:"data:image/jpeg;base64,AA=="}};
assert.deepEqual(rules.validateFormAnswers(questions,answers),{ok:true,missing:[]});
assert.equal(rules.calculateWeightedScore(questions,answers),50);
assert.deepEqual(rules.triggerQuestions(questions,answers).map(q=>q.id),["clean"]);
assert.equal(rules.isNdefSupported(),false,"Node test ortamında Web NFC destekli sayılmamalı");

console.log("Aşama 2 MGRS, token, NFC text, tetikleyici, skor ve zorunlu form kuralları geçti.");
