import { betterAuth } from "better-auth";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { APIError } from "better-auth/api";
import { bearer, jwt } from "better-auth/plugins";

import { env } from "../config/env";
import { userIdFilter, users } from "../config/collections";
import { db, mongoClient } from "../config/mongo";

const authSecret =
  env.BETTER_AUTH_SECRET || (env.NODE_ENV === "production" ? "" : "dev-only-secret-change-me");

if (!authSecret) {
  throw new Error("BETTER_AUTH_SECRET is required");
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: [env.FRONTEND_URL],
  secret: authSecret,
  database: mongodbAdapter(db, { client: mongoClient }),
  advanced: {
    database: {
      joins: true,
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  user: {
    additionalFields: {
      bloodGroup: { type: "string", required: true, defaultValue: "O+" },
      district: { type: "string", required: true, defaultValue: "Dhaka" },
      upazila: { type: "string", required: true, defaultValue: "Dhaka Sadar" },
      role: {
        type: ["donor", "volunteer", "admin"],
        required: false,
        defaultValue: "donor",
        input: false,
      },
      status: {
        type: ["active", "blocked"],
        required: false,
        defaultValue: "active",
        input: false,
      },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const userId = String((session as { userId?: unknown }).userId ?? "");
          if (!userId) return;
          const doc = await users().findOne(userIdFilter(userId), { projection: { status: 1 } });
          if ((doc as { status?: string } | null)?.status === "blocked") {
            throw new APIError("FORBIDDEN", { message: "Your account has been blocked" });
          }
        },
      },
    },
  },
  plugins: [
    bearer(),
    jwt({
      jwt: {
        issuer: env.BETTER_AUTH_URL,
        audience: env.BETTER_AUTH_URL,
        expirationTime: "7d",
        definePayload: ({ user }) => ({
          id: user.id,
          email: user.email,
          role: (user as { role?: string }).role ?? "donor",
        }),
      },
    }),
  ],
});
