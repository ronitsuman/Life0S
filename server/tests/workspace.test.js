import test from "node:test";
import assert from "node:assert/strict";
import {mergeWorkspace,sanitizeWorkspace} from "../utils/workspace.js";
test("sanitizes fields and bounds user data",()=>{
 const result=sanitizeWorkspace({goals:[{id:"g1",title:"Learn React",note:"x".repeat(1500),admin:true}],tasks:[{id:"t1",text:"Study",done:false}],challenge:{startedAt:"2026-12-15",checkedDays:["2026-12-15","not-a-date"]}});
 assert.equal(result.goals[0].note.length,1000);assert.equal("admin" in result.goals[0],false);assert.deepEqual(result.challenge.checkedDays,["2026-12-15"]);
});
test("merges independent records and chooses the newer update",()=>{
 const result=mergeWorkspace({goals:[{id:"g1",title:"Older",updatedAt:10}],tasks:[{id:"t1",text:"Task A",updatedAt:10}]},{goals:[{id:"g1",title:"Newer",updatedAt:20},{id:"g2",title:"New goal",updatedAt:15}],tasks:[{id:"t2",text:"Task B",updatedAt:15}]});
 assert.equal(result.goals.find(item=>item.id==="g1").title,"Newer");assert.equal(result.goals.length,2);assert.equal(result.tasks.length,2);
});
test("preserves deletion tombstones",()=>{
 const result=mergeWorkspace({notes:[{id:"n1",title:"Old note",updatedAt:100}]},{notes:[{id:"n1",title:"Old note",updatedAt:200,deletedAt:200}]});
 assert.equal(result.notes[0].deletedAt,200);
});
test("merges daily check-ins for the same challenge",()=>{
 const result=mergeWorkspace({challenge:{startedAt:"2026-12-01",checkedDays:["2026-12-01"],updatedAt:10}},{challenge:{startedAt:"2026-12-01",checkedDays:["2026-12-02"],updatedAt:20}});
 assert.deepEqual(result.challenge.checkedDays.sort(),["2026-12-01","2026-12-02"]);
});
test("persists Mission 365 payload and keeps the newest device snapshot",()=>{
 const older={updatedAt:100,days:{"2026-12-22":{learn:true}},skills:{Python:1}};
 const newer={updatedAt:200,days:{"2026-12-22":{learn:true,code:true}},skills:{Python:2}};
 const saved=sanitizeWorkspace({mission365:newer});
 assert.equal(saved.mission365.updatedAt,200);
 assert.equal(mergeWorkspace({mission365:older},{mission365:newer}).mission365.skills.Python,2);
 assert.equal(mergeWorkspace({mission365:newer},{mission365:older}).mission365.skills.Python,2);
});
test("rejects oversized Mission 365 snapshots",()=>{
 const saved=sanitizeWorkspace({mission365:{updatedAt:1,payload:"x".repeat(300001)}});
 assert.equal(saved.mission365,null);
});
