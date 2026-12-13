import { Router } from "express";
import { query, tx } from "./db.js";
import { requireUser } from "./auth.js";
import { h } from "./http.js";
import { isVehicleReg, normalizeVehicleReg } from "./validate.js";

// shortcut: a listing is one unit (one socket and one bay) and opening hours are ignored; add per-resource slots and hours if hosts ask for them.
// OVERNIGHT is a flat-price pass of 8-12 hours that bundles parking and charging.
const SERVICES = ["CHARGING_ONLY", "PARKING_ONLY", "PARKING_AND_CHARGING", "OVERNIGHT"];
const MAX_ACTIVE_PER_DRIVER = 3;

// Status as seen right now. Nothing runs on a timer: a CONFIRMED booking whose driver has not
// checked in 15 minutes after the start becomes NO_SHOW and stops blocking the slot.
export const EFFECTIVE_STATUS_SQL = (a) => `(case
  when ${a}.status = 'CANCELLED' then 'CANCELLED'
  when ${a}.status = 'CHECKED_IN' and now() > ${a}.end_at then 'COMPLETED'
  when ${a}.status = 'CONFIRMED' and now() > ${a}.start_at + interval '15 minutes' then 'NO_SHOW'
  else ${a}.status end)`;
const EFFECTIVE = EFFECTIVE_STATUS_SQL("b");
const BLOCKING = "('CONFIRMED', 'CHECKED_IN')";

const DRIVER_VIEW = `select b.id, b.listing_id, b.service_selected, b.start_at, b.end_at, b.duration_hours, b.vehicle_reg,
    b.amount_paise, b.convenience_fee_paise, b.expected_travel_percent, b.target_soc_percent, b.range_data_consent,
    b.paid_confirmed_at, b.driver_paid_at, ${EFFECTIVE} as status, l.title as listing_title, l.address as listing_address,
    l.latitude, l.longitude, u.full_name as host_name, u.upi_id as host_upi, u.phone as host_phone
  from bookings b join listings l on l.id = b.listing_id join users u on u.id = l.host_id`;

// Payment details and the host's phone are only for the driver who holds a live booking.
function driverView({ host_name, host_upi, host_phone, ...b }) {
  const live = ["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(b.status);
  return {
    ...b,
    payment: live
      ? { method: "UPI_DIRECT", payee_vpa: host_upi, payee_name: host_name ?? b.listing_title, amount_paise: b.amount_paise, note: `AMPPARK-${b.id.slice(-6)}` }
      : null,
    host_phone: live ? host_phone : null,
  };
}

class Reject extends Error {
  constructor(status, error, message) {
    super(message ?? error);
    this.status = status;
    this.error = error;
  }
}

export const bookingsRouter = Router();

bookingsRouter.post("/api/bookings", requireUser, h(async (req, res) => {
  const b = req.body ?? {};
  const bad = (message) => res.status(400).json({ error: "invalid_input", message });
  if (typeof b.listingId !== "string") return bad("listingId is required");
  if (!SERVICES.includes(b.service_selected)) return bad(`service_selected must be one of ${SERVICES.join(", ")}`);
  // An offset is required: without one the server would read the time in its own timezone (UTC on the host).
  const hasOffset = typeof b.start_at === "string" && /(Z|[+-]\d{2}:?\d{2})$/i.test(b.start_at);
  const start = hasOffset ? new Date(b.start_at) : null;
  if (!start || Number.isNaN(start.getTime())) return bad("start_at must be an ISO date-time with a timezone offset, e.g. 2026-10-27T10:00:00+05:30");
  const now = Date.now();
  if (start.getTime() < now - 5 * 60_000 || start.getTime() > now + 14 * 86_400_000) return bad("start_at must be within the next 14 days");
  const hours = b.duration_hours;
  if (!(typeof hours === "number" && hours >= 0.5 && hours <= 24)) return bad("duration_hours must be between 0.5 and 24");
  if (b.service_selected === "OVERNIGHT" && !(hours >= 8 && hours <= 12)) return bad("an overnight pass is 8 to 12 hours");
  if (b.vehicle_reg !== undefined && !(typeof b.vehicle_reg === "string" && isVehicleReg(b.vehicle_reg))) return bad("vehicle_reg is not a valid registration number");
  const vehicleReg = b.vehicle_reg === undefined ? req.user.vehicle_reg : normalizeVehicleReg(b.vehicle_reg);
  const end = new Date(start.getTime() + hours * 3_600_000);

  try {
    const id = await tx(async (q) => {
      // Lock order is always driver then listing, so concurrent bookings queue instead of deadlocking.
      await q("select id from users where id = $1 for update", [req.user.id]);
      const [l] = await q("select * from listings where id = $1 for update", [b.listingId]);
      if (!l) throw new Reject(404, "not_found");
      if (!l.available || l.reliability_score < 0.35 || ["POWER_OUTAGE", "PHANTOM_FLAGGED"].includes(l.status)) throw new Reject(409, "listing_unavailable");
      if (l.host_id === req.user.id) throw new Reject(409, "own_listing");

      // The overnight pass is a flat price; everything else is an hourly rate times the hours.
      const overnight = b.service_selected === "OVERNIGHT";
      const charging = overnight || b.service_selected === "PARKING_ONLY" ? 0 : l.charging_price_per_hr;
      const parking = overnight || b.service_selected === "CHARGING_ONLY" ? 0 : l.parking_price_per_hr;
      const offered = overnight
        ? l.overnight_price_per_night > 0
        : (l.services_offered === "PARKING_AND_CHARGING" || l.services_offered === b.service_selected) && charging + parking > 0;
      if (!offered) throw new Reject(400, "service_not_offered");
      const amountPaise = overnight ? l.overnight_price_per_night : Math.round(hours * (charging + parking));

      const [{ n }] = await q(`select count(*)::int n from bookings b where b.driver_id = $1 and ${EFFECTIVE} in ${BLOCKING}`, [req.user.id]);
      if (n >= MAX_ACTIVE_PER_DRIVER) throw new Reject(409, "too_many_active");

      const clash = await q(
        `select 1 from bookings b where b.listing_id = $1 and ${EFFECTIVE} in ${BLOCKING} and b.start_at < $3 and b.end_at > $2 limit 1`,
        [l.id, start.toISOString(), end.toISOString()],
      );
      if (clash.length) throw new Reject(409, "slot_taken");

      const convenienceFeePaise = b.service_selected === "PARKING_ONLY" ? 0 : 1000;
      const expectedTravelPercent = typeof b.expected_travel_percent === "number" ? b.expected_travel_percent : null;
      const targetSocPercent = typeof b.target_soc_percent === "number" ? b.target_soc_percent : null;
      const rangeDataConsent = Boolean(b.range_data_consent);
      const initialStatus = b.request_approval === true ? "PENDING_APPROVAL" : "CONFIRMED";

      const [row] = await q(
        `insert into bookings(driver_id, listing_id, service_selected, start_at, end_at, duration_hours, vehicle_reg, amount_paise, convenience_fee_paise, expected_travel_percent, target_soc_percent, range_data_consent, status)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning id`,
        [req.user.id, l.id, b.service_selected, start.toISOString(), end.toISOString(), hours, vehicleReg, amountPaise, convenienceFeePaise, expectedTravelPercent, targetSocPercent, rangeDataConsent, initialStatus],
      );
      return row.id;
    });
    const [view] = await query(`${DRIVER_VIEW} where b.id = $1`, [id]);
    res.status(201).json({ booking: driverView(view) });
  } catch (err) {
    if (err instanceof Reject) return res.status(err.status).json({ error: err.error });
    throw err;
  }
}));

bookingsRouter.get("/api/bookings/mine", requireUser, h(async (req, res) => {
  const rows = await query(`${DRIVER_VIEW} where b.driver_id = $1 order by b.start_at desc`, [req.user.id]);
  res.json({ bookings: rows.map(driverView) });
}));

bookingsRouter.post("/api/bookings/:id/check-in", requireUser, h(async (req, res) => {
  const [own] = await query("select id from bookings where id = $1 and driver_id = $2", [req.params.id, req.user.id]);
  if (!own) return res.status(404).json({ error: "not_found" });
  const done = await query(
    `update bookings set status = 'CHECKED_IN'
     where id = $1 and status = 'CONFIRMED'
       and now() >= start_at - interval '30 minutes' and now() <= start_at + interval '15 minutes' returning id`,
    [own.id],
  );
  if (!done.length) return res.status(409).json({ error: "cannot_check_in" });
  const [view] = await query(`${DRIVER_VIEW} where b.id = $1`, [own.id]);
  res.json({ booking: driverView(view) });
}));

bookingsRouter.post("/api/bookings/:id/cancel", requireUser, h(async (req, res) => {
  const [part] = await query(
    "select b.id, b.driver_id, b.paid_confirmed_at from bookings b join listings l on l.id = b.listing_id where b.id = $1 and (b.driver_id = $2 or l.host_id = $2)",
    [req.params.id, req.user.id],
  );
  if (!part) return res.status(404).json({ error: "not_found" });
  // Once the host has confirmed payment only the host may cancel, so a driver cannot undo a paid booking.
  if (part.driver_id === req.user.id && part.paid_confirmed_at) return res.status(409).json({ error: "cannot_cancel" });
  const done = await query(`update bookings b set status = 'CANCELLED' where b.id = $1 and ${EFFECTIVE} = 'CONFIRMED' returning b.id`, [part.id]);
  if (!done.length) return res.status(409).json({ error: "cannot_cancel" });
  const [view] = await query(`${DRIVER_VIEW} where b.id = $1`, [part.id]);
  // The host cancelling must not receive the driver-only fields, but the driver's own view is fine.
  res.json({ booking: part.driver_id === req.user.id ? driverView(view) : { id: view.id, status: view.status } });
}));

const HOST_VIEW = `select b.id, b.listing_id, l.title as listing_title, b.start_at, b.end_at, b.service_selected, b.vehicle_reg,
    b.amount_paise, ${EFFECTIVE} as status, b.paid_confirmed_at, b.driver_paid_at
  from bookings b join listings l on l.id = b.listing_id`;

const PROVIDER_REQUEST_VIEW = `select b.id, b.listing_id, l.title as listing_title, b.start_at, b.end_at, b.duration_hours, b.service_selected, b.vehicle_reg,
    b.amount_paise, b.convenience_fee_paise, b.expected_travel_percent, b.target_soc_percent, ${EFFECTIVE} as status, b.paid_confirmed_at, b.driver_paid_at
  from bookings b join listings l on l.id = b.listing_id`;

// The driver says they paid, so the host knows to check their UPI app. It proves nothing; only the host's /paid does.
bookingsRouter.post("/api/bookings/:id/driver-paid", requireUser, h(async (req, res) => {
  const done = await query(
    `update bookings b set driver_paid_at = coalesce(b.driver_paid_at, now())
     where b.id = $1 and b.driver_id = $2 and ${EFFECTIVE} in ('CONFIRMED', 'CHECKED_IN', 'COMPLETED') returning b.id`,
    [req.params.id, req.user.id],
  );
  if (!done.length) {
    const [own] = await query("select id from bookings where id = $1 and driver_id = $2", [req.params.id, req.user.id]);
    return res.status(own ? 409 : 404).json({ error: own ? "not_payable" : "not_found" });
  }
  const [view] = await query(`${DRIVER_VIEW} where b.id = $1`, [req.params.id]);
  res.json({ booking: driverView(view) });
}));

bookingsRouter.post("/api/bookings/:id/paid", requireUser, h(async (req, res) => {
  const [own] = await query(
    "select b.id from bookings b join listings l on l.id = b.listing_id where b.id = $1 and l.host_id = $2",
    [req.params.id, req.user.id],
  );
  if (!own) return res.status(404).json({ error: "not_found" });
  const done = await query(
    `update bookings b set paid_confirmed_at = coalesce(b.paid_confirmed_at, now())
     where b.id = $1 and ${EFFECTIVE} not in ('CANCELLED', 'NO_SHOW', 'DECLINED') returning b.id`,
    [own.id],
  );
  if (!done.length) return res.status(409).json({ error: "not_payable" });
  const [view] = await query(`${HOST_VIEW} where b.id = $1`, [own.id]);
  res.json({ booking: view });
}));

bookingsRouter.post("/api/bookings/:id/respond", requireUser, h(async (req, res) => {
  const decision = req.body?.decision;
  if (!["ALLOW", "DECLINE"].includes(decision)) {
    return res.status(400).json({ error: "invalid_input", message: "decision must be ALLOW or DECLINE" });
  }
  const [own] = await query(
    "select b.id, b.status from bookings b join listings l on l.id = b.listing_id where b.id = $1 and l.host_id = $2",
    [req.params.id, req.user.id],
  );
  if (!own) return res.status(404).json({ error: "not_found" });
  if (own.status !== "PENDING_APPROVAL") {
    return res.status(409).json({ error: "not_pending", message: "Only PENDING_APPROVAL requests can be allowed or declined." });
  }
  const nextStatus = decision === "ALLOW" ? "CONFIRMED" : "DECLINED";
  await query("update bookings set status = $1 where id = $2", [nextStatus, own.id]);
  const [view] = await query(`${HOST_VIEW} where b.id = $1`, [own.id]);
  res.json({ booking: view, decision });
}));

bookingsRouter.get("/api/hosts/bookings", requireUser, h(async (req, res) => {
  const rows = await query(`${HOST_VIEW} where l.host_id = $1 order by b.start_at desc`, [req.user.id]);
  res.json({ bookings: rows });
}));

bookingsRouter.get("/api/provider/requests", requireUser, h(async (req, res) => {
  const rows = await query(`${PROVIDER_REQUEST_VIEW} where l.host_id = $1 order by b.start_at desc`, [req.user.id]);
  res.json({ bookings: rows });
}));

bookingsRouter.get("/api/hosts/summary", requireUser, h(async (req, res) => {
  const listings = await query(
    `select l.id, l.title, l.charging_price_per_hr, l.parking_price_per_hr, l.status, l.reliability_score,
       coalesce((select sum(b.duration_hours) from bookings b where b.listing_id = l.id and b.status in ('CONFIRMED', 'CHECKED_IN')), 0)::double precision as total_hours_charged,
       coalesce((select count(*)::int from bookings b where b.listing_id = l.id and b.status = 'PENDING_APPROVAL'), 0) as pending_requests
     from listings l where l.host_id = $1 order by l.created_at desc`,
    [req.user.id],
  );
  const audits = await query(
    `select fa.id, fa.listing_id, l.title as listing_title, fa.trigger_reason, fa.status, fa.measured_voltage_v, fa.measured_power_kw, fa.calibrated_rate_paise, fa.resolved_at
     from freelancer_audits fa join listings l on l.id = fa.listing_id where l.host_id = $1 order by fa.created_at desc limit 20`,
    [req.user.id],
  );
  res.json({ listings, audits });
}));
