import { Router } from "express";
import { tx } from "./db.js";
import { requireUser } from "./auth.js";
import { h, rateLimit } from "./http.js";
import { availableListings, getListing } from "./listings.js";
import { processCrowdsourceReport, REPORT_TYPES } from "./verificationEngine.js";
import { findOperationalBackups } from "./backupRouter.js";

export const reportsRouter = Router();

reportsRouter.post("/api/reports", requireUser, rateLimit("reports", 60, 3_600_000), h(async (req, res) => {
  const { listingId, reportType, comment } = req.body ?? {};
  const bad = (message) => res.status(400).json({ error: "invalid_input", message });
  if (typeof listingId !== "string") return bad("listingId is required");
  if (!Object.values(REPORT_TYPES).includes(reportType)) return bad(`reportType must be one of ${Object.values(REPORT_TYPES).join(", ")}`);
  if (comment !== undefined && !(typeof comment === "string" && comment.length <= 200)) return bad("comment must be at most 200 characters");

  const outcome = await tx(async (q) => {
    const [listing] = await q("select id, host_id, status, reliability_score from listings where id = $1 for update", [listingId]);
    if (!listing) return { status: 404, body: { error: "not_found" } };
    if (listing.host_id === req.user.id) return { status: 403, body: { error: "own_listing" } };
    const [prior] = await q(
      `select created_at > now() - interval '12 hours' as too_soon from reports
       where listing_id = $1 and user_id = $2 and created_at > now() - interval '7 days'
       order by created_at desc limit 1`,
      [listing.id, req.user.id],
    );
    if (prior?.too_soon) return { status: 409, body: { error: "already_reported" } };

    // The engine's "3 consecutive reports" must mean 3 different people, so it sees only each
    // other user's latest report; this reporter's own older reports never count twice.
    const history = await q(
      `select * from (
         select distinct on (user_id) report_type, is_operational, is_phantom, created_at
         from reports where listing_id = $1 and user_id <> $2 order by user_id, created_at desc
       ) latest order by created_at desc limit 20`,
      [listing.id, req.user.id],
    );
    const newReport = {
      report_type: reportType,
      is_operational: reportType === REPORT_TYPES.WORKING || reportType === REPORT_TYPES.OCCUPIED,
      is_phantom: reportType === REPORT_TYPES.PHANTOM_STATION,
      created_at: new Date().toISOString(),
    };
    const evaluated = processCrowdsourceReport(listing, history, newReport);
    // A person's repeat within 7 days is stored but must not move the score, or one account could grind a
    // station down (or up). Only a flag built from 3 different people still applies.
    const counts = !prior || evaluated.consecutiveFailures;
    const evaluation = counts
      ? evaluated
      : { ...evaluated, updatedReliability: listing.reliability_score, updatedStatus: listing.status };

    const [saved] = await q(
      `insert into reports(listing_id, user_id, report_type, is_operational, is_phantom, comment)
       values ($1, $2, $3, $4, $5, $6) returning id, report_type, created_at`,
      [listing.id, req.user.id, reportType, newReport.is_operational, newReport.is_phantom, comment ?? null],
    );
    await q("update listings set reliability_score = $1, status = $2 where id = $3", [evaluation.updatedReliability, evaluation.updatedStatus, listing.id]);

    let auditTask = null;
    if (evaluation.needsFieldVerification) {
      const [existingAudit] = await q(
        "select id from freelancer_audits where listing_id = $1 and status = 'PENDING' limit 1",
        [listing.id],
      );
      if (!existingAudit) {
        [auditTask] = await q(
          `insert into freelancer_audits(listing_id, trigger_reason, status, notes)
           values ($1, 'TWO_CUSTOMER_REPORTS', 'PENDING', $2) returning id, trigger_reason, status, created_at`,
          [listing.id, evaluation.alertMessage],
        );
      }
    }

    return {
      status: 201,
      report: saved,
      listing: { id: listing.id, status: evaluation.updatedStatus, reliability_score: evaluation.updatedReliability },
      routeTrafficAway: evaluation.routeTrafficAway,
      needsFieldVerification: evaluation.needsFieldVerification,
      auditTask,
    };
  });

  if (outcome.body) return res.status(outcome.status).json(outcome.body);
  const backupRouting = outcome.routeTrafficAway
    ? findOperationalBackups(await getListing(outcome.listing.id), await availableListings(), 5.0)
    : null;
  res.status(201).json({
    report: outcome.report,
    listing: outcome.listing,
    backupRouting,
    needsFieldVerification: outcome.needsFieldVerification,
    auditTask: outcome.auditTask,
  });
}));
