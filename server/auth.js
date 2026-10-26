import { createRemoteJWKSet, jwtVerify } from "jose";
import { query } from "./db.js";

const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

export function makeVerifier({ projectId, jwks }) {
  return async (token) => {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    });
    if (!payload.sub) throw new Error("token has no subject");
    return { uid: payload.sub, email: payload.email, name: payload.name };
  };
}

let verifier;
export const setVerifier = (fn) => {
  verifier = fn;
};

const currentVerifier = () => {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!verifier && projectId) verifier = makeVerifier({ projectId, jwks: createRemoteJWKSet(new URL(JWKS_URL)) });
  return verifier;
};

export function assertAuthConfig() {
  if (process.env.DEV_AUTH === "1" && process.env.FIREBASE_PROJECT_ID) {
    throw new Error("DEV_AUTH=1 must not be combined with FIREBASE_PROJECT_ID: dev auth lets anyone act as any user");
  }
  if (process.env.NODE_ENV === "production" && !process.env.FIREBASE_PROJECT_ID) {
    throw new Error("FIREBASE_PROJECT_ID is required in production");
  }
}

// Evaluated per request so the bypass can never switch on in production.
const devAuthEnabled = () => process.env.DEV_AUTH === "1" && process.env.NODE_ENV !== "production";

async function identify(req) {
  const dev = req.get("x-dev-user");
  if (dev && devAuthEnabled()) return { uid: `dev:${dev}`, email: `${dev}@dev.local`, name: dev };
  const bearer = /^Bearer (.+)$/.exec(req.get("authorization") ?? "");
  const verify = currentVerifier();
  return bearer && verify ? verify(bearer[1]) : null;
}

export async function requireUser(req, res, next) {
  try {
    const who = await identify(req).catch(() => null);
    if (!who) return res.status(401).json({ error: "unauthorized" });
    const [user] = await query(
      `insert into users(firebase_uid, email, full_name) values ($1, $2, $3)
       on conflict (firebase_uid) do update set email = coalesce(excluded.email, users.email)
       returning id, firebase_uid, email, full_name, phone, ev_model, vehicle_reg, upi_id`,
      [who.uid, who.email ?? null, who.name ?? null],
    );
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
