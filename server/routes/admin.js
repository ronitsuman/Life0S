import {Router} from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import {requireAuth,requireApproved,requireAdmin} from "../middleware/security.js";
import {publicUser} from "./auth.js";
import {FREE_TRIAL_DAYS} from "../utils/entitlements.js";
const router=Router();
router.use(requireAuth,requireApproved,requireAdmin);
router.get("/requests",async(req,res,next)=>{
 try{const requests=await User.find({status:"pending",role:"user"}).sort({requestedAt:1}).limit(100);return res.json({requests:requests.map(publicUser)});}
 catch(error){return next(error);}
});
router.get("/accounts",async(req,res,next)=>{
 try{
  const status=["pending","approved","rejected"].includes(req.query.status)?req.query.status:"approved";
  const accounts=await User.find({status,role:"user"}).sort({updatedAt:-1}).limit(100);
  return res.json({accounts:accounts.map(publicUser)});
 }catch(error){return next(error);}
});
router.post("/requests/:userId/decision",async(req,res,next)=>{
 try{
  if(!mongoose.Types.ObjectId.isValid(req.params.userId))return res.status(400).json({error:"Invalid account ID.",code:"INVALID_ID"});
  const decision=req.body?.decision;
  if(!["approved","rejected"].includes(decision))return res.status(400).json({error:"Choose approve or reject.",code:"INVALID_DECISION"});
  const user=await User.findOne({_id:req.params.userId,role:"user",status:"pending"});
  if(!user)return res.status(404).json({error:"This request is no longer pending.",code:"REQUEST_NOT_FOUND"});
  user.status=decision;user.approvedAt=decision==="approved"?new Date():null;
  if(decision==="approved"&&!user.trialStartedAt){user.trialStartedAt=new Date();user.trialEndsAt=new Date(Date.now()+FREE_TRIAL_DAYS*24*60*60*1000);}
  await user.save();
  return res.json({user:publicUser(user),message:"Account request "+decision+"."});
 }catch(error){return next(error);}
});

router.patch("/accounts/:userId/subscription",async(req,res,next)=>{
 try{
  if(!mongoose.Types.ObjectId.isValid(req.params.userId))return res.status(400).json({error:"Invalid account ID.",code:"INVALID_ID"});
  const plan=req.body?.plan;
  if(!["free","premium"].includes(plan))return res.status(400).json({error:"Choose free or premium.",code:"INVALID_PLAN"});
  const user=await User.findOne({_id:req.params.userId,role:"user",status:"approved"});
  if(!user)return res.status(404).json({error:"Approved account not found.",code:"ACCOUNT_NOT_FOUND"});
  const now=new Date();
  if(plan==="premium"){
   const durationDays=Number(req.body?.durationDays ?? 30);
   if(!Number.isInteger(durationDays)||durationDays<1||durationDays>3650){
    return res.status(400).json({error:"Premium duration must be between 1 and 3650 days.",code:"INVALID_DURATION"});
   }
   const oldExpiry=user.subscriptionStatus==="active"&&user.subscriptionExpiresAt&&user.subscriptionExpiresAt>now
    ? user.subscriptionExpiresAt
    : null;
   const startsAt=oldExpiry?oldExpiry:now;
   user.plan="premium";
   user.subscriptionStatus="active";
   if(!user.subscriptionStartedAt||!oldExpiry)user.subscriptionStartedAt=now;
   user.subscriptionExpiresAt=new Date(startsAt.getTime()+durationDays*24*60*60*1000);
  }else{
   user.plan="free";
   user.subscriptionStatus="cancelled";
   user.subscriptionExpiresAt=now;
  }
  await user.save();
  return res.json({
   user:publicUser(user),
   message:plan==="premium"
    ? "Premium activated or extended by "+Number(req.body?.durationDays ?? 30)+" days."
    : "Premium cancelled. The account is now on the free plan."
  });
 }catch(error){return next(error);}
});

export default router;