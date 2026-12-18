import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Blood Donation API is running",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});
