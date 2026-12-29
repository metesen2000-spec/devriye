function dateOnly(value){
 const date=new Date(value);
 return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function parseLocalDateTime(date,time){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(date))||!/^\d{2}:\d{2}$/.test(String(time)))throw new Error("Tarih veya saat biçimi geçersiz.");
 const [year,month,day]=date.split("-").map(Number),[hour,minute]=time.split(":").map(Number);
 const value=new Date(year,month-1,day,hour,minute,0,0);
 if(value.getFullYear()!==year||value.getMonth()!==month-1||value.getDate()!==day||value.getHours()!==hour||value.getMinutes()!==minute)throw new Error("Tarih veya saat geçersiz.");
 return value;
}
function addMonthsClamped(date,months=1,anchorDay=date.getDate()){
 const year=date.getFullYear(),month=date.getMonth()+months,day=anchorDay;
 const first=new Date(year,month,1);
 const lastDay=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
 return new Date(first.getFullYear(),first.getMonth(),Math.min(day,lastDay),date.getHours(),date.getMinutes(),0,0);
}
export function nextFormVersion(versions=[],formId){
 const current=versions.filter(version=>version.formId===formId).reduce((max,version)=>Math.max(max,Number(version.version)||0),0);
 return current+1;
}
export function buildTaskOccurrences({date,startTime,endTime,repeat="none",repeatUntil=""}={}){
 const allowed=["none","daily","weekly","monthly"];
 if(!allowed.includes(repeat))throw new Error("Tekrar türü geçersiz.");
 const firstStart=parseLocalDateTime(date,startTime);
 let firstEnd=parseLocalDateTime(date,endTime);
 if(firstEnd<=firstStart)firstEnd.setDate(firstEnd.getDate()+1);
 if(repeat==="none")return [{occurrenceDate:date,startsAt:firstStart.toISOString(),dueAt:firstEnd.toISOString()}];
 if(!repeatUntil||!/^\d{4}-\d{2}-\d{2}$/.test(repeatUntil))throw new Error("Tekrarlı görev için bitiş tarihi zorunludur.");
 const until=parseLocalDateTime(repeatUntil,"23:59");
 if(until<firstStart)throw new Error("Tekrar bitiş tarihi başlangıç tarihinden önce olamaz.");
 const occurrences=[];
 let cursor=new Date(firstStart),anchorDay=firstStart.getDate();
 while(cursor<=until){
  const occurrenceStart=new Date(cursor);
  const occurrenceEnd=parseLocalDateTime(dateOnly(occurrenceStart),endTime);
  if(occurrenceEnd<=occurrenceStart)occurrenceEnd.setDate(occurrenceEnd.getDate()+1);
  occurrences.push({occurrenceDate:dateOnly(occurrenceStart),startsAt:occurrenceStart.toISOString(),dueAt:occurrenceEnd.toISOString()});
  if(occurrences.length>90)throw new Error("Tekrarlı görev en fazla 90 kez oluşturulabilir.");
  if(repeat==="daily")cursor.setDate(cursor.getDate()+1);
  else if(repeat==="weekly")cursor.setDate(cursor.getDate()+7);
  else cursor=addMonthsClamped(cursor,1,anchorDay);
 }
 if(!occurrences.length)throw new Error("Tekrar aralığında görev oluşmadı.");
 return occurrences;
}
