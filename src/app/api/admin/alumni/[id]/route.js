import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";
import { NextResponse } from "next/server";

import { getAuthUser } from "../../../../../lib/authUser";
import { connectMongoDB } from "../../../../../lib/connect";
import { logActivity } from "../../../../../lib/logActivity";
import AlumniReview from "../../../../../models/AlumniReview";

export const dynamic = "force-dynamic";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

function authFailure(auth) {
  return NextResponse.json(
    { success: false, message: auth.error || "Unauthorized" },
    { status: auth.status || 401 },
  );
}

function clientIp(request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    ""
  );
}

function adminName(user) {
  return user.fullName || user.username || user.email || "Administrator";
}

function serializeReview(review) {
  return {
    _id: String(review._id),
    fullName: review.fullName,
    email: review.email || "",
    graduationYear: review.graduationYear,
    classLevel: review.classLevel || "",
    occupation: review.occupation || "",
    rating: review.rating,
    testimonial: review.testimonial,
    photo: review.photo || "",
    publicDisplayConsent: review.publicDisplayConsent,
    contactConsent: review.contactConsent,
    accuracyConfirmed: review.accuracyConfirmed,
    status: review.status,
    isVerified: review.isVerified,
    verifiedBy: review.verifiedBy ? String(review.verifiedBy) : null,
    verifiedAt: review.verifiedAt || null,
    rejectionReason: review.rejectionReason || "",
    publishedAt: review.publishedAt || null,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

async function getAuthorizedReview(request, context) {
  const auth = await getAuthUser(request, ["admin"]);
  if (auth.error) return { response: authFailure(auth) };

  const { id } = await context.params;
  if (!mongoose.isValidObjectId(id)) {
    return {
      response: NextResponse.json(
        { success: false, message: "Invalid alumni submission id." },
        { status: 400 },
      ),
    };
  }

  await connectMongoDB();
  const review = await AlumniReview.findById(id).select(
    "+email +photoPublicId +rejectionReason",
  );
  if (!review) {
    return {
      response: NextResponse.json(
        { success: false, message: "Alumni submission not found." },
        { status: 404 },
      ),
    };
  }

  return { auth, review };
}

export async function GET(request, context) {
  try {
    const result = await getAuthorizedReview(request, context);
    if (result.response) return result.response;

    return NextResponse.json({
      success: true,
      submission: serializeReview(result.review),
    });
  } catch (error) {
    console.error("ADMIN ALUMNI DETAIL ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to load this alumni submission." },
      { status: 500 },
    );
  }
}

export async function PATCH(request, context) {
  try {
    const result = await getAuthorizedReview(request, context);
    if (result.response) return result.response;

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Send a valid moderation action." },
        { status: 400 },
      );
    }

    const action = body?.action;
    const rejectionReason = String(body?.rejectionReason || "").trim();
    if (rejectionReason.length > 1000) {
      return NextResponse.json(
        {
          success: false,
          message: "A rejection reason must be 1,000 characters or fewer.",
        },
        { status: 400 },
      );
    }

    const { auth, review } = result;
    const now = new Date();
    let message;
    let activityAction;

    if (action === "approve") {
      if (review.status === "approved" && review.isVerified) {
        return NextResponse.json(
          { success: false, message: "This testimonial is already approved." },
          { status: 409 },
        );
      }
      review.status = "approved";
      review.isVerified = true;
      review.verifiedBy = auth.user._id;
      review.verifiedAt = now;
      review.publishedAt = now;
      review.rejectionReason = "";
      message = "Testimonial verified and approved for public display.";
      activityAction = "VERIFY_AND_APPROVE_ALUMNI_TESTIMONIAL";
    } else if (action === "reject") {
      if (review.status === "rejected") {
        return NextResponse.json(
          { success: false, message: "This submission is already rejected." },
          { status: 409 },
        );
      }
      review.status = "rejected";
      review.isVerified = false;
      review.verifiedBy = null;
      review.verifiedAt = null;
      review.publishedAt = null;
      review.rejectionReason = rejectionReason;
      message = "Alumni submission rejected.";
      activityAction = "REJECT_ALUMNI_SUBMISSION";
    } else if (action === "revoke") {
      const nextStatus = body?.revokeStatus;
      if (!new Set(["pending", "rejected"]).has(nextStatus)) {
        return NextResponse.json(
          {
            success: false,
            message: "Choose pending or rejected when revoking approval.",
          },
          { status: 400 },
        );
      }
      if (review.status !== "approved" || !review.isVerified) {
        return NextResponse.json(
          {
            success: false,
            message: "Only an approved testimonial can be revoked.",
          },
          { status: 409 },
        );
      }
      review.status = nextStatus;
      review.isVerified = false;
      review.verifiedBy = null;
      review.verifiedAt = null;
      review.publishedAt = null;
      review.rejectionReason = nextStatus === "rejected" ? rejectionReason : "";
      message = `Approval revoked and testimonial moved to ${nextStatus}.`;
      activityAction = "REVOKE_ALUMNI_APPROVAL";
    } else {
      return NextResponse.json(
        { success: false, message: "Choose a valid moderation action." },
        { status: 400 },
      );
    }

    await review.save();
    await logActivity({
      userId: auth.user._id,
      userName: adminName(auth.user),
      action: activityAction,
      target: review.fullName,
      ipAddress: clientIp(request),
      metadata: {
        role: "admin",
        alumniReviewId: String(review._id),
        status: review.status,
      },
    });

    return NextResponse.json({
      success: true,
      message,
      submission: serializeReview(review),
    });
  } catch (error) {
    console.error("ADMIN ALUMNI MODERATION ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to update this alumni submission." },
      { status: 500 },
    );
  }
}

export async function DELETE(request, context) {
  try {
    const result = await getAuthorizedReview(request, context);
    if (result.response) return result.response;

    const { auth, review } = result;
    let photoCleanup = "not-needed";
    if (review.photoPublicId) {
      try {
        await cloudinary.uploader.destroy(review.photoPublicId, {
          resource_type: "image",
        });
        photoCleanup = "attempted";
      } catch (error) {
        photoCleanup = "failed";
        console.error("ALUMNI PHOTO CLEANUP ERROR:", error);
      }
    }

    await review.deleteOne();
    await logActivity({
      userId: auth.user._id,
      userName: adminName(auth.user),
      action: "DELETE_ALUMNI_SUBMISSION",
      target: review.fullName,
      ipAddress: clientIp(request),
      metadata: {
        role: "admin",
        alumniReviewId: String(review._id),
        photoCleanup,
      },
    });

    return NextResponse.json({
      success: true,
      message:
        photoCleanup === "failed"
          ? "Submission deleted. Its photograph could not be removed automatically."
          : "Alumni submission permanently deleted.",
    });
  } catch (error) {
    console.error("ADMIN ALUMNI DELETE ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to delete this alumni submission." },
      { status: 500 },
    );
  }
}
