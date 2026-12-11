import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { TITLE_FIELDS, titleData } from "@/lib/titlecase";

/** Elle girilen ad/adres vb. her yazımda "Baş Harfi Büyük" olur (Serkan 2026-12-11). */
function withTitleCase(base: PrismaClient) {
  const hook = (fields: readonly string[]) => ({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async $allOperations({ operation, args, query }: { operation: string; args: any; query: (a: any) => Promise<unknown> }) {
      if (["create", "update", "updateMany", "createMany", "upsert", "updateManyAndReturn", "createManyAndReturn"].includes(operation) && args) {
        if (operation === "upsert") args = { ...args, create: titleData(args.create, fields), update: titleData(args.update, fields) };
        else if (Array.isArray(args.data)) args = { ...args, data: args.data.map((d: unknown) => titleData(d, fields)) };
        else if (args.data) args = { ...args, data: titleData(args.data, fields) };
      }
      return query(args);
    },
  });
  return base.$extends({
    query: {
      member: hook(TITLE_FIELDS.member),
      user: hook(TITLE_FIELDS.user),
      coach: hook(TITLE_FIELDS.coach),
      payment: hook(TITLE_FIELDS.payment),
    },
  }) as unknown as PrismaClient;
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return withTitleCase(new PrismaClient({ adapter }));
}

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
