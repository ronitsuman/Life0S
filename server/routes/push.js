import {Router} from "express";
import {z} from "zod";
import webpush from "web-push";
import PushSubscription from "../models/PushSubscription.js";
import {requireAuth,requireApproved} from "../middleware/security.js";

const router=Router();
const schema=z.object({
 endpoint:z.string().url().max(2048),
 keys:z.object({p256dh:z.string().min(20).max(256),auth:z.string().min(8).max(256)})
});

function configureVapid(){
 const publicKey=process.env.VAPID_PUBLIC_KEY?.trim();
 const privateKey=process.env.VAPID_PRIVATE_KEY?.trim();
 const subject=process.env.VAPID_SUBJECT?.trim();
 if(!publicKey||!privateKey||!subject){
  const error=new Error("Push notifications are not configured. Add VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to the server environment.");
  error.status=503;
  error.code="PUSH_NOT_CONFIGURED";
  throw error;
 }
 webpush.setVapidDetails(subject,publicKey,privateKey);
 return publicKey;
}

router.get("/public-key",(req,res)=>{
 try{return res.json({publicKey:configureVapid()});}
 catch(error){return res.status(error.status||503).json({error:error.message,code:error.code||"PUSH_NOT_CONFIGURED"});}
});

router.get("/status",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  const [deviceSubscriptions,pushConfigured]=await Promise.all([
   PushSubscription.countDocuments({userId:req.user._id}),
   Promise.resolve(Boolean(process.env.VAPID_PUBLIC_KEY?.trim()&&process.env.VAPID_PRIVATE_KEY?.trim()&&process.env.VAPID_SUBJECT?.trim()))
  ]);
  return res.json({pushConfigured,deviceSubscriptions});
 }catch(error){return next(error);}
});

router.post("/subscribe",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  configureVapid();
  const parsed=schema.safeParse(req.body?.subscription);
  if(!parsed.success)return res.status(400).json({error:"Invalid notification subscription.",code:"INVALID_SUBSCRIPTION"});
  if(new URL(parsed.data.endpoint).protocol!=="https:")return res.status(400).json({error:"Notification endpoints must use HTTPS.",code:"INVALID_ENDPOINT"});
  await PushSubscription.findOneAndUpdate(
   {endpoint:parsed.data.endpoint},
   {$set:{userId:req.user._id,endpoint:parsed.data.endpoint,subscription:parsed.data,lastUsedAt:new Date()},$setOnInsert:{createdAt:new Date()}},
   {upsert:true,returnDocument:"after",runValidators:true}
  );
  return res.status(201).json({success:true});
 }catch(error){return next(error);}
});

router.post("/test",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  configureVapid();
  const subscriptions=await PushSubscription.find({userId:req.user._id}).lean();
  if(!subscriptions.length)return res.status(409).json({
   error:"This device is not registered for push yet. Enable notifications on this device first.",
   code:"PUSH_NOT_SUBSCRIBED"
  });

  const testId="test-"+Date.now();
  const payload=JSON.stringify({
   title:"LifeOS · Test notification",
   body:"Great! Your phone can receive LifeOS push notifications.",
   url:"/",
   reminderId:testId,
   contentType:"text",
   mediaUrl:""
  });

  const results=await Promise.all(subscriptions.map(async entry=>{
   try{
    await webpush.sendNotification(entry.subscription,payload,{TTL:60,urgency:"high"});
    await PushSubscription.updateOne({_id:entry._id},{$set:{lastUsedAt:new Date()}});
    return true;
   }catch(error){
    if(error?.statusCode===404||error?.statusCode===410){
     await PushSubscription.deleteOne({_id:entry._id});
    }else{
     console.error("LifeOS test push failed:",error?.statusCode||error?.message||"unknown error");
    }
    return false;
   }
  }));

  const sent=results.filter(Boolean).length;
  if(!sent)return res.status(502).json({
   error:"The push service rejected the saved device subscription. Enable notifications again on this phone.",
   code:"PUSH_DELIVERY_FAILED"
  });
  return res.json({success:true,sent,total:subscriptions.length});
 }catch(error){return next(error);}
});

router.post("/unsubscribe",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  const endpoint=typeof req.body?.endpoint==="string"?req.body.endpoint:"";
  if(!endpoint||endpoint.length>2048)return res.status(400).json({error:"A valid subscription endpoint is required."});
  await PushSubscription.deleteOne({userId:req.user._id,endpoint});
  return res.json({success:true});
 }catch(error){return next(error);}
});

export default router;
