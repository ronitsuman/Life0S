import {Router} from "express";
import {z} from "zod";
import PushSubscription from "../models/PushSubscription.js";
import {requireAuth,requireApproved} from "../middleware/security.js";
const router=Router();
const schema=z.object({endpoint:z.string().url().max(2048),keys:z.object({p256dh:z.string().min(20).max(256),auth:z.string().min(8).max(256)})});
router.get("/public-key",(req,res)=>{
 if(!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY)return res.status(503).json({error:"Push notifications are not configured on the server.",code:"PUSH_NOT_CONFIGURED"});
 return res.json({publicKey:process.env.VAPID_PUBLIC_KEY});
});
router.post("/subscribe",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  if(!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY)return res.status(503).json({error:"Push notifications are not configured on the server.",code:"PUSH_NOT_CONFIGURED"});
  const parsed=schema.safeParse(req.body?.subscription);
  if(!parsed.success)return res.status(400).json({error:"Invalid notification subscription.",code:"INVALID_SUBSCRIPTION"});
  if(new URL(parsed.data.endpoint).protocol!=="https:")return res.status(400).json({error:"Notification endpoints must use HTTPS.",code:"INVALID_ENDPOINT"});
  await PushSubscription.findOneAndUpdate({endpoint:parsed.data.endpoint},{$set:{userId:req.user._id,endpoint:parsed.data.endpoint,subscription:parsed.data,lastUsedAt:new Date()},$setOnInsert:{createdAt:new Date()}},{upsert:true,returnDocument:"after",runValidators:true});
  return res.status(201).json({success:true});
 }catch(error){return next(error);}
});
router.post("/unsubscribe",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  const endpoint=typeof req.body?.endpoint==="string"?req.body.endpoint:"";
  if(!endpoint||endpoint.length>2048)return res.status(400).json({error:"A valid subscription endpoint is required."});
  await PushSubscription.deleteOne({userId:req.user._id,endpoint});return res.json({success:true});
 }catch(error){return next(error);}
});
export default router;