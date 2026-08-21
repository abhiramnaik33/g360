import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";

// Single shared client. Next.js dev hot-reloads modules, so we cache the client
// on globalThis to avoid exhausting connections.
//
// PostgreSQL migration: replace the adapter with
//   new PrismaPg({ connectionString: process.env.DATABASE_URL })
// from `@prisma/adapter-pg`. Nothing else in the app changes.
const createClient = () =>
  new PrismaClient({
    adapter: new PrismaBetterSqlite3({
      url: process.env.DATABASE_URL ?? "file:./dev.db",
    }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

const globalForPrisma = globalThis as unknown as {
  prisma?: ReturnType<typeof createClient>;
};

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
