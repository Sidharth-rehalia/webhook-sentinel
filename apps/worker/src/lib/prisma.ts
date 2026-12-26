import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __workerPrisma__: PrismaClient | undefined;
}

/**
 * Uses the shared Prisma Client generated from apps/api/prisma/schema.prisma
 * and hoisted to the monorepo root node_modules.
 */
export const prisma =
  globalThis.__workerPrisma__ ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__workerPrisma__ = prisma;
}
