import test from "node:test";
import assert from "node:assert/strict";
import {FREE_TRIAL_DAYS,hasActivePremium,hasActiveTrial,hasTrackingAccess,getPublicEntitlements} from "../utils/entitlements.js";

const now=new Date("2026-12-15T00:00:00.000Z");

test("free trial lasts five days from its server-set expiry",()=>{
 const user={role:"user",plan:"free",subscriptionStatus:"none",trialEndsAt:new Date(now.getTime()+FREE_TRIAL_DAYS*86400000)};
 assert.equal(hasActiveTrial(user,now),true);
 assert.equal(hasTrackingAccess(user,now),true);
 assert.equal(hasActiveTrial(user,new Date(now.getTime()+FREE_TRIAL_DAYS*86400000+1)),false);
});

test("expired free account is read-only",()=>{
 const user={role:"user",plan:"free",subscriptionStatus:"none",trialEndsAt:new Date(now.getTime()-1)};
 assert.equal(hasTrackingAccess(user,now),false);
 const entitlements=getPublicEntitlements(user,now);
 assert.equal(entitlements.canTrack,false);
 assert.equal(entitlements.readOnly,true);
 assert.equal(entitlements.freeTrialDays,5);
});

test("active Premium account has full tracking and reminder customisation",()=>{
 const user={role:"user",plan:"premium",subscriptionStatus:"active",subscriptionExpiresAt:new Date(now.getTime()+86400000)};
 assert.equal(hasActivePremium(user,now),true);
 const entitlements=getPublicEntitlements(user,now);
 assert.equal(entitlements.canTrack,true);
 assert.equal(entitlements.reminderCustomisation,true);
 assert.equal(entitlements.reminderLimit,20);
});

test("expired Premium subscription falls back to free entitlements",()=>{
 const user={role:"user",plan:"premium",subscriptionStatus:"active",subscriptionExpiresAt:new Date(now.getTime()-1)};
 const entitlements=getPublicEntitlements(user,now);
 assert.equal(entitlements.plan,"free");
 assert.equal(entitlements.subscriptionStatus,"expired");
 assert.equal(entitlements.canTrack,false);
});

test("the single configured admin bypasses subscription expiry",()=>{
 const user={role:"admin",plan:"free",subscriptionStatus:"none"};
 assert.equal(hasActivePremium(user,now),true);
 assert.equal(hasTrackingAccess(user,now),true);
});
