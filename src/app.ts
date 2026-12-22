import express, { type Application } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";

import { env } from "./config/env";
import { errorHandler } from "./middlewares/error.middleware";
import { createRateLimit } from "./middlewares/rate-limit.middleware";
import { adminRouter } from "./modules/admin/admin.routes";
import { authRouter } from "./modules/auth/auth.routes";
import { chatRouter } from "./modules/chat/chat.routes";
import { contentRouter } from "./modules/content/content.routes";
import { donationRouter } from "./modules/donations/donation.routes";
import { donorsRouter } from "./modules/donors/donors.routes";
import { fundsRouter } from "./modules/funds/funds.routes";
import { healthRouter } from "./modules/health/health.routes";
import { statsRouter } from "./modules/stats/stats.routes";
import { uploadRouter } from "./modules/upload/upload.routes";

export function createApp(): Application {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: [env.FRONTEND_URL],
      credentials: true,
      exposedHeaders: ["set-auth-token", "set-auth-jwt"],
    }),
  );
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

  // BetterAuth must receive the raw request before express.json().
  // Use dynamic import so CJS builds on Vercel can load BetterAuth's ESM node entry.
  let authHandlerPromise: Promise<
    (req: express.Request, res: express.Response) => Promise<void> | void
  > | null = null;
  const getAuthHandler = async () => {
    if (!authHandlerPromise) {
      authHandlerPromise = (async () => {
        const [{ toNodeHandler }, { getAuth }] = await Promise.all([
          import("better-auth/node"),
          import("./lib/auth.js"),
        ]);
        const auth = await getAuth();
        return toNodeHandler(auth.handler) as unknown as (
          req: express.Request,
          res: express.Response,
        ) => Promise<void> | void;
      })().catch((error: unknown) => {
        authHandlerPromise = null;
        throw error;
      });
    }
    return authHandlerPromise;
  };

  app.use(
    "/api/auth",
    createRateLimit({
      windowMs: 15 * 60 * 1000,
      max: 60,
      message: "Too many authentication attempts. Please try again later.",
    }),
    (req, res, next) => {
      void getAuthHandler()
        .then((handler) => handler(req, res))
        .catch(next);
    },
  );

  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use("/api/health", healthRouter);
  app.use(
    "/api/chat",
    createRateLimit({
      windowMs: 10 * 60 * 1000,
      max: 20,
      message: "Too many chat requests. Please wait a moment and try again.",
    }),
    chatRouter,
  );
  app.use("/api/funds", fundsRouter);
  app.use(
    "/api/donors",
    createRateLimit({
      windowMs: 5 * 60 * 1000,
      max: 60,
      message: "Too many search requests. Please slow down.",
    }),
    donorsRouter,
  );
  app.use("/api/donation-requests", donationRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/stats", statsRouter);
  app.use(
    "/api/upload",
    createRateLimit({
      windowMs: 15 * 60 * 1000,
      max: 20,
      message: "Too many uploads. Please try again later.",
    }),
    uploadRouter,
  );
  app.use("/api", contentRouter);
  app.use("/api", authRouter);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: "Route not found" });
  });
  app.use(errorHandler);

  return app;
}
