import { NextResponse } from "next/server";

import { getAuthUser } from "../../../../lib/authUser";
import { connectMongoDB } from "../../../../lib/connect";
import AlumniReview from "../../../../models/AlumniReview";

export const dynamic = "force-dynamic";

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;
const STATUS_VALUES = new Set(["all", "pending", "approved", "rejected"]);

function authFailure(auth) {
  return NextResponse.json(
    { success: false, message: auth.error || "Unauthorized" },
    { status: auth.status || 401 },
  );
}

function getPositiveInteger(
  value,
  fallback,
  maximum = Number.MAX_SAFE_INTEGER,
) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? Math.min(parsed, maximum)
    : fallback;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function serializeReview(review) {
  return {
    _id: String(review._id),
    fullName: review.fullName,
    email: review.email || "",
    graduationYear: review.graduationYear,
    rating: review.rating,
    status: review.status,
    isVerified: review.isVerified,
    createdAt: review.createdAt,
  };
}

export async function GET(request) {
  const auth = await getAuthUser(request, ["admin"]);
  if (auth.error) return authFailure(auth);

  try {
    await connectMongoDB();

    const { searchParams } = request.nextUrl;
    const search = (searchParams.get("search") || "").trim().slice(0, 120);
    const status = searchParams.get("status") || "all";
    const sort = searchParams.get("sort") === "oldest" ? "oldest" : "newest";
    const page = getPositiveInteger(searchParams.get("page"), 1);
    const limit = getPositiveInteger(
      searchParams.get("limit"),
      DEFAULT_PAGE_SIZE,
      MAX_PAGE_SIZE,
    );
    const yearParam = searchParams.get("year") || "";

    if (!STATUS_VALUES.has(status)) {
      return NextResponse.json(
        { success: false, message: "Choose a valid status filter." },
        { status: 400 },
      );
    }

    const filter = {};
    if (status !== "all") filter.status = status;
    if (yearParam) {
      const year = Number(yearParam);
      if (!Number.isInteger(year) || year < 1950 || year > 2100) {
        return NextResponse.json(
          { success: false, message: "Choose a valid graduation year." },
          { status: 400 },
        );
      }
      filter.graduationYear = year;
    }
    if (search) {
      const match = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ fullName: match }, { email: match }];
    }

    const [submissions, total, statusCounts, verifiedApproved, years] =
      await Promise.all([
        AlumniReview.find(filter)
          .select("+email")
          .sort({
            createdAt: sort === "oldest" ? 1 : -1,
            _id: sort === "oldest" ? 1 : -1,
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        AlumniReview.countDocuments(filter),
        AlumniReview.aggregate([
          { $group: { _id: "$status", total: { $sum: 1 } } },
        ]),
        AlumniReview.distinct("graduationYear"),
        AlumniReview.countDocuments({ status: "approved", isVerified: true }),
      ]);

    const counts = Object.fromEntries(
      statusCounts.map((entry) => [entry._id, entry.total]),
    );

    return NextResponse.json({
      success: true,
      submissions: submissions.map(serializeReview),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      stats: {
        total:
          (counts.pending || 0) +
          (counts.approved || 0) +
          (counts.rejected || 0),
        pending: counts.pending || 0,
        approved: verifiedApproved,
        rejected: counts.rejected || 0,
      },
      years: years.sort((a, b) => b - a),
    });
  } catch (error) {
    console.error("ADMIN ALUMNI LIST ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Unable to load alumni submissions." },
      { status: 500 },
    );
  }
}
