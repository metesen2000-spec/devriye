export function calculateAnalytics({records=[],issues=[],formId="all",days=30,now=Date.now()}={}){
 const cutoff=days==="all"?-Infinity:now-Math.max(1,Number(days)||30)*86400000;
 const inPeriod=item=>{const time=Date.parse(item?.createdAt||"");return Number.isFinite(time)&&time>=cutoff&&time<=now;};
 const selectedRecords=records.filter(record=>(formId==="all"||record.formId===formId)&&inPeriod(record));
 const selectedIssues=issues.filter(issue=>(formId==="all"||!issue.formId||issue.formId===formId)&&inPeriod(issue));
 const scores=selectedRecords.map(record=>Number(record.score)).filter(Number.isFinite);
 const averageScore=scores.length?scores.reduce((sum,value)=>sum+value,0)/scores.length:null;
 const passed=selectedRecords.filter(record=>typeof record.passed==="boolean");
 const passRate=passed.length?passed.filter(record=>record.passed).length/passed.length*100:null;
 const closed=selectedIssues.filter(issue=>["Çözüldü","Doğrulandı"].includes(issue.status));
 const closeHours=closed.map(issue=>{
  const start=Date.parse(issue.createdAt||"");
  const end=Date.parse(issue.verifiedAt||issue.solvedAt||issue.updatedAt||"");
  return Number.isFinite(start)&&Number.isFinite(end)&&end>=start?(end-start)/3600000:null;
 }).filter(value=>value!==null);
 const averageCloseHours=closeHours.length?closeHours.reduce((sum,value)=>sum+value,0)/closeHours.length:null;
 const overdue=selectedIssues.filter(issue=>issue.dueAt&&Date.parse(issue.dueAt)<now&&issue.status!=="Doğrulandı");
 const delayRate=selectedIssues.length?overdue.length/selectedIssues.length*100:null;
 const dayKey=date=>date.toISOString().slice(0,10);
 const daysTrend=[];
 for(let offset=13;offset>=0;offset--){
  const date=new Date(now);date.setUTCHours(0,0,0,0);date.setUTCDate(date.getUTCDate()-offset);
  const key=dayKey(date),dayRecords=selectedRecords.filter(record=>String(record.createdAt).slice(0,10)===key);
  const dayScores=dayRecords.map(record=>Number(record.score)).filter(Number.isFinite);
  daysTrend.push({date:key,label:date.toLocaleDateString("tr-TR",{day:"2-digit",month:"2-digit",timeZone:"UTC"}),count:dayRecords.length,score:dayScores.length?dayScores.reduce((sum,value)=>sum+value,0)/dayScores.length:null});
 }
 const causes=new Map();
 for(const issue of selectedIssues){
  const label=String(issue.sourceQuestionLabel||issue.rootCause||issue.title||"Diğer").trim()||"Diğer";
  causes.set(label,(causes.get(label)||0)+1);
 }
 const rootCauses=[...causes.entries()].map(([label,count])=>({label,count,percentage:selectedIssues.length?count/selectedIssues.length*100:0})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,"tr"));
 return {recordCount:selectedRecords.length,issueCount:selectedIssues.length,closedCount:closed.length,overdueCount:overdue.length,averageScore,passRate,averageCloseHours,delayRate,dailyTrend:daysTrend,rootCauses};
}
