import { Router } from "express";

import { db } from "../../config/mongo";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  try {
    await db.command({ ping: 1 });
    res.status(200).json({
      success: true,
      message: "OneDrop API is running",
      database: "connected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      message: "Database unavailable",
      database: "disconnected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  }
});
