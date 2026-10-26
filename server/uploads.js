import { randomUUID } from "node:crypto";
import { Router } from "express";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireUser } from "./auth.js";
import { h } from "./http.js";

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5_000_000;
const EXPIRES_IN = 300;

export const uploadsRouter = Router();

// The app uploads straight to R2 with this URL, so photos never pass through the free server.
uploadsRouter.post("/api/uploads/presign", requireUser, h(async (req, res) => {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE } = process.env;
  if (![R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE].every(Boolean)) {
    return res.status(503).json({ error: "uploads_not_configured" });
  }
  const { content_type: contentType, size } = req.body ?? {};
  const ext = EXTENSIONS[contentType];
  if (!ext) return res.status(400).json({ error: "invalid_input", message: `content_type must be one of ${Object.keys(EXTENSIONS).join(", ")}` });
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) {
    return res.status(400).json({ error: "invalid_input", message: `size must be a whole number of bytes between 1 and ${MAX_BYTES}` });
  }

  const key = `uploads/${req.user.id}/${randomUUID()}.${ext}`;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true, // keep the documented account endpoint; no per-bucket DNS name needed
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  // content-type must be signed explicitly, or anyone with the URL could upload HTML as an "image".
  const upload_url = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: EXPIRES_IN, signableHeaders: new Set(["content-type", "content-length"]) },
  );
  res.json({ upload_url, public_url: `${R2_PUBLIC_BASE.replace(/\/$/, "")}/${key}`, key, expires_in: EXPIRES_IN });
}));
