import "dotenv/config";
import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads the connection URL from schema.prisma; the CLI takes
// it from here, while the application supplies a driver adapter at runtime
// (see src/lib/db.ts).
//
// PostgreSQL migration: change the datasource provider in schema.prisma to
// "postgresql", point DATABASE_URL at the instance, and swap the adapter in
// src/lib/db.ts for `@prisma/adapter-pg`. No model changes are required.
export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  datasource: {
    url: process.env.DATABASE_URL ?? "file:./dev.db",
  },
  migrations: {
    path: path.join("prisma", "migrations"),
    seed: "tsx prisma/seed.ts",
  },
});
