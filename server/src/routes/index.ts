import { Router } from "express";
import assistant from "./assistant.js";
import integrations from "./integrations.js";
import auth from "./auth.js";
import publicRoutes from "./public.js";
import command from "./command.js";
import pandals from "./pandals.js";
import applications from "./applications.js";
import complaints from "./complaints.js";
import inspections from "./inspections.js";
import immersion from "./immersion.js";
import traffic from "./traffic.js";
import field from "./field.js";
import organiser from "./organiser.js";
import admin from "./admin.js";

/**
 * The whole API surface, in one place.
 *
 * Anything under /public is reachable without a session; everything else is
 * gated by a capability inside its own router, so a missing check is visible in
 * the route file rather than hidden in a middleware chain.
 */
const router = Router();

router.get("/health", (_req, res) => {
  res.json({ ok: true, data: { status: "up", time: new Date().toISOString() } });
});

router.use("/auth", auth);
router.use("/assistant", assistant);
router.use("/integrations", integrations);
router.use("/public", publicRoutes);
router.use("/command", command);
router.use("/pandals", pandals);
router.use("/applications", applications);
router.use("/complaints", complaints);
router.use("/inspections", inspections);
router.use("/immersion", immersion);
router.use("/traffic", traffic);
router.use("/field", field);
router.use("/organiser", organiser);
router.use("/admin", admin);

export default router;
