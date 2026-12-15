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
export function sameOriginMutation(expectedOrigins){
 const allowedOrigins=new Set((Array.isArray(expectedOrigins)?expectedOrigins:[expectedOrigins]).filter(Boolean));
 const methods=new Set(["POST","PUT","PATCH","DELETE"]);
 return (req,res,next)=>{
  if(!methods.has(req.method))return next();
  const requestOrigin=req.get("origin");
  if(!requestOrigin||!allowedOrigins.has(requestOrigin))return res.status(403).json({error:"This request did not come from an allowed LifeOS app origin.",code:"ORIGIN_REJECTED"});
  const fetchSite=req.get("sec-fetch-site");
  if(fetchSite&&fetchSite!=="same-origin"&&fetchSite!=="none")return res.status(403).json({error:"Cross-site requests are not allowed.",code:"CROSS_SITE_REJECTED"});
  return next();
 };
}
export function requireTrackingAccess(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Sign in to continue.", code: "AUTH_REQUIRED" });
  }

  // The five-day free tracking window starts when the account is registered.
  const now = new Date();
  const premium = req.user.role === "admin" ||
    (req.user.plan === "premium" &&
      req.user.subscriptionStatus === "active" &&
      (!req.user.subscriptionExpiresAt || new Date(req.user.subscriptionExpiresAt) > now));
  const trial = req.user.trialEndsAt && new Date(req.user.trialEndsAt) > now;

  if (!premium && !trial) {
    return res.status(402).json({
      error: "Your 5-day free tracking period has ended. Activate Premium to continue tracking and customising reminders.",
      code: "SUBSCRIPTION_REQUIRED",
      entitlements: { canTrack: false, readOnly: true, freeTrialDays: 5 }
    });
  }
  return next();
}

export function requirePremium(req, res, next) {
  const user = req.user;
  const now = new Date();
  const premium = user?.role === "admin" ||
    (user?.plan === "premium" &&
      user?.subscriptionStatus === "active" &&
      (!user.subscriptionExpiresAt || new Date(user.subscriptionExpiresAt) > now));
  if (!premium) {
    return res.status(402).json({
      error: "Premium is required for custom reminders.",
      code: "PREMIUM_REQUIRED"
    });
  }
  return next();
}
