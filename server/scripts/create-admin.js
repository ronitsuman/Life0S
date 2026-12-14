import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
const {MONGODB_URI,ADMIN_EMAIL,ADMIN_NAME,ADMIN_PASSWORD}=process.env;
if(!MONGODB_URI||!ADMIN_EMAIL||!ADMIN_PASSWORD){console.error("Set MONGODB_URI, ADMIN_EMAIL and ADMIN_PASSWORD before running npm run admin:create.");process.exit(1);}
if(ADMIN_PASSWORD.length<16){console.error("ADMIN_PASSWORD must be at least 16 characters.");process.exit(1);}
try{
 await mongoose.connect(MONGODB_URI,{tls:true,maxPoolSize:3});await User.init();
 const existingAdmin=await User.findOne({role:"admin"}).select("+passwordHash");const email=ADMIN_EMAIL.trim().toLowerCase();
 if(existingAdmin&&existingAdmin.email!==email)throw new Error("A LifeOS admin already exists. The single-admin rule blocks creating a second administrator.");
 const passwordHash=await bcrypt.hash(ADMIN_PASSWORD,12);let admin=existingAdmin||await User.findOne({email}).select("+passwordHash");
 if(admin){admin.name=ADMIN_NAME?.trim()||admin.name;admin.passwordHash=passwordHash;admin.role="admin";admin.status="approved";admin.publicId="LIFE-ADMIN";admin.approvedAt=admin.approvedAt||new Date();await admin.save();}
 else admin=await User.create({publicId:"LIFE-ADMIN",name:ADMIN_NAME?.trim()||"LifeOS Administrator",email,passwordHash,role:"admin",status:"approved",approvedAt:new Date(),requestedAt:new Date()});
 console.log("LifeOS administrator is ready:",admin.publicId,admin.email);
}catch(error){console.error("Could not create the LifeOS administrator:",error.message);process.exitCode=1;}
finally{await mongoose.disconnect();}