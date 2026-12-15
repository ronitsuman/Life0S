import "dotenv/config";
import path from "node:path";
import {fileURLToPath} from "node:url";
import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";
import { rateLimit } from "express-rate-limit";
import {sameOriginMutation} from "./middleware/security.js";
import authRoutes from "./routes/auth.js";
import workspaceRoutes from "./routes/workspace.js";
import adminRoutes from "./routes/admin.js";
import pushRoutes from "./routes/push.js";
import {startHourlyReminderScheduler} from "./push/reminders.js";
import User from "./models/User.js";
import Workspace from "./models/Workspace.js";
import PushSubscription from "./models/PushSubscription.js";
import ReminderDispatch from "./models/ReminderDispatch.js";
const __filename=fileURLToPath(import.meta.url);const __dirname=path.dirname(__filename);const ROOT=path.resolve(__dirname,"..");
const IS_PRODUCTION=process.env.NODE_ENV==="production";const MONGODB_URI=process.env.MONGODB_URI;const SESSION_SECRET=process.env.SESSION_SECRET;
const APP_ORIGINS=(process.env.APP_ORIGINS||process.env.APP_ORIGIN||(IS_PRODUCTION?"":"http://localhost:5173")).split(",").map(value=>value.trim()).filter(Boolean);const PORT=Number(process.env.PORT||3001);
if(!MONGODB_URI)throw new Error("MONGODB_URI is required by the LifeOS server.");
if(IS_PRODUCTION&&!MONGODB_URI.startsWith("mongodb+srv://"))throw new Error("Production must use a MongoDB Atlas mongodb+srv:// connection string.");
if(!SESSION_SECRET||SESSION_SECRET.length<32)throw new Error("SESSION_SECRET must be a random secret with at least 32 characters.");
if(IS_PRODUCTION&&APP_ORIGINS.length===0)throw new Error("APP_ORIGIN (or APP_ORIGINS) must contain the Vercel frontend origin in production.");const parsedOrigins=APP_ORIGINS.map(value=>new URL(value));if(IS_PRODUCTION&&parsedOrigins.some(origin=>origin.protocol!=="https:"))throw new Error("APP_ORIGIN/APP_ORIGINS must use HTTPS in production.");
await mongoose.connect(MONGODB_URI,{tls:IS_PRODUCTION||MONGODB_URI.startsWith("mongodb+srv://"),maxPoolSize:10,minPoolSize:0,serverSelectionTimeoutMS:12000,autoIndex:!IS_PRODUCTION});
await Promise.all([User.createIndexes(),Workspace.createIndexes(),PushSubscription.createIndexes(),ReminderDispatch.createIndexes()]);
console.log("LifeOS database connection and indexes are ready.");
const app=express();app.disable("x-powered-by");if(IS_PRODUCTION)app.set("trust proxy",1);
app.use(helmet({contentSecurityPolicy:{useDefaults:true,directives:{defaultSrc:["'self'"],scriptSrc:["'self'"],styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'","data:","https:"],mediaSrc:["'self'","https:"],fontSrc:["'self'","data:"],connectSrc:["'self'"],workerSrc:["'self'"],manifestSrc:["'self'"],objectSrc:["'none'"],baseUri:["'self'"],frameAncestors:["'none'"]}},crossOriginEmbedderPolicy:false}));
app.use(express.json({limit:"1mb"}));app.use("/api",sameOriginMutation(parsedOrigins.map(origin=>origin.origin)));
app.use(session({
 name:IS_PRODUCTION?"__Host-lifeos.sid":"lifeos.sid",secret:SESSION_SECRET,
 store:MongoStore.create({mongoUrl:MONGODB_URI,collectionName:"lifeos_sessions",ttl:14*24*60*60,touchAfter:24*60*60,autoRemove:"native"}),
 resave:false,saveUninitialized:false,rolling:true,
 cookie:{httpOnly:true,secure:IS_PRODUCTION,sameSite:"lax",path:"/",maxAge:7*24*60*60*1000}
}));
app.use("/api",(req,res,next)=>{res.set("Cache-Control","no-store");next();});
app.use("/api",rateLimit({windowMs:60*1000,limit:180,standardHeaders:"draft-8",legacyHeaders:false}));
app.get("/api/health",(req,res)=>res.json({ok:true,database:mongoose.connection.readyState===1?"connected":"disconnected",environment:IS_PRODUCTION?"production":"development"}));
app.use("/api/auth",authRoutes);app.use("/api/workspace",workspaceRoutes);app.use("/api/admin",adminRoutes);app.use("/api/push",pushRoutes);
const distPath=path.join(ROOT,"dist");
app.use(express.static(distPath,{index:false,maxAge:IS_PRODUCTION?"1h":0,setHeaders(res,filePath){if(filePath.endsWith("index.html")||filePath.endsWith("sw.js"))res.setHeader("Cache-Control","no-cache");}}));
app.get(/^(?!\/api).*/,(req,res,next)=>res.sendFile(path.join(distPath,"index.html"),error=>{if(error)next(error);}));
app.use((error,req,res,next)=>{
 if(res.headersSent)return next(error);const status=Number(error.status)>=400&&Number(error.status)<600?Number(error.status):500;
 if(status>=500){
  // Keep the detailed stack in server logs only; never expose it in the API response.
  console.error("LifeOS server error:",IS_PRODUCTION?(error.message||error):error);
 }
 return res.status(status).json({error:status>=500?"Something went wrong. Please try again.":error.message,code:error.code||"SERVER_ERROR"});
});
const server=app.listen(PORT,"0.0.0.0",()=>{console.log("LifeOS server listening on port "+PORT);startHourlyReminderScheduler();});
async function shutdown(signal){console.log("LifeOS received "+signal+"; shutting down.");server.close(async()=>{await mongoose.disconnect();process.exit(0);});setTimeout(()=>process.exit(1),10000).unref();}
process.on("SIGTERM",()=>shutdown("SIGTERM"));process.on("SIGINT",()=>shutdown("SIGINT"));