import {Router} from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import {randomBytes} from "node:crypto";
import {z} from "zod";
import User from "../models/User.js";
import {requireAuth,requireApproved,requirePremium} from "../middleware/security.js";
import {getPublicEntitlements,FREE_TRIAL_DAYS} from "../utils/entitlements.js";
const router=Router();
const SESSION_MAX_AGE=7*24*60*60*1000;
const DUMMY_HASH=bcrypt.hashSync("LifeOS-invalid-login-placeholder",12);
const authLimiter=rateLimit({windowMs:15*60*1000,limit:8,standardHeaders:"draft-8",legacyHeaders:false,message:{error:"Too many sign-in attempts. Try again in 15 minutes."}});
const registerSchema=z.object({
 name:z.string().trim().min(2).max(70),
 email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),
 password:z.string().min(12).max(128),
 requestedHandle:z.string().trim().max(24).regex(/^[a-zA-Z0-9_-]*$/).optional().default("")
});
const loginSchema=z.object({email:z.string().trim().email().max(254).transform(value=>value.toLowerCase()),password:z.string().min(1).max(128)});
const preferencesSchema=z.object({
 hourlyReminders:z.boolean().optional(),timeZone:z.string().min(1).max(80).optional(),
 reminderStartHour:z.number().int().min(0).max(23).optional(),reminderEndHour:z.number().int().min(1).max(24).optional()
}).refine(value=>value.reminderStartHour===undefined||value.reminderEndHour===undefined||value.reminderEndHour>value.reminderStartHour,{message:"Reminder end time must be after the start time."});

const reminderSchema=z.object({
 id:z.string().min(1).max(80),
 title:z.string().trim().min(1).max(80),
 message:z.string().trim().max(240).default(""),
 enabled:z.boolean().default(true),
 intervalMinutes:z.number().int().min(5).max(10080),
 anchorDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 startTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 endTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
 daysOfWeek:z.array(z.number().int().min(0).max(6)).min(1).max(7),
 contentType:z.enum(["text","image","video"]).default("text"),
 mediaUrl:z.string().max(1000).default(""),
 channels:z.object({push:z.boolean(),popup:z.boolean()})
}).refine(value=>value.endTime>value.startTime,{message:"End time must be later than start time."})
 .refine(value=>value.channels.push||value.channels.popup,{message:"Choose at least one alert channel."})
 .refine(value=>value.contentType==="text"||/^https:\/\//i.test(value.mediaUrl),{message:"Image/video reminders require a secure HTTPS media URL."});

export function publicUser(user){
 return {
  id:String(user._id),publicId:user.publicId,requestedHandle:user.requestedHandle||"",name:user.name,email:user.email,
  role:user.role,status:user.status,requestedAt:user.requestedAt,approvedAt:user.approvedAt,createdAt:user.createdAt,
  preferences:{hourlyReminders:user.preferences?.hourlyReminders??true,timeZone:user.preferences?.timeZone||"Asia/Kolkata",reminderStartHour:user.preferences?.reminderStartHour??9,reminderEndHour:user.preferences?.reminderEndHour??21,reminders:user.preferences?.reminders||[]},
  ...getPublicEntitlements(user)
 };
}
function regenerateSession(req,userId){
 return new Promise((resolve,reject)=>{
  req.session.regenerate(error=>{
   if(error)return reject(error);
   req.session.userId=String(userId);req.session.cookie.maxAge=SESSION_MAX_AGE;
   req.session.save(saveError=>saveError?reject(saveError):resolve());
  });
 });
}
router.post("/register",authLimiter,async(req,res,next)=>{
 try{
  const parsed=registerSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Check your details. Password must be at least 12 characters.",code:"VALIDATION_ERROR"});
  const {name,email,password,requestedHandle}=parsed.data;
  if(await User.exists({email}))return res.status(409).json({error:"An account request already exists for this email.",code:"EMAIL_EXISTS"});
  const passwordHash=await bcrypt.hash(password,12);
  const publicId="LIFE-"+randomBytes(4).toString("hex").toUpperCase();
  const trialStartedAt = new Date();
  const trialEndsAt = new Date(trialStartedAt.getTime() + FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000);
  const user=await User.create({
   publicId,requestedHandle,name,email,passwordHash,role:"user",status:"pending",
   plan:"free",subscriptionStatus:"none",requestedAt:trialStartedAt,trialStartedAt,trialEndsAt
  });
  await regenerateSession(req,user._id);
  return res.status(201).json({user:publicUser(user),message:"Your LifeOS ID request has been sent to the administrator."});
 }catch(error){
  if(error?.code===11000)return res.status(409).json({error:"This email or LifeOS ID is already registered.",code:"DUPLICATE_ACCOUNT"});
  return next(error);
 }
});
router.post("/login",authLimiter,async(req,res,next)=>{
 try{
  const parsed=loginSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Enter a valid email and password.",code:"VALIDATION_ERROR"});
  const user=await User.findOne({email:parsed.data.email}).select("+passwordHash");
  const passwordMatches=await bcrypt.compare(parsed.data.password,user?.passwordHash||DUMMY_HASH);
  if(!user||!passwordMatches)return res.status(401).json({error:"Email or password is incorrect.",code:"INVALID_CREDENTIALS"});
  await regenerateSession(req,user._id);
  return res.json({user:publicUser(user)});
 }catch(error){return next(error);}
});
router.get("/me",async(req,res,next)=>{
 try{
  if(!req.session?.userId)return res.json({authenticated:false});
  const user=await User.findById(req.session.userId);
  if(!user){req.session.destroy(()=>{});return res.json({authenticated:false});}
  // Backfill a one-time five-day trial for older accounts; new accounts start at registration.
  if(!user.trialStartedAt&&user.plan!=="premium"&&user.role!=="admin"){
    user.trialStartedAt=new Date();
    user.trialEndsAt=new Date(Date.now()+FREE_TRIAL_DAYS*24*60*60*1000);
    await user.save();
  }
  res.set("Cache-Control","no-store");return res.json({authenticated:true,user:publicUser(user)});
 }catch(error){return next(error);}
});
router.post("/logout",requireAuth,(req,res,next)=>{
 req.session.destroy(error=>{
  if(error)return next(error);
  res.clearCookie(process.env.NODE_ENV==="production"?"__Host-lifeos.sid":"lifeos.sid",{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/"});
  return res.json({success:true});
 });
});
router.patch("/preferences",requireAuth,requireApproved,async(req,res,next)=>{
 try{
  const parsed=preferencesSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Invalid reminder settings.",code:"VALIDATION_ERROR"});
  const update=parsed.data;
  const isPremium=req.user.role==="admin"||(req.user.plan==="premium"&&req.user.subscriptionStatus==="active"&&(!req.user.subscriptionExpiresAt||new Date(req.user.subscriptionExpiresAt)>new Date()));
  if(!isPremium&&("timeZone" in update||"reminderStartHour" in update||"reminderEndHour" in update)){
   return res.status(402).json({error:"Custom reminder timing is a Premium feature.",code:"PREMIUM_REQUIRED"});
  }
  if(update.timeZone){try{new Intl.DateTimeFormat("en-US",{timeZone:update.timeZone}).format(new Date());}catch{return res.status(400).json({error:"Choose a valid time zone.",code:"INVALID_TIME_ZONE"});}}
  Object.assign(req.user.preferences,update);await req.user.save();
  return res.json({preferences:publicUser(req.user).preferences});
 }catch(error){return next(error);}
});

router.put("/reminders",requireAuth,requireApproved,requirePremium,async(req,res,next)=>{
 try{
  const parsed=z.array(reminderSchema).max(20).safeParse(req.body?.reminders);
  if(!parsed.success)return res.status(400).json({error:"Check reminder details, time range, media URL and alert channel.",code:"INVALID_REMINDERS"});
  const ids=new Set();
  for(const reminder of parsed.data){
   if(ids.has(reminder.id))return res.status(400).json({error:"Reminder IDs must be unique.",code:"DUPLICATE_REMINDER_ID"});
   ids.add(reminder.id);
   if(reminder.contentType==="text")reminder.mediaUrl="";
  }
  req.user.preferences.reminders=parsed.data;
  await req.user.save();
  return res.json({reminders:req.user.preferences.reminders,entitlements:getPublicEntitlements(req.user)});
 }catch(error){return next(error);}
});

export default router;