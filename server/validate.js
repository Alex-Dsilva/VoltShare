const SERVICES = ["CHARGING_ONLY", "PARKING_ONLY", "PARKING_AND_CHARGING"];

// Paise per hour, inclusive: charging ₹20-₹120, parking ₹10-₹80.
export const PRICE_LIMITS = {
  charging: { minPaise: 2000, maxPaise: 12000 },
  parking: { minPaise: 1000, maxPaise: 8000 },
  overnight: { minPaise: 15000, maxPaise: 30000 }, // flat price of the 8-12 hour overnight pass
};

export const offersCharging = (services) => services !== "PARKING_ONLY";
export const offersParking = (services) => services !== "CHARGING_ONLY";

export const isUpiId = (s) => typeof s === "string" && /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(s);

export const normalizeVehicleReg = (s) => String(s).toUpperCase().replace(/[\s-]/g, "");
export const isVehicleReg = (s) => {
  const reg = normalizeVehicleReg(s);
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/.test(reg) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(reg);
};

export function priceError(kind, paise) {
  const { minPaise, maxPaise } = PRICE_LIMITS[kind];
  return Number.isInteger(paise) && paise >= minPaise && paise <= maxPaise
    ? null
    : `${kind} price must be a whole number of paise between ${minPaise} and ${maxPaise} per ${kind === "overnight" ? "night" : "hour"}`;
}

// With R2 configured the photo must be one this user uploaded (uploads/<user id>/...), so nobody can point a
// listing at another host's photo or an arbitrary external image. Without R2 only non-production runs accept any https URL.
export function photoUrlError(url, userId) {
  const base = process.env.R2_PUBLIC_BASE?.replace(/\/$/, "");
  if (!base && process.env.NODE_ENV === "production") return "photo uploads are not configured on this server";
  const ok =
    typeof url === "string" &&
    url.length <= 500 &&
    /^https:\/\/\S+$/.test(url) &&
    (!base || url.startsWith(`${base}/uploads/${userId}/`));
  return ok ? null : base ? `photo_url must be a photo you uploaded: ${base}/uploads/<your id>/...` : "photo_url must be an https URL";
}

const text = (v, max) => typeof v === "string" && v.trim().length >= 1 && v.trim().length <= max;

export function validateListingInput(b, userId) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return { ok: false, error: "body must be a JSON object" };
  const fail = (error) => ({ ok: false, error });

  if (!text(b.title, 80)) return fail("title must be 1-80 characters");
  const address = b.address ?? "";
  if (typeof address !== "string" || address.length > 200) return fail("address must be at most 200 characters");
  const landmark = b.landmark ?? "";
  if (typeof landmark !== "string" || landmark.length > 120) return fail("landmark must be at most 120 characters");
  if (!(typeof b.latitude === "number" && b.latitude >= 6 && b.latitude <= 38)) return fail("latitude must be a number between 6 and 38 (India)");
  if (!(typeof b.longitude === "number" && b.longitude >= 68 && b.longitude <= 98)) return fail("longitude must be a number between 68 and 98 (India)");
  if (!SERVICES.includes(b.services_offered)) return fail(`services_offered must be one of ${SERVICES.join(", ")}`);

  let charging = 0;
  let parking = 0;
  if (offersCharging(b.services_offered)) {
    const e = priceError("charging", b.charging_price_per_hr);
    if (e) return fail(e);
    charging = b.charging_price_per_hr;
  }
  if (offersParking(b.services_offered)) {
    const e = priceError("parking", b.parking_price_per_hr);
    if (e) return fail(e);
    parking = b.parking_price_per_hr;
  }

  // The overnight pass bundles parking and charging, so only a place offering both can sell it.
  let overnight = 0;
  if (b.overnight_price_per_night !== undefined && b.overnight_price_per_night !== 0) {
    if (b.services_offered !== "PARKING_AND_CHARGING") return fail("overnight_price_per_night needs a place that offers both charging and parking");
    const e = priceError("overnight", b.overnight_price_per_night);
    if (e) return fail(e);
    overnight = b.overnight_price_per_night;
  }

  const socket = b.socket_type ?? "16A Heavy Duty";
  if (!text(socket, 40)) return fail("socket_type must be at most 40 characters");
  const photoError = photoUrlError(b.photo_url, userId);
  if (photoError) return fail(photoError);
  if (!isUpiId(b.upi_id)) return fail("upi_id must look like name@bank");
  if (b.phone !== undefined && !(typeof b.phone === "string" && /^\d{10}$/.test(b.phone))) return fail("phone must be 10 digits");
  // The connection question is about electricity, so a parking-only place is not asked it; safety applies to every place.
  if (offersCharging(b.services_offered) && b.attest_connection !== true) return fail("attest_connection must be true: confirm your electricity connection allows charging other people's vehicles");
  if (b.attest_safety !== true) return fail("attest_safety must be true: confirm the socket is earthed, protected by an MCB/RCCB and weatherproofed, and any parking area is safe");

  return {
    ok: true,
    value: {
      title: b.title.trim(),
      address,
      landmark,
      latitude: b.latitude,
      longitude: b.longitude,
      services_offered: b.services_offered,
      charging_price_per_hr: charging,
      parking_price_per_hr: parking,
      overnight_price_per_night: overnight,
      attest_connection: b.attest_connection === true,
      socket_type: socket.trim(),
      photo_url: b.photo_url,
      upi_id: b.upi_id,
      phone: b.phone ?? null,
    },
  };
}
