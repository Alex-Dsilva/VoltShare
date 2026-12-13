import { tx } from "./db.js";
import { INITIAL_LISTINGS } from "./data/seedListings.js";

// Dev only: these are demo stations. index.js calls this solely for the in-memory database,
// so fake stations can never reach production (there is deliberately no CLI for it).
export async function seed() {
  return tx(async (q) => {
    let inserted = 0;
    for (const l of INITIAL_LISTINGS) {
      const { id, title, address, latitude, longitude, services_offered, charging_price_per_hr, parking_price_per_hr, socket_type, status, verification_badge, reliability_score, last_pinged_at, created_at, host, ...details } = l;
      await q(
        `insert into users(id, firebase_uid, full_name, phone, ev_model, is_commercial_host, upi_id)
         values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
        // Demo UPI ids so the pay step shows in dev; they are not real accounts, so a UPI app will reject the payment.
        [host.id, `seed:${host.id}`, host.full_name, host.phone, host.ev_model ?? null, Boolean(host.is_commercial_host), host.upi_id ?? `${host.id.replace("usr-", "demo.")}@upi`],
      );
      const rows = await q(
        `insert into listings(id, host_id, title, address, latitude, longitude, services_offered,
           charging_price_per_hr, parking_price_per_hr, socket_type, status, verification_badge,
           reliability_score, last_pinged_at, created_at, details)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         on conflict (id) do nothing returning id`,
        [id, host.id, title, address, latitude, longitude, services_offered, charging_price_per_hr,
          parking_price_per_hr, socket_type, status, verification_badge, reliability_score,
          last_pinged_at, created_at, JSON.stringify(details)],
      );
      inserted += rows.length;
    }
    return inserted;
  });
}
