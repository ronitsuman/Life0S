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
  user.status=decision;user.approvedAt=decision==="approved"?new Date():null;\n  if(decision==="approved"&&!user.trialStartedAt){user.trialStartedAt=new Date();user.trialEndsAt=new Date(Date.now()+FREE_TRIAL_DAYS*24*60*60*1000);}\n  await user.save();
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
  if(plan==="premium"){
   const expiresAt=req.body?.expiresAt?new Date(req.body.expiresAt):null;
   if(expiresAt&&(!Number.isFinite(expiresAt.getTime())||expiresAt<=new Date()))return res.status(400).json({error:"Premium expiry must be a future date.",code:"INVALID_EXPIRY"});
   user.plan="premium";user.subscriptionStatus="active";user.subscriptionStartedAt=new Date();user.subscriptionExpiresAt=expiresAt;
  }else{
   user.plan="free";user.subscriptionStatus="cancelled";user.subscriptionExpiresAt=new Date();
  }
  await user.save();
  return res.json({user:publicUser(user),message:"Account plan updated. Payment verification is managed separately."});
 }catch(error){return next(error);}
});

export default router;