import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Device-only builds generate the client without connecting to a database.
  datasource: { url: process.env.DIRECT_URL ?? "" },
});
