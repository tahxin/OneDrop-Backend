import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required").optional(),
  BETTER_AUTH_SECRET: z.string().min(1).optional(),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:5000"),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Environment validation failed");
}

export const env = {
  ...parsed.data,
  MONGODB_URI: process.env.MONGODB_URI ?? "",
  MONGODB_DB_NAME: process.env.MONGODB_DB_NAME ?? "onedrop",
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? "",
  IMAGEBB_API_KEY: process.env.IMAGEBB_API_KEY ?? "",
  SSLCOMMERZ_STORE_ID: process.env.SSLCOMMERZ_STORE_ID ?? "",
  SSLCOMMERZ_STORE_PASSWORD: process.env.SSLCOMMERZ_STORE_PASSWORD ?? "",
  SSLCOMMERZ_IS_SANDBOX: process.env.SSLCOMMERZ_IS_SANDBOX !== "false",
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY ?? "",
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  // "stripe" | "sslcommerz" | "auto" (default: prefer stripe when configured, else sslcommerz, else mock)
  PAYMENT_GATEWAY: (process.env.PAYMENT_GATEWAY ?? "auto").toLowerCase(),
  LLM_API_KEY: process.env.LLM_API_KEY ?? "",
  LLM_MODEL: process.env.LLM_MODEL ?? "gpt-4o-mini",
  ADMIN_EMAIL: process.env.ADMIN_EMAIL ?? "",
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? "",
};
