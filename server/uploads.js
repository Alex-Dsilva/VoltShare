import { randomUUID } from "node:crypto";
import { Router } from "express";
import { S3Client, PutObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireUser } from "./auth.js";
import { h, rateLimit } from "./http.js";

const EXTENSIONS = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 5_000_000;
const EXPIRES_IN = 300;

// Test hook: lets tests point the S3 client at a fake R2.
let override;
export const setR2Client = (client) => {
  override = client;
};

// Read per call so a missing variable shows up as 503 instead of a crash at start-up.
function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE } = process.env;
  if (![R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_BASE].every(Boolean)) return null;
  const client =
    override ??
    new S3Client({
      region: "auto",
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      forcePathStyle: true, // keep the documented account endpoint; no per-bucket DNS name needed
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    });
  return { client, bucket: R2_BUCKET, publicBase: R2_PUBLIC_BASE.replace(/\/$/, "") };
}

export const uploadsRouter = Router();

// The app uploads straight to R2 with this URL, so photos never pass through the free server.
uploadsRouter.post("/api/uploads/presign", requireUser, rateLimit("presign", 30, 3_600_000), h(async (req, res) => {
  const cfg = r2();
  if (!cfg) return res.status(503).json({ error: "uploads_not_configured" });
  const { content_type: contentType, size } = req.body ?? {};
  const ext = EXTENSIONS[contentType];
  if (!ext) return res.status(400).json({ error: "invalid_input", message: `content_type must be one of ${Object.keys(EXTENSIONS).join(", ")}` });
  if (!Number.isInteger(size) || size < 1 || size > MAX_BYTES) {
    return res.status(400).json({ error: "invalid_input", message: `size must be a whole number of bytes between 1 and ${MAX_BYTES}` });
  }

  const key = `uploads/${req.user.id}/${randomUUID()}.${ext}`;
  // content-type must be signed explicitly, or anyone with the URL could upload HTML as an "image".
  const upload_url = await getSignedUrl(
    cfg.client,
    new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: contentType, ContentLength: size }),
    { expiresIn: EXPIRES_IN, signableHeaders: new Set(["content-type", "content-length"]) },
  );
  res.json({ upload_url, public_url: `${cfg.publicBase}/${key}`, key, expires_in: EXPIRES_IN });
}));

// Best effort: by the time this runs the account is already anonymised, so a failure is logged, not thrown.
// Leftovers can be removed by hand from uploads/<user id>/.
export async function deleteUserUploads(userId) {
  const cfg = r2();
  if (!cfg) return;
  const prefix = `uploads/${userId}/`;
  try {
    for (let page = 0; page < 20; page++) {
      const listed = await cfg.client.send(new ListObjectsV2Command({ Bucket: cfg.bucket, Prefix: prefix, MaxKeys: 1000 }));
      const keys = (listed.Contents ?? []).map((o) => ({ Key: o.Key }));
      if (!keys.length) return;
      await cfg.client.send(new DeleteObjectsCommand({ Bucket: cfg.bucket, Delete: { Objects: keys, Quiet: true } }));
    }
  } catch (err) {
    console.error(`R2 cleanup failed for ${prefix}:`, err.message);
  }
}
