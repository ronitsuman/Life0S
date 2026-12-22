import {Router} from "express";
import Workspace from "../models/Workspace.js";
import {requireAuth,requireApproved,requireTrackingAccess} from "../middleware/security.js";
import {EMPTY_WORKSPACE,mergeWorkspace,sanitizeWorkspace} from "../utils/workspace.js";
const router=Router();
router.use(requireAuth,requireApproved);
function serialize(document){if(!document)return {data:EMPTY_WORKSPACE,revision:0};return {data:sanitizeWorkspace(document),revision:document.revision||0};}
async function mergeAndSave(userId,incoming){
 for(let attempt=0;attempt<5;attempt++){
  const current=await Workspace.findOne({userId}).lean();
  if(!current){
   try{return await Workspace.create({userId,...incoming,revision:1});}
   catch(error){if(error?.code===11000)continue;throw error;}
  }
  const merged=mergeWorkspace(current,incoming);
  const updated=await Workspace.findOneAndUpdate(
   {_id:current._id,revision:current.revision||0},
   {$set:{goals:merged.goals,tasks:merged.tasks,habits:merged.habits,notes:merged.notes,challenge:merged.challenge,mission365:merged.mission365},$inc:{revision:1}},
   {returnDocument:"after",runValidators:true}
  );
  if(updated)return updated;
 }
 const error=new Error("Workspace changed on another device. Please sync again.");error.status=409;error.code="SYNC_CONFLICT";throw error;
}
router.get("/",async(req,res,next)=>{
 try{const workspace=await Workspace.findOne({userId:req.user._id}).lean();res.set("Cache-Control","no-store");return res.json(serialize(workspace));}
 catch(error){return next(error);}
});
router.post("/sync",requireTrackingAccess,async(req,res,next)=>{
 try{
  if(!req.body||typeof req.body!=="object"||!req.body.data||typeof req.body.data!=="object")return res.status(400).json({error:"Workspace data is required.",code:"INVALID_WORKSPACE"});
  const saved=await mergeAndSave(req.user._id,sanitizeWorkspace(req.body.data));
  res.set("Cache-Control","no-store");return res.json(serialize(saved));
 }catch(error){return next(error);}
});
export default router;