import mongoose from "mongoose";
const schema=new mongoose.Schema({
 userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true},
 localHourKey:{type:String,required:true},
 createdAt:{type:Date,default:Date.now,expires:864000}
},{versionKey:false});
schema.index({userId:1,localHourKey:1},{unique:true});
export default mongoose.models.ReminderDispatch||mongoose.model("ReminderDispatch",schema);