import test from "node:test";
import assert from "node:assert/strict";
import * as mgrs from "../src/vendor/mgrs.esm.js";
import * as rules from "../src/field-rules.js";

globalThis.mgrs=mgrs;

test("MGRS 10 m normalizasyonu ve bölümlendirme",()=>{
 const normalized=rules.normalizeMgrs("35 SMD 2344-2946");
 assert.equal(normalized,"35SMD23442946");
 assert.deepEqual(rules.splitMgrs(normalized),{zone:35,band:"S",square:"MD",easting:"2344",northing:"2946",normalized});
 assert.throws(()=>rules.normalizeMgrs("35 SMD 2344-29"),/MGRS biçimi geçersiz/);
 assert.throws(()=>rules.normalizeMgrs("61 SMD 2344-2946"),/1–60/);
});
test("MGRS hücre merkezi kabul edilir, hücre dışı ve ±10 m üstü reddedilir",()=>{
 const known=mgrs.forward([0.1,0.1],4),center=mgrs.toPoint(known);
 const inside=rules.validateMgrsPosition({target:known,longitude:center[0],latitude:center[1],accuracy:2});
 assert.equal(inside.ok,true);
 assert.equal(inside.precisionMeters,10);
 const bounds=mgrs.inverse(known);
 const outside=rules.validateMgrsPosition({target:known,longitude:bounds[2]+0.001,latitude:center[1],accuracy:2});
 assert.equal(outside.ok,false);
 assert.match(outside.reason,/dışında/);
 const inaccurate=rules.validateMgrsPosition({target:known,longitude:center[0],latitude:center[1],accuracy:10.1});
 assert.equal(inaccurate.ok,false);
});
test("QR ve NFC doğrulama tokenları normalleştirilir",()=>{
 assert.equal(rules.normalizeVerificationToken("DEVRIYE:AbC-123"),"abc-123");
 assert.equal(rules.normalizeVerificationToken("https://example.test/app/?verify=AbC-123"),"abc-123");
 const tokenBytes=new TextEncoder().encode("DEVRIYE:ABC123");
 const bytes=new Uint8Array(3+tokenBytes.length);bytes[0]=2;bytes[1]=101;bytes[2]=110;bytes.set(tokenBytes,3);
 assert.equal(rules.decodeNdefTextRecord({recordType:"text",data:new DataView(bytes.buffer)}),"abc123");
 assert.equal(rules.decodeNdefTextRecord({recordType:"url",data:"https://example.test/?verify=XYZ"}),"xyz");
});
test("Zorunlu form alanları, ağırlıklı skor ve tetikleyici cevap",()=>{
 const questions=[
  {id:"yes",number:1,type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
  {id:"clean",number:2,type:"yesno",required:true,weight:50,scoreable:true,trigger:"no"},
  {id:"note",number:3,type:"text",required:false,weight:0,scoreable:false},
  {id:"photo",number:4,type:"photo",required:true,weight:0,scoreable:false}
 ];
 assert.deepEqual(rules.validateFormAnswers(questions,{yes:"yes",clean:"no",note:""}),{ok:false,missing:[4]});
 const answers={yes:"yes",clean:"no",note:"Not",photo:"media-1"};
 assert.deepEqual(rules.validateFormAnswers(questions,answers),{ok:true,missing:[]});
 assert.equal(rules.calculateWeightedScore(questions,answers),50);
 assert.equal(rules.calculateWeightedScore(questions,{yes:"yes",clean:"no"}),50);
 assert.deepEqual(rules.triggerQuestions(questions,answers).map(q=>q.id),["clean"]);
});
test("NFC yalnız desteklenen güvenli bağlamda etkin kabul edilir",()=>{
 assert.equal(rules.isNdefSupported(),false);
});

test("görev zaman penceresi başlangıç, aktif ve kaçırıldı durumlarını ayırır",()=>{
 const task={startsAt:"2026-12-29T10:00:00.000Z",dueAt:"2026-12-29T11:00:00.000Z"};
 assert.equal(rules.taskWindowStatus(task,Date.parse("2026-12-29T09:59:59.000Z")),"upcoming");
 assert.equal(rules.taskWindowStatus(task,Date.parse("2026-12-29T10:30:00.000Z")),"active");
 assert.equal(rules.taskWindowStatus(task,Date.parse("2026-12-29T11:00:01.000Z")),"missed");
 assert.equal(rules.taskWindowStatus({startsAt:"bad",dueAt:"bad"},Date.now()),"invalid");
});
test("sorun durum geçişleri gerekçe zorunluluğu ve gecikme etiketi uygular",()=>{
 const opened={id:"i-1",status:"Açık",dueAt:"2026-12-30T00:00:00.000Z"};
 const working=rules.transitionIssue(opened,"start",{now:"2026-12-29T12:00:00.000Z"});
 assert.equal(working.status,"İşleniyor");
 const solved=rules.transitionIssue(working,"resolve",{now:"2026-12-29T12:30:00.000Z"});
 assert.equal(solved.status,"Çözüldü");
 assert.throws(()=>rules.transitionIssue(solved,"reject",{reason:""}),/Ret gerekçesi zorunludur/);
 const rejected=rules.transitionIssue(solved,"reject",{reason:"Kanıt yetersiz",now:"2026-12-29T13:00:00.000Z"});
 assert.equal(rejected.status,"İşleniyor");
 assert.equal(rejected.rejectionReason,"Kanıt yetersiz");
 assert.throws(()=>rules.transitionIssue(opened,"verify"),/Geçersiz sorun durum geçişi/);
 const verified=rules.transitionIssue(solved,"verify",{now:"2026-12-29T14:00:00.000Z"});
 assert.equal(rules.displayIssueStatus({...verified,dueAt:"2026-12-28T00:00:00.000Z"},Date.parse("2026-12-29T15:00:00.000Z")),"Doğrulandı");
 assert.equal(rules.displayIssueStatus({...working,dueAt:"2026-12-28T00:00:00.000Z"},Date.parse("2026-12-29T15:00:00.000Z")),"Gecikmiş");
});
