export class DevriyeRepository {
  constructor(database){this.db=database;}
  listUsers(role){return role?this.db.byIndex("users","role",role):this.db.all("users");}
  getUser(id){return this.db.get("users",id);}
  listBarracks(){return this.db.all("barracks");}
  saveBarracks(value){return this.db.put("barracks",value);}
  listPoints(barracksId,zone){
    return this.db.all("points").then(items=>items.filter(p=>p.active!==false&&(!barracksId||p.barracksId===barracksId)&&(!zone||p.zone===zone)).sort((a,b)=>(a.order||0)-(b.order||0)));
  }
  savePoint(value){return this.db.put("points",value);}
  deletePoint(id){return this.db.remove("points",id);}
  listRoutes(barracksId){return this.db.all("routes").then(items=>items.filter(x=>x.active!==false&&(!barracksId||x.barracksId===barracksId)));}
  saveRoute(value){return this.db.put("routes",value);}
  listTasks(userId){return this.db.all("tasks").then(items=>items.filter(x=>!userId||x.assignedTo===userId).sort((a,b)=>a.startsAt.localeCompare(b.startsAt)));}
  saveTask(value){return this.db.put("tasks",value);}
  listForms(){return this.db.all("forms").then(items=>items.filter(x=>x.active!==false));}
  listFormVersions(formId){return this.db.byIndex("formVersions","formId",formId).then(items=>items.sort((a,b)=>b.version-a.version));}
  listRecords(){return this.db.all("records");}
  listIssues(){return this.db.all("issues");}
  listIncidents(userId){return this.db.all("incidents").then(items=>items.filter(x=>!userId||x.createdBy===userId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));}
  listEvents(userId){return this.db.all("events").then(items=>items.filter(x=>!userId||x.actorId===userId).sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)));}
  listPatrols(userId){return this.db.all("patrols").then(items=>items.filter(x=>!userId||x.userId===userId).sort((a,b)=>b.startedAt.localeCompare(a.startedAt)));}
  savePatrol(value){return this.db.put("patrols",value);}
  saveEvent(value){return this.db.put("events",value);}
  saveIncident(incident,event){return this.db.saveIncident(incident,event);}
  saveFormSubmission(record,issues,event,task){return this.db.saveFormSubmission(record,issues,event,task);}
  savePatrolCheck(patrol,event,task){return this.db.savePatrolCheck(patrol,event,task);}
}
