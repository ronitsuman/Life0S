import mongoose from "mongoose";
const workspaceSchema=new mongoose.Schema({
 userId:{type:mongoose.Schema.Types.ObjectId,ref:"User",required:true,unique:true,index:true},
 goals:{type:[mongoose.Schema.Types.Mixed],default:[]},tasks:{type:[mongoose.Schema.Types.Mixed],default:[]},
 habits:{type:[mongoose.Schema.Types.Mixed],default:[]},notes:{type:[mongoose.Schema.Types.Mixed],default:[]},
 challenge:{type:mongoose.Schema.Types.Mixed,default:()=>({startedAt:null,checkedDays:[],updatedAt:0})},
 mission365:{type:mongoose.Schema.Types.Mixed,default:null},
 revision:{type:Number,default:0,min:0}
},{timestamps:true,strict:true});
export default mongoose.models.Workspace||mongoose.model("Workspace",workspaceSchema);