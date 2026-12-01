import { Router } from "express";
import { query } from "./db.js";
import { h } from "./http.js";
import { computeVerificationBadge } from "./verificationEngine.js";
import { calculateHaversineDistanceKm, findOperationalBackups } from "./backupRouter.js";
import { filterStationsBySocketCompatibility } from "./vahanEngine.js";

const SERVICE_TYPES = ["CHARGING_ONLY", "PARKING_ONLY", "PARKING_AND_CHARGING"];
const SELECT = "select l.* from listings l";

// Public shape: typed columns win over free-form details; the host is exposed as an id only (the shop is the title).
function rowToListing(row, reports = []) {
  const { details, host_id, ...cols } = row;
  const listing = { ...details, ...cols, host: { id: host_id } };
  const pings = row.last_pinged_at ? [{ listing_id: row.id, ping_timestamp: row.last_pinged_at }] : [];
  listing.verification_badge = computeVerificationBadge(listing, reports, pings);
  return listing;
}

async function toListings(rows) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  // Latest report per person, so one account's repeated check-ins never look like several drivers.
  const recent = await query(
    `select distinct on (listing_id, user_id) listing_id, is_operational, is_phantom, created_at from reports
     where listing_id = any($1) and created_at > now() - interval '7 days'
     order by listing_id, user_id, created_at desc`,
    [ids],
  );
  // Active reservations covering right now (no driver PII exposed)
  const activeReservations = await query(
    `select listing_id, start_at, end_at, status from bookings
     where listing_id = any($1)
       and status in ('CONFIRMED', 'CHECKED_IN')
       and start_at <= now() and end_at > now()
     order by end_at desc`,
    [ids],
  );
  return rows.map((row) => {
    const listing = rowToListing(row, recent.filter((r) => r.listing_id === row.id));
    const active = activeReservations.find((b) => b.listing_id === row.id);
    listing.reservation_status = active ? "RESERVED" : "AVAILABLE";
    listing.next_available_at = active ? active.end_at : null;
    return listing;
  });
}

export async function listListings({ lat, lng, radiusKm = 25, serviceType, includeFlagged = false, limit = 200 } = {}) {
  const where = ["l.available"];
  const params = [];
  const p = (v) => (params.push(v), `$${params.length}`);
  if (!includeFlagged) where.push("l.reliability_score >= 0.35");
  if (serviceType) where.push(`l.services_offered in (${p(serviceType)}, 'PARKING_AND_CHARGING')`);
  const nearby = lat !== undefined && lng !== undefined;
  if (nearby) {
    const dLat = radiusKm / 111;
    const dLng = radiusKm / (111 * Math.max(Math.cos((lat * Math.PI) / 180), 0.01));
    where.push(`l.latitude between ${p(lat - dLat)} and ${p(lat + dLat)}`, `l.longitude between ${p(lng - dLng)} and ${p(lng + dLng)}`);
  }
  // shortcut: nearby search loads the whole bounding box then sorts in JS; add a spatial index when one box holds thousands of rows.
  const order = nearby ? "" : `order by l.created_at desc limit ${p(limit)}`;
  const listings = await toListings(await query(`${SELECT} where ${where.join(" and ")} ${order}`, params));
  if (!nearby) return listings;
  return listings
    .map((l) => ({ ...l, distance_km: calculateHaversineDistanceKm(lat, lng, l.latitude, l.longitude) }))
    .filter((l) => l.distance_km <= radiusKm)
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);
}

export async function getListing(id) {
  return (await toListings(await query(`${SELECT} where l.id = $1`, [id])))[0] ?? null;
}

export async function allListings() {
  return toListings(await query(`${SELECT} order by l.created_at desc`));
}

export async function hostListings(hostId) {
  return toListings(await query(`${SELECT} where l.host_id = $1 order by l.created_at desc`, [hostId]));
}

// Stations a driver can be sent to: online, and not hidden or flagged as unreliable.
const UNBOOKABLE_STATUSES = ["POWER_OUTAGE", "PHANTOM_FLAGGED"];
export const availableListings = async () =>
  (await allListings()).filter((l) => l.available && l.reliability_score >= 0.35 && !UNBOOKABLE_STATUSES.includes(l.status));
const num = (v) => (v === undefined || v === "" ? undefined : Number(v));

export const listingsRouter = Router();

listingsRouter.get("/api/listings", h(async (req, res) => {
  const lat = num(req.query.lat);
  const lng = num(req.query.lng);
  const radiusKm = req.query.radiusKm === undefined ? 25 : Number(req.query.radiusKm);
  const { serviceType } = req.query;
  const bad =
    (lat !== undefined && !(lat >= -90 && lat <= 90)) ||
    (lng !== undefined && !(lng >= -180 && lng <= 180)) ||
    (lat === undefined) !== (lng === undefined) ||
    !(radiusKm > 0 && radiusKm <= 500) ||
    (serviceType !== undefined && !SERVICE_TYPES.includes(serviceType));
  if (bad) return res.status(400).json({ error: "invalid_query" });
  const listings = await listListings({ lat, lng, radiusKm, serviceType, includeFlagged: req.query.includeFlagged === "true" });
  res.json({ count: listings.length, listings });
}));

// Declared before /:id so "compatible" is not read as a listing id.
listingsRouter.get("/api/listings/compatible", h(async (req, res) => {
  const { vehicleModel = "Ola S1 Pro", vehicleReg = "KA01EV1234", lat = 12.9716, lng = 77.5946, radiusKm = 10.0 } = req.query;
  res.json(filterStationsBySocketCompatibility(await availableListings(), {
    vehicleModel, vehicleReg, centerLat: Number(lat), centerLng: Number(lng), radiusKm: Number(radiusKm),
  }));
}));

listingsRouter.post("/api/listings/compatible", h(async (req, res) => {
  const { vehicleModel = "Ola S1 Pro", vehicleReg = "KA01EV1234", centerLat = 12.9716, centerLng = 77.5946, radiusKm = 10.0 } = req.body ?? {};
  res.json(filterStationsBySocketCompatibility(await availableListings(), {
    vehicleModel, vehicleReg, centerLat: Number(centerLat), centerLng: Number(centerLng), radiusKm: Number(radiusKm),
  }));
}));

listingsRouter.get("/api/listings/:id", h(async (req, res) => {
  const listing = await getListing(req.params.id);
  if (!listing) return res.status(404).json({ error: "not_found" });
  const reports = await query(
    "select report_type, comment, created_at from reports where listing_id = $1 order by created_at desc limit 10",
    [listing.id],
  );
  res.json({ ...listing, reports });
}));

listingsRouter.get("/api/listings/:id/backups", h(async (req, res) => {
  const listing = await getListing(req.params.id);
  if (!listing) return res.status(404).json({ error: "not_found" });
  res.json(findOperationalBackups(listing, await availableListings(), parseFloat(req.query.radiusKm) || 5.0));
}));
