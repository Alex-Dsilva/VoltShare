import { Router } from "express";
import { query, tx } from "./db.js";
import { requireUser } from "./auth.js";
import { h } from "./http.js";
import { isUpiId, isVehicleReg, normalizeVehicleReg } from "./validate.js";
import { deleteUserUploads } from "./uploads.js";

export const meRouter = Router();

const PROFILE = "id, email, full_name, phone, ev_model, vehicle_reg, upi_id";
const profile = (u) => ({ id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, ev_model: u.ev_model, vehicle_reg: u.vehicle_reg, upi_id: u.upi_id });
const text = (v, max) => typeof v === "string" && v.trim().length >= 1 && v.trim().length <= max;

// Each editable field: how to check it and how to store it.
const FIELDS = {
  full_name: [(v) => text(v, 80), (v) => v.trim(), "full_name must be 1-80 characters"],
  phone: [(v) => typeof v === "string" && /^\d{10}$/.test(v), (v) => v, "phone must be 10 digits"],
  ev_model: [(v) => text(v, 60), (v) => v.trim(), "ev_model must be 1-60 characters"],
  vehicle_reg: [(v) => typeof v === "string" && isVehicleReg(v), normalizeVehicleReg, "vehicle_reg is not a valid registration number"],
  upi_id: [isUpiId, (v) => v, "upi_id must look like name@bank"],
};

meRouter.get("/api/me", requireUser, (req, res) => res.json(profile(req.user)));

meRouter.put("/api/me", requireUser, h(async (req, res) => {
  const body = req.body ?? {};
  const sets = [];
  const params = [];
  for (const [col, [valid, store, message]] of Object.entries(FIELDS)) {
    if (!(col in body)) continue;
    if (!valid(body[col])) return res.status(400).json({ error: "invalid_input", message });
    params.push(store(body[col]));
    sets.push(`${col} = $${params.length}`);
  }
  if (!sets.length) return res.status(400).json({ error: "invalid_input", message: "nothing to update" });
  params.push(req.user.id);
  const [updated] = await query(`update users set ${sets.join(", ")} where id = $${params.length} returning ${PROFILE}`, params);
  res.json(profile(updated));
}));

// Google Play requires in-app account deletion. Bookings and reports stay (the other party's history and
// the station's reliability depend on them) but lose every personal field; the privacy policy must say so.
meRouter.delete("/api/me", requireUser, h(async (req, res) => {
  const id = req.user.id;
  await tx(async (q) => {
    // Listings first: that takes their row locks, so a booking made at the same moment either finishes before
    // the cancel below (and is cancelled with the rest) or waits and sees the listing offline.
    await q(
      `update listings set available = false, title = 'Removed listing', address = '', latitude = 0, longitude = 0,
         photo_url = null, details = '{}' where host_id = $1`,
      [id],
    );
    await q(
      `update bookings set status = 'CANCELLED'
       where status = 'CONFIRMED' and end_at > now()
         and (driver_id = $1 or listing_id in (select id from listings where host_id = $1))`,
      [id],
    );
    await q("update bookings set vehicle_reg = null where driver_id = $1", [id]);
    await q("update reports set comment = null where user_id = $1", [id]);
    await q(
      `update users set full_name = 'Deleted user', email = null, phone = null, ev_model = null, vehicle_reg = null,
         upi_id = null, firebase_uid = 'deleted:' || id where id = $1`,
      [id],
    );
  });
  await deleteUserUploads(id);
  res.status(204).end();
}));
