import { Router } from "express";
import { query } from "./db.js";
import { requireUser } from "./auth.js";
import { h, rateLimit } from "./http.js";

// Range learner: the app logs finished drives (distance, battery % used, drive mode) with consent,
// and every driver of the same model gets the crowd's km per 1% battery before they have history of their own.
export const DRIVE_MODES = ["ECO", "NORMAL", "SPORT"];
// km per 1% outside this is a GPS glitch or a typo, not a vehicle (a big car is ~2-5, a scooter ~0.8-1.5).
const PLAUSIBLE_KM_PER_PERCENT = [0.1, 10];

export const rangeRouter = Router();

rangeRouter.post("/api/range/trips", requireUser, rateLimit("range-trips", 30, 3_600_000), h(async (req, res) => {
  const b = req.body ?? {};
  const bad = (message) => res.status(400).json({ error: "invalid_input", message });
  if (b.consent !== true) return res.status(400).json({ error: "consent_required" });
  if (!(typeof b.ev_model === "string" && b.ev_model.trim() && b.ev_model.length <= 100)) return bad("ev_model is required");
  if (!DRIVE_MODES.includes(b.drive_mode)) return bad(`drive_mode must be one of ${DRIVE_MODES.join(", ")}`);
  const km = b.distance_km;
  const used = b.soc_used_percent;
  if (!(typeof km === "number" && km >= 1 && km <= 1000)) return bad("distance_km must be between 1 and 1000");
  if (!(typeof used === "number" && used >= 1 && used <= 100)) return bad("soc_used_percent must be between 1 and 100");
  const kmPerPercent = km / used;
  if (kmPerPercent < PLAUSIBLE_KM_PER_PERCENT[0] || kmPerPercent > PLAUSIBLE_KM_PER_PERCENT[1]) return bad("distance and battery used do not match a real vehicle");

  const [row] = await query(
    `insert into ev_range_telemetry(driver_id, ev_model, drive_mode, distance_driven_km, soc_used_percent, observed_mileage_km_per_kwh, permission_granted)
     values ($1, $2, $3, $4, $5, $6, true) returning id`,
    // observed_mileage_km_per_kwh has always held the full-charge range in km (see /api/ev/telemetry-feedback).
    [req.user.id, b.ev_model.trim(), b.drive_mode, km, used, Math.round(kmPerPercent * 1000) / 10],
  );
  res.status(201).json({ id: row.id, km_per_percent: kmPerPercent });
}));

rangeRouter.get("/api/range/crowd", requireUser, h(async (req, res) => {
  const model = req.query.ev_model;
  if (!(typeof model === "string" && model.trim())) return res.status(400).json({ error: "invalid_input", message: "ev_model is required" });
  // Distance-weighted (total km / total % used), so one long drive counts more than a short hop.
  const rows = await query(
    `select drive_mode, count(*)::int as trips, sum(distance_driven_km)::double precision as km,
       (sum(distance_driven_km) / sum(soc_used_percent))::double precision as km_per_percent
     from ev_range_telemetry
     where ev_model = $1 and drive_mode is not null and permission_granted
       and distance_driven_km / soc_used_percent between $2 and $3
     group by drive_mode`,
    [model.trim(), ...PLAUSIBLE_KM_PER_PERCENT],
  );
  res.json({ ev_model: model.trim(), modes: rows });
}));
