import User from "../models/User.js";
export async function requireAuth(req,res,next){
 try{
  if(!req.session?.userId)return res.status(401).json({error:"Sign in to continue.",code:"AUTH_REQUIRED"});
  const user=await User.findById(req.session.userId);
  if(!user){req.session.destroy(()=>{});return res.status(401).json({error:"This account is no longer available.",code:"ACCOUNT_NOT_FOUND"});}
  req.user=user;return next();
 }catch(error){return next(error);}
}
export function requireApproved(req,res,next){
 if(!req.user)return res.status(401).json({error:"Sign in to continue.",code:"AUTH_REQUIRED"});
 if(req.user.status!=="approved")return res.status(403).json({error:"Your LifeOS ID is waiting for admin approval. Your local workspace is still available.",code:"APPROVAL_REQUIRED",status:req.user.status});
 return next();
}
export function requireAdmin(req,res,next){
 if(req.user?.role!=="admin")return res.status(403).json({error:"Only the LifeOS administrator can do this.",code:"ADMIN_REQUIRED"});
 return next();
}
export function sameOriginMutation(expectedOrigin){
 const methods=new Set(["POST","PUT","PATCH","DELETE"]);
 return (req,res,next)=>{
  if(!methods.has(req.method))return next();
  if(!req.get("origin")||req.get("origin")!==expectedOrigin)return res.status(403).json({error:"This request did not come from the LifeOS app origin.",code:"ORIGIN_REJECTED"});
  const fetchSite=req.get("sec-fetch-site");
  if(fetchSite&&fetchSite!=="same-origin"&&fetchSite!=="none")return res.status(403).json({error:"Cross-site requests are not allowed.",code:"CROSS_SITE_REJECTED"});
  return next();
 };
}