import mongoose from "mongoose";
const preferencesSchema=new mongoose.Schema({hourlyReminders:{type:Boolean,default:true},timeZone:{type:String,default:"Asia/Kolkata"},reminderStartHour:{type:Number,default:9,min:0,max:23},reminderEndHour:{type:Number,default:21,min:1,max:24}},{_id:false});
const userSchema=new mongoose.Schema({
 publicId:{type:String,required:true,unique:true,index:true},requestedHandle:{type:String,default:"",trim:true,maxlength:24},
 name:{type:String,required:true,trim:true,maxlength:70},email:{type:String,required:true,unique:true,lowercase:true,trim:true,maxlength:254},
 passwordHash:{type:String,required:true,select:false},role:{type:String,enum:["user","admin"],default:"user",required:true},
 status:{type:String,enum:["pending","approved","rejected"],default:"pending",required:true},
 requestedAt:{type:Date,default:Date.now},approvedAt:{type:Date,default:null},preferences:{type:preferencesSchema,default:()=>({})}
},{timestamps:true,strict:true});
userSchema.index({role:1},{unique:true,partialFilterExpression:{role:"admin"},name:"single_lifeos_admin"});
export default mongoose.models.User||mongoose.model("User",userSchema);