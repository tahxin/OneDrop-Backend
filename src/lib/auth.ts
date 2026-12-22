import { env } from "../config/env";
import { userIdFilter, users } from "../config/collections";
import { db, mongoClient } from "../config/mongo";

const authSecret =
  env.BETTER_AUTH_SECRET || (env.NODE_ENV === "production" ? "" : "dev-only-secret-change-me");

if (!authSecret) {
  throw new Error("BETTER_AUTH_SECRET is required");
}

async function createAuth() {
  const [{ betterAuth }, { mongodbAdapter }, { APIError }, { bearer, jwt }] = await Promise.all([
    import("better-auth"),
    import("@better-auth/mongo-adapter"),
    import("better-auth/api"),
    import("better-auth/plugins"),
  ]);

  return betterAuth({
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
}

let authPromise: ReturnType<typeof createAuth> | null = null;

export function getAuth() {
  if (!authPromise) {
    authPromise = createAuth().catch((error: unknown) => {
      authPromise = null;
      throw error;
    });
  }
  return authPromise;
}
