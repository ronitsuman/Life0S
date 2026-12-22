const MAX_ITEMS={goals:300,tasks:1500,habits:200,notes:500};
const FIELDS={goals:{title:120,area:30,priority:12,date:20,note:1000},tasks:{text:180,date:20},habits:{name:90,completedOn:20},notes:{title:120,body:5000}};
export const EMPTY_WORKSPACE={goals:[],tasks:[],habits:[],notes:[],challenge:{startedAt:null,checkedDays:[],updatedAt:0},mission365:null};
function cleanItem(item,fields){
 if(!item||typeof item!=="object"||Array.isArray(item))return null;
 const id=typeof item.id==="string"?item.id.trim().slice(0,100):"";
 if(!id)return null;
 const clean={id,updatedAt:Number.isFinite(Number(item.updatedAt))?Math.max(0,Number(item.updatedAt)):0,deletedAt:Number.isFinite(Number(item.deletedAt))&&Number(item.deletedAt)>0?Number(item.deletedAt):null};
 for(const [field,maxLength] of Object.entries(fields)){const value=item[field];if(typeof value==="string")clean[field]=value.trim().slice(0,maxLength);else if(typeof value==="number"&&Number.isFinite(value))clean[field]=value;else if(typeof value==="boolean")clean[field]=value;}
 if(typeof item.done==="boolean")clean.done=item.done;
 if(typeof item.progress==="number"&&Number.isFinite(item.progress))clean.progress=Math.min(100,Math.max(0,item.progress));
 return clean;
}
export function sanitizeWorkspace(input={}){
 const source=input&&typeof input==="object"?input:{};
 const data={};
 for(const collection of Object.keys(FIELDS)){const incoming=Array.isArray(source[collection])?source[collection]:[];data[collection]=incoming.slice(0,MAX_ITEMS[collection]).map(item=>cleanItem(item,FIELDS[collection])).filter(Boolean);}
 const challenge=source.challenge&&typeof source.challenge==="object"?source.challenge:{};
 const checkedDays=Array.isArray(challenge.checkedDays)?[...new Set(challenge.checkedDays.filter(day=>typeof day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(day)))].slice(0,35):[];
 const mission365=source.mission365&&typeof source.mission365==="object"&&!Array.isArray(source.mission365)?source.mission365:null;
 if(mission365){
  let serialized="";
  try{serialized=JSON.stringify(mission365);}catch{}
  if(serialized&&serialized.length<=300000){
   try{data.mission365=JSON.parse(serialized);}catch{data.mission365=null;}
  }else data.mission365=null;
 }else data.mission365=null;
 data.challenge={startedAt:typeof challenge.startedAt==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(challenge.startedAt)?challenge.startedAt:null,checkedDays,updatedAt:Number.isFinite(Number(challenge.updatedAt))?Math.max(0,Number(challenge.updatedAt)):0};
 return data;
}
function mergeCollection(currentItems,incomingItems){
 const result=new Map();
 for(const item of currentItems)result.set(item.id,item);
 for(const item of incomingItems){const existing=result.get(item.id);if(!existing||(Number(item.updatedAt)||0)>=(Number(existing.updatedAt)||0))result.set(item.id,item);}
 return [...result.values()].sort((a,b)=>(Number(a.updatedAt)||0)-(Number(b.updatedAt)||0));
}
function mergeChallenge(current,incoming){
 if(!current.startedAt)return incoming;if(!incoming.startedAt)return current;
 if(current.startedAt===incoming.startedAt){
  const checkedDays=[...new Set([...current.checkedDays,...incoming.checkedDays])]
   .filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=current.startedAt)
   .sort()
   .slice(0,35);
  return {startedAt:current.startedAt,checkedDays,updatedAt:Math.max(current.updatedAt||0,incoming.updatedAt||0)};
 }
 return (incoming.updatedAt||0)>=(current.updatedAt||0)?incoming:current;
}
export function mergeWorkspace(currentInput,incomingInput){
 const current=sanitizeWorkspace(currentInput);const incoming=sanitizeWorkspace(incomingInput);
 const currentMission=current.mission365;const incomingMission=incoming.mission365;
 const mission365=!currentMission?incomingMission:!incomingMission?currentMission:(Number(incomingMission.updatedAt)||0)>=(Number(currentMission.updatedAt)||0)?incomingMission:currentMission;
 return {goals:mergeCollection(current.goals,incoming.goals),tasks:mergeCollection(current.tasks,incoming.tasks),habits:mergeCollection(current.habits,incoming.habits),notes:mergeCollection(current.notes,incoming.notes),challenge:mergeChallenge(current.challenge,incoming.challenge),mission365};
}