import type { NextFunction, Request, Response } from "express";

import { env } from "../config/env";

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  console.error(error);

  const status =
    typeof (error as { status?: unknown })?.status === "number" &&
    (error as { status: number }).status >= 400 &&
    (error as { status: number }).status < 500
      ? (error as { status: number }).status
      : 500;

  const message =
    env.NODE_ENV === "production"
      ? status === 500
        ? "Internal server error"
        : error instanceof Error
          ? error.message
          : "Request failed"
      : error instanceof Error
        ? error.message
        : "Internal server error";

  res.status(status).json({ success: false, message });
}
