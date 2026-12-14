import mongoose from "mongoose";

const reminderSchema = new mongoose.Schema({
  id: { type: String, required: true, maxlength: 80 },
  title: { type: String, required: true, trim: true, maxlength: 80 },
  message: { type: String, default: "", trim: true, maxlength: 240 },
  enabled: { type: Boolean, default: true },
  intervalMinutes: { type: Number, required: true, min: 5, max: 10080 },
  anchorDate: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  startTime: { type: String, default: "09:00", match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  endTime: { type: String, default: "21:00", match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  daysOfWeek: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
  contentType: { type: String, enum: ["text", "image", "video"], default: "text" },
  mediaUrl: { type: String, default: "", maxlength: 1000 },
  channels: {
    push: { type: Boolean, default: true },
    popup: { type: Boolean, default: true }
  }
}, { _id: false });

const preferencesSchema = new mongoose.Schema({
  hourlyReminders: { type: Boolean, default: true },
  timeZone: { type: String, default: "Asia/Kolkata" },
  reminderStartHour: { type: Number, default: 9, min: 0, max: 23 },
  reminderEndHour: { type: Number, default: 21, min: 1, max: 24 },
  reminders: { type: [reminderSchema], default: [] }
}, { _id: false });

const userSchema = new mongoose.Schema({
  publicId: { type: String, required: true, unique: true, index: true },
  requestedHandle: { type: String, default: "", trim: true, maxlength: 24 },
  name: { type: String, required: true, trim: true, maxlength: 70 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["user", "admin"], default: "user", required: true },
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", required: true },
  plan: { type: String, enum: ["free", "premium"], default: "free", required: true },
  subscriptionStatus: { type: String, enum: ["none", "active", "expired", "cancelled"], default: "none" },
  subscriptionStartedAt: { type: Date, default: null },
  subscriptionExpiresAt: { type: Date, default: null },
  trialStartedAt: { type: Date, default: null },
  trialEndsAt: { type: Date, default: null },
  requestedAt: { type: Date, default: Date.now },
  approvedAt: { type: Date, default: null },
  preferences: { type: preferencesSchema, default: () => ({}) }
}, { timestamps: true, strict: true });

userSchema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: "admin" }, name: "single_lifeos_admin" });

export default mongoose.models.User || mongoose.model("User", userSchema);