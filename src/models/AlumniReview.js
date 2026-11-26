import { createHash } from "node:crypto";
import mongoose from "mongoose";

const AlumniReviewSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, select: false },
    graduationYear: { type: Number, required: true, min: 1950, max: 2100 },
    classLevel: { type: String, trim: true, maxlength: 100, default: "" },
    occupation: { type: String, trim: true, maxlength: 160, default: "" },
    rating: { type: Number, required: true, min: 1, max: 5 },
    testimonial: { type: String, required: true, trim: true, minlength: 20, maxlength: 2000 },
    photo: { type: String, trim: true, maxlength: 2048, default: "" },
    photoPublicId: { type: String, trim: true, maxlength: 512, default: "", select: false },
    publicDisplayConsent: { type: Boolean, required: true },
    contactConsent: { type: Boolean, default: false },
    accuracyConfirmed: { type: Boolean, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    isVerified: { type: Boolean, default: false },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    rejectionReason: { type: String, trim: true, maxlength: 1000, default: "", select: false },
    publishedAt: { type: Date, default: null },
    submissionIpHash: { type: String, default: "", select: false },
    duplicateFingerprint: { type: String, default: "", select: false },
  },
  { timestamps: true },
);

AlumniReviewSchema.index({ status: 1, isVerified: 1, publishedAt: -1 });
AlumniReviewSchema.index({ createdAt: -1 });
AlumniReviewSchema.index({ submissionIpHash: 1, createdAt: -1 });
AlumniReviewSchema.index({ duplicateFingerprint: 1, createdAt: -1 });

export function createDuplicateFingerprint({ email, graduationYear, testimonial }) {
  return createHash("sha256")
    .update(`${email.toLowerCase()}|${graduationYear}|${testimonial.toLowerCase()}`)
    .digest("hex");
}

export default mongoose.models.AlumniReview ||
  mongoose.model("AlumniReview", AlumniReviewSchema);
