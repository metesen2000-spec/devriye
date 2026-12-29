import {forward as mgrsForward} from "./vendor/mgrs.esm.js";

const MGRS_10M_ACCURACY = 10;
const MGRS_PRECISION = 4;

export function normalizeMgrs(value){
  const compact=String(value??"").toUpperCase().replace(/[\s-]+/g,"");
  const match=compact.match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z]{2})(\d{4})(\d{4})$/);
  if(!match)throw new Error("MGRS biçimi geçersiz. 10 m kare için örnek: 35 SMD 2344-2946.");
  const zone=Number(match[1]);
  if(zone<1||zone>60)throw new Error("MGRS dilim numarası 1–60 arasında olmalıdır.");
  return compact;
}
export function splitMgrs(value){
  const normalized=normalizeMgrs(value);
  const match=normalized.match(/^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z]{2})(\d{4})(\d{4})$/);
  return {zone:Number(match[1]),band:match[2],square:match[3],easting:match[4],northing:match[5],normalized};
}
export function mgrsFromPosition(latitude,longitude,precision=MGRS_PRECISION){
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < -80||latitude > 84||longitude < -180||longitude > 180){
    throw new Error("Konum MGRS/UTM kapsamı dışında veya geçersiz.");
  }
  return normalizeMgrs(mgrsForward([longitude,latitude],precision));
}
export function validateMgrsPosition({target,latitude,longitude,accuracy,maxAccuracy=MGRS_10M_ACCURACY}){
  const normalized=normalizeMgrs(target);
  if(!Number.isFinite(accuracy)||accuracy<=0) return {ok:false,reason:"GPS hata payı alınamadı."};
  if(accuracy>maxAccuracy) return {ok:false,reason:"GPS doğruluğu yetersiz. Ölçüm ±"+Math.round(accuracy)+" m; en çok ±"+maxAccuracy+" m olmalıdır.",accuracy};
  let measured;
  try{measured=mgrsFromPosition(latitude,longitude,MGRS_PRECISION);}
  catch(error){return {ok:false,reason:error.message,accuracy};}
  if(measured!==normalized)return {ok:false,reason:"Telefon konumu tanımlı MGRS karesinin dışında.",accuracy,measured,target:normalized};
  return {ok:true,accuracy,measured,target:normalized,precisionMeters:10};
}
export function normalizeVerificationToken(value){
  let text=String(value??"").trim();
  if(!text)return "";
  try{
    if(/^https?:\/\//i.test(text)){
      const url=new URL(text);
      text=url.searchParams.get("verify")||url.searchParams.get("nfc")||url.searchParams.get("token")||"";
    }
  }catch{}
  text=text.replace(/^DEVRIYE:/i,"").trim();
  return text.toLowerCase();
}
export function decodeNdefTextRecord(record){
  if(!record)return "";
  if(record.recordType==="url"){
    try{
      const raw=typeof record.data==="string"?record.data:new TextDecoder().decode(record.data);
      return normalizeVerificationToken(raw);
    }catch{return "";}
  }
  if(record.recordType!=="text"||!record.data)return "";
  try{
    const bytes=record.data instanceof DataView
      ? new Uint8Array(record.data.buffer,record.data.byteOffset,record.data.byteLength)
      : record.data instanceof ArrayBuffer?new Uint8Array(record.data):new Uint8Array(record.data);
    if(!bytes.length)return "";
    const status=bytes[0],languageLength=status&0x3f;
    const encoding=(status&0x80)?"utf-16":"utf-8";
    const value=new TextDecoder(encoding).decode(bytes.slice(1+languageLength));
    return normalizeVerificationToken(value);
  }catch{return "";}
}
export function validateFormAnswers(questions,answers){
  const missing=[];
  for(const question of questions){
    const value=answers[question.id];
    if(!question.required)continue;
    if(question.type==="photo"){
      if(!value||(typeof value==="object"&&!value.dataUrl&&!value.id))missing.push(question.number);
    }else if(question.type==="yesno"){
      if(value!=="yes"&&value!=="no")missing.push(question.number);
    }else if(question.type==="text"&&!String(value??"").trim())missing.push(question.number);
  }
  return {ok:missing.length===0,missing};
}
export function calculateWeightedScore(questions,answers){
  const scored=questions.filter(q=>q.scoreable!==false&&q.weight>0&&answers[q.id]!==undefined&&answers[q.id]!==null&&answers[q.id]!=="");
  const maximum=scored.reduce((sum,q)=>sum+q.weight,0);
  if(!maximum)return null;
  const achieved=scored.reduce((sum,q)=>{
    const answer=answers[q.id];
    const failed=q.type==="yesno"&&answer===q.trigger;
    return sum+(failed?0:q.weight);
  },0);
  return Math.round((achieved/maximum)*1000)/10;
}
export function triggerQuestions(questions,answers){
  return questions.filter(q=>q.trigger&&(answers[q.id]===q.trigger));
}
export function isNdefSupported(){
  return typeof window!=="undefined"&&"NDEFReader" in window&&window.isSecureContext===true;
}

export function taskWindowStatus(task,now=Date.now()){
 const start=Date.parse(task?.startsAt),end=Date.parse(task?.dueAt??task?.endsAt);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return "invalid";
 if(now<start)return "upcoming";
 if(now>end)return "missed";
 return "active";
}
export function transitionIssue(issue,action,{reason="",now=new Date().toISOString()}={}){
 const status=issue?.status;
 if(action==="start"&&status==="Açık")return {...issue,status:"İşleniyor",startedAt:now};
 if(action==="resolve"&&status==="İşleniyor")return {...issue,status:"Çözüldü",solvedAt:now};
 if(action==="verify"&&status==="Çözüldü")return {...issue,status:"Doğrulandı",verifiedAt:now};
 if(action==="reject"&&status==="Çözüldü"){
  if(!String(reason).trim())throw new Error("Ret gerekçesi zorunludur.");
  return {...issue,status:"İşleniyor",rejectionReason:String(reason).trim(),rejectedAt:now};
 }
 throw new Error("Geçersiz sorun durum geçişi: "+status+" / "+action);
}
export function displayIssueStatus(issue,now=Date.now()){
 if(issue?.status!=="Doğrulandı"&&issue?.dueAt&&Date.parse(issue.dueAt)<now)return "Gecikmiş";
 return issue?.status||"Açık";
}
