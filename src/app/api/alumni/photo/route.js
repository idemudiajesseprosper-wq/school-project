import { v2 as cloudinary } from "cloudinary";
import { NextResponse } from "next/server";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SIZE = 3 * 1024 * 1024;

function matchesFileSignature(type, bytes) {
  if (type === "image/jpeg")
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png")
    return bytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp")
    return (
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    );
  return false;
}

export async function POST(request) {
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json(
        { success: false, message: "Choose an image to upload." },
        { status: 400 },
      );
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { success: false, message: "Images must be 3 MB or smaller." },
        { status: 400 },
      );
    }
    if (!IMAGE_TYPES.has(file.type)) {
      return NextResponse.json(
        { success: false, message: "Choose a JPG, PNG or WebP image." },
        { status: 400 },
      );
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesFileSignature(file.type, bytes)) {
      return NextResponse.json(
        {
          success: false,
          message: "This file does not appear to be a valid image.",
        },
        { status: 400 },
      );
    }

    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { folder: "school-portal/alumni", resource_type: "image" },
          (error, upload) => (error ? reject(error) : resolve(upload)),
        )
        .end(bytes);
    });

    return NextResponse.json({
      success: true,
      url: result.secure_url,
      publicId: result.public_id,
    });
  } catch (error) {
    console.error("ALUMNI PHOTO UPLOAD ERROR:", error);
    return NextResponse.json(
      {
        success: false,
        message:
          "Your photo could not be uploaded. You can still submit your story without it.",
      },
      { status: 500 },
    );
  }
}
