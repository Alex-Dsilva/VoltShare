import { Router } from "express";
import { query, tx } from "./db.js";
import { requireUser } from "./auth.js";
import { h } from "./http.js";
import { getListing, hostListings } from "./listings.js";
import { validateListingInput, priceError, photoUrlError, offersCharging, offersParking } from "./validate.js";

export const hostsRouter = Router();

const MAX_LISTINGS_PER_HOST = 10;

const invalid = (res, message) => res.status(400).json({ error: "invalid_input", message });
const notFound = (res) => res.status(404).json({ error: "not_found" });

async function ownListing(id, userId) {
  const [row] = await query("select id, services_offered from listings where id = $1 and host_id = $2", [id, userId]);
  return row ?? null;
}

hostsRouter.post("/api/hosts/onboard", requireUser, h(async (req, res) => {
  const v = validateListingInput(req.body, req.user.id);
  if (!v.ok) return invalid(res, v.error);
  const [{ n }] = await query("select count(*)::int n from listings where host_id = $1", [req.user.id]);
  if (n >= MAX_LISTINGS_PER_HOST) return res.status(409).json({ error: "too_many_listings" });
  const x = v.value;
  const details = { landmark: x.landmark, attest_connection: x.attest_connection, attest_safety: true, attested_at: new Date().toISOString() };
  const id = await tx(async (q) => {
    await q("update users set upi_id = $1, phone = coalesce($2, phone) where id = $3", [x.upi_id, x.phone, req.user.id]);
    const [row] = await q(
      `insert into listings(host_id, title, address, latitude, longitude, services_offered, charging_price_per_hr,
         parking_price_per_hr, overnight_price_per_night, socket_type, status, verification_badge, photo_url, last_pinged_at, details)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'UNVERIFIED', 'HOST_ACTIVE', $11, now(), $12) returning id`,
      [req.user.id, x.title, x.address, x.latitude, x.longitude, x.services_offered, x.charging_price_per_hr,
        x.parking_price_per_hr, x.overnight_price_per_night, x.socket_type, x.photo_url, JSON.stringify(details)],
    );
    return row.id;
  });
  res.status(201).json({ listing: await getListing(id) });
}));

hostsRouter.get("/api/hosts/listings", requireUser, h(async (req, res) => {
  res.json({ listings: await hostListings(req.user.id) });
}));

hostsRouter.patch("/api/hosts/listings/:id", requireUser, h(async (req, res) => {
  const own = await ownListing(req.params.id, req.user.id);
  if (!own) return notFound(res);
  const b = req.body ?? {};
  const sets = [];
  const params = [];
  const set = (col, value) => {
    params.push(value);
    sets.push(`${col} = $${params.length}`);
  };

  if ("available" in b) {
    if (typeof b.available !== "boolean") return invalid(res, "available must be true or false");
    set("available", b.available);
  }
  for (const [kind, col, offered] of [["charging", "charging_price_per_hr", offersCharging], ["parking", "parking_price_per_hr", offersParking]]) {
    if (!(col in b)) continue;
    if (!offered(own.services_offered)) return invalid(res, `this listing does not offer ${kind}`);
    const e = priceError(kind, b[col]);
    if (e) return invalid(res, e);
    set(col, b[col]);
  }
  if ("overnight_price_per_night" in b) {
    // 0 switches the pass off; any other price must be within the limits and the place must offer both services.
    if (b.overnight_price_per_night !== 0) {
      if (own.services_offered !== "PARKING_AND_CHARGING") return invalid(res, "the overnight pass needs a place that offers both charging and parking");
      const e = priceError("overnight", b.overnight_price_per_night);
      if (e) return invalid(res, e);
    }
    set("overnight_price_per_night", b.overnight_price_per_night);
  }
  if ("photo_url" in b) {
    const e = photoUrlError(b.photo_url, req.user.id);
    if (e) return invalid(res, e);
    set("photo_url", b.photo_url);
  }
  if (!sets.length) return invalid(res, "nothing to update");

  params.push(own.id);
  await query(`update listings set ${sets.join(", ")} where id = $${params.length}`, params);
  res.json({ listing: await getListing(own.id) });
}));

// A ping is the host's "socket is live" heartbeat. It also lets a flagged (hidden) station back onto the
// map, since nobody can report a hidden station working again. One negative report hides it again.
hostsRouter.post("/api/hosts/ping", requireUser, h(async (req, res) => {
  const { listingId, socketActive = true } = req.body ?? {};
  if (typeof socketActive !== "boolean") return invalid(res, "socketActive must be true or false");
  const own = typeof listingId === "string" ? await ownListing(listingId, req.user.id) : null;
  if (!own) return notFound(res);
  await query(
    socketActive
      ? `update listings set last_pinged_at = now(), reliability_score = greatest(reliability_score, 0.5),
           status = case when status in ('POWER_OUTAGE', 'PHANTOM_FLAGGED') then 'UNVERIFIED' else status end
         where id = $1`
      : "update listings set last_pinged_at = now(), available = false where id = $1",
    [own.id],
  );
  res.json({ listing: await getListing(own.id) });
}));
