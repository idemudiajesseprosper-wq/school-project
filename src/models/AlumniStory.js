import mongoose from "mongoose";

const AlumniStorySchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    graduationYear: { type: Number, required: true, min: 1950, max: 2100 },
    rating: { type: Number, required: true, min: 1, max: 5 },
    testimonial: { type: String, required: true, trim: true, maxlength: 2000 },
    photoUrl: { type: String, default: "", maxlength: 2048 },
    showName: { type: Boolean, default: false },
    contactConsent: { type: Boolean, default: false },
    accuracyConfirmed: { type: Boolean, required: true, default: false },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    publishedAt: { type: Date, default: null },
    submissionIpHash: { type: String, default: "", select: false },
  },
  { timestamps: true },
);

AlumniStorySchema.index({ status: 1, publishedAt: -1 });
AlumniStorySchema.index({ submissionIpHash: 1, createdAt: -1 });

export default mongoose.models.AlumniStory ||
  mongoose.model("AlumniStory", AlumniStorySchema);
