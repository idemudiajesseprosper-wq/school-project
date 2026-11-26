import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { connectMongoDB } from "../../../lib/connect";
import AlumniReview, {
  createDuplicateFingerprint,
} from "../../../models/AlumniReview";

export const dynamic = "force-dynamic";
const DEFAULT_PAGE_SIZE = 9;
const MAX_PAGE_SIZE = 24;
const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

function getIpHash(request) {
  const forwardedFor = request.headers.get("x-forwarded-for")?.split(",")[0];
  const ip = forwardedFor?.trim() || request.headers.get("x-real-ip") || "unknown";
  return createHash("sha256")
    .update(`${process.env.JWT_SECRET || "alumni-rate-limit"}:${ip}`)
    .digest("hex");
}

function cleanString(value) {
  return typeof value === "string"
    ? value.normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim()
    : "";
}

function getPageNumber(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

export async function GET(request) {
  try {
    await connectMongoDB();
    const page = getPageNumber(request.nextUrl.searchParams.get("page"), 1);
    const limit = Math.min(
      getPageNumber(request.nextUrl.searchParams.get("limit"), DEFAULT_PAGE_SIZE),
      MAX_PAGE_SIZE,
    );
    const publicFilter = {
      status: "approved",
      isVerified: true,
      publishedAt: { $lte: new Date() },
    };
    const [reviews, total] = await Promise.all([
      AlumniReview.find(publicFilter)
        .select("fullName publicDisplayConsent graduationYear classLevel occupation rating testimonial photo publishedAt")
        .sort({ publishedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AlumniReview.countDocuments(publicFilter),
    ]);

    return NextResponse.json(
      {
        success: true,
        reviews: reviews.map((review) => ({
          id: String(review._id),
          name: review.publicDisplayConsent ? review.fullName : "Winners' Foundation Alum",
          photo: review.photo || "",
          graduationYear: review.graduationYear,
          classLevel: review.classLevel || "",
          occupation: review.occupation || "",
          rating: review.rating,
          testimonial: review.testimonial,
          publishedAt: review.publishedAt,
        })),
        page,
        limit,
        total,
        hasMore: page * limit < total,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("ALUMNI REVIEWS ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Alumni stories are temporarily unavailable." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > 20_000) {
      return NextResponse.json(
        { success: false, message: "Your submission is too large." },
        { status: 413 },
      );
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { success: false, message: "Please submit a valid form." },
        { status: 400 },
      );
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Please submit a valid form." },
        { status: 400 },
      );
    }
    if (cleanString(body.website)) {
      return NextResponse.json({ success: true, message: "Submission received." });
    }

    const fullName = cleanString(body.fullName);
    const email = cleanString(body.email).toLowerCase();
    const classLevel = cleanString(body.classLevel);
    const occupation = cleanString(body.occupation);
    const testimonial = cleanString(body.testimonial);
    const photo = cleanString(body.photo);
    const photoPublicId = cleanString(body.photoPublicId);
    const graduationYear = Number(body.graduationYear);
    const rating = Number(body.rating);
    const currentYear = new Date().getFullYear();
    const errors = {};

    if (fullName.length < 2 || fullName.length > 120) errors.fullName = "Enter your full name (up to 120 characters).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) errors.email = "Enter a valid email address.";
    if (!Number.isInteger(graduationYear) || graduationYear < 1950 || graduationYear > currentYear) errors.graduationYear = `Enter a graduation year from 1950 to ${currentYear}.`;
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = "Choose a rating from one to five stars.";
    if (testimonial.length < 20 || testimonial.length > 2000) errors.testimonial = "Your story should be between 20 and 2,000 characters.";
    if (classLevel.length > 100) errors.classLevel = "Class level must be 100 characters or fewer.";
    if (occupation.length > 160) errors.occupation = "Occupation must be 160 characters or fewer.";
    if (photo && !/^https:\/\/res\.cloudinary\.com\/[\w./-]+$/.test(photo)) errors.photo = "Upload a valid alumni photo.";
    if (photoPublicId.length > 512) errors.photo = "Upload a valid alumni photo.";
    if (typeof body.publicDisplayConsent !== "boolean") errors.publicDisplayConsent = "Choose whether your name may be displayed publicly.";
    if (body.accuracyConfirmed !== true) errors.accuracyConfirmed = "Please confirm your story is genuine and accurate.";

    if (Object.keys(errors).length) {
      return NextResponse.json(
        { success: false, message: "Please review the highlighted fields.", errors },
        { status: 400 },
      );
    }

    await connectMongoDB();
    const submissionIpHash = getIpHash(request);
    const recentSubmissions = await AlumniReview.countDocuments({
      submissionIpHash,
      createdAt: { $gte: new Date(Date.now() - RATE_WINDOW_MS) },
    });
    if (recentSubmissions >= RATE_LIMIT) {
      return NextResponse.json(
        { success: false, message: "Please wait before submitting another story." },
        { status: 429 },
      );
    }

    const duplicateFingerprint = createDuplicateFingerprint({ email, graduationYear, testimonial });
    const duplicate = await AlumniReview.exists({
      duplicateFingerprint,
      createdAt: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    });
    if (duplicate) {
      return NextResponse.json(
        { success: false, message: "This story was already submitted recently. Please wait for the school to review it." },
        { status: 409 },
      );
    }

    await AlumniReview.create({
      fullName,
      email,
      graduationYear,
      classLevel,
      occupation,
      rating,
      testimonial,
      photo,
      photoPublicId,
      publicDisplayConsent: body.publicDisplayConsent,
      contactConsent: body.contactConsent === true,
      accuracyConfirmed: true,
      status: "pending",
      isVerified: false,
      submissionIpHash,
      duplicateFingerprint,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Thank you for sharing your story! Your testimonial has been submitted successfully. Our school administration will review your submission before it appears on the website.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("ALUMNI SUBMISSION ERROR:", error);
    return NextResponse.json(
      { success: false, message: "We could not submit your story. Please try again." },
      { status: 500 },
    );
  }
}
