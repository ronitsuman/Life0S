import cron from "node-cron";
import webpush from "web-push";
import User from "../models/User.js";
import PushSubscription from "../models/PushSubscription.js";
import ReminderDispatch from "../models/ReminderDispatch.js";
function zonedClock(date,timeZone){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(date);
 const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
 return {date:values.year+"-"+values.month+"-"+values.day,hour:Number(values.hour),minute:Number(values.minute)};
}
export function startHourlyReminderScheduler(){
 if(!process.env.VAPID_PUBLIC_KEY||!process.env.VAPID_PRIVATE_KEY||!process.env.VAPID_SUBJECT){console.warn("Hourly push reminders are disabled until VAPID keys and VAPID_SUBJECT are configured.");return null;}
 webpush.setVapidDetails(process.env.VAPID_SUBJECT,process.env.VAPID_PUBLIC_KEY,process.env.VAPID_PRIVATE_KEY);
 return cron.schedule("* * * * *",async()=>{
  try{
   const users=await User.find({status:"approved","preferences.hourlyReminders":true}).select("_id preferences");
   for(const user of users){
    const preferences=user.preferences||{};let clock;
    try{clock=zonedClock(new Date(),preferences.timeZone||"Asia/Kolkata");}catch{continue;}
    const start=Number.isInteger(preferences.reminderStartHour)?preferences.reminderStartHour:9;
    const end=Number.isInteger(preferences.reminderEndHour)?preferences.reminderEndHour:21;
    if(clock.minute!==0||clock.hour<start||clock.hour>=end)continue;
    const subscriptions=await PushSubscription.find({userId:user._id}).lean();if(!subscriptions.length)continue;
    const localHourKey=clock.date+"-"+String(clock.hour).padStart(2,"0");
    try{await ReminderDispatch.create({userId:user._id,localHourKey});}catch(error){if(error?.code===11000)continue;throw error;}
    const payload=JSON.stringify({title:"LifeOS · Hourly reset",body:"Ek minute pause lo. Paani piyo, breathe karo, aur apna next meaningful step choose karo.",url:"/"});
    await Promise.allSettled(subscriptions.map(async entry=>{
     try{await webpush.sendNotification(entry.subscription,payload,{TTL:300,urgency:"normal"});await PushSubscription.updateOne({_id:entry._id},{$set:{lastUsedAt:new Date()}});}
     catch(error){if(error?.statusCode===404||error?.statusCode===410)await PushSubscription.deleteOne({_id:entry._id});else console.warn("Push delivery failed:",error?.statusCode||error?.message||"unknown error");}
    }));
   }
  }catch(error){console.error("Hourly reminder scheduler failed:",error?.message||error);}
 },{timezone:"UTC"});
}