import mongoose from "mongoose";
const schema=new mongoose.Schema({
 userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,index:true},
 endpoint:{type:String,required:true,unique:true,maxlength:2048},
 subscription:{type:mongoose.Schema.Types.Mixed,required:true},
 createdAt:{type:Date,default:Date.now},lastUsedAt:{type:Date,default:Date.now}
},{versionKey:false});
schema.index({userId:1,createdAt:-1});
export default mongoose.models.PushSubscription||mongoose.model("PushSubscription",schema);