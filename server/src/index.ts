import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { connectDb } from "./models/index.js";
import { attachUser } from "./middleware/auth.js";
import { errorHandler, notFound } from "./middleware/error.js";
import routes from "./routes/index.js";

/**
 * G-PANDAL 360 API — Express + MongoDB.
 *
 * The React client runs on its own origin, so CORS is allow-listed and the
 * session cookie travels with `credentials: "include"`. Everything the browser
 * needs is under /api; uploaded evidence is served from /uploads.
 */

const app = express();

const origins = (process.env.CLIENT_ORIGIN ?? "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.set("trust proxy", 1);

app.use(
  helmet({
    // Evidence photographs are served to a client on another origin.
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false,
  }),
);
app.use(cors({ origin: origins, credentials: true }));
// Data-URL uploads travel inside the JSON body, so the limit is generous.
app.use(express.json({ limit: "12mb" }));
app.use(cookieParser());
app.use(attachUser);

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
app.use("/api", routes);

// In production the API also serves the built React client. One origin means
// the session cookie stays same-site (see cookieOptions in lib/auth.ts), so no
// cross-site cookie relaxation and no CORS round-trip is needed. In dev the
// directory is absent and Vite proxies /api instead, so this block is skipped.
const clientDist = process.env.CLIENT_DIST
  ? path.resolve(process.env.CLIENT_DIST)
  : path.join(process.cwd(), "..", "client", "dist");

if (fs.existsSync(path.join(clientDist, "index.html"))) {
  app.use(express.static(clientDist));
  // React Router owns these paths, so anything that is not an API or upload
  // route falls back to the shell. Express 5 no longer accepts "*" as a path
  // pattern, hence the regex.
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
  console.log(`[api] serving client from ${clientDist}`);
}

app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT ?? 4000);
const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/g360";

async function start() {
  await connectDb(uri);
  console.log(`[db] connected to ${uri.replace(/\/\/[^@]*@/, "//***@")}`);
  app.listen(port, () => {
    console.log(`[api] G-PANDAL 360 listening on http://localhost:${port}`);
    console.log(`[api] allowing origin(s): ${origins.join(", ")}`);
  });
}

start().catch((error) => {
  console.error("[api] failed to start", error);
  process.exit(1);
});

export default app;
