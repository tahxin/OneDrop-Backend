import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";

import { env } from "../../config/env";
import { userIdFilter, users } from "../../config/collections";
import type { AuthUser, Role } from "./auth.types";

const JWKS = createRemoteJWKSet(new URL(`${env.BETTER_AUTH_URL}/api/auth/jwks`));

type TokenPayload = {
  sub?: string;
  id?: string;
  email?: string;
  role?: string;
};

function unauthorized(res: Response, message = "Authentication required") {
  return res.status(401).json({ success: false, message });
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) {
      return unauthorized(res);
    }

    const token = header.slice(7).trim();
    if (!token) {
      return unauthorized(res);
    }

    const { payload } = await jwtVerify<TokenPayload>(token, JWKS, {
      issuer: env.BETTER_AUTH_URL,
      audience: env.BETTER_AUTH_URL,
    });

    const userId = payload.sub ?? payload.id;
    if (!userId) {
      return unauthorized(res, "Invalid token payload");
    }

    const userDoc = await users().findOne(userIdFilter(userId));
    if (!userDoc) {
      return unauthorized(res, "User no longer exists");
    }

    if (userDoc.status === "blocked") {
      return res.status(403).json({
        success: false,
        message: "Your account has been blocked",
      });
    }

    const user: AuthUser = {
      id: String(userDoc._id),
      name: String(userDoc.name ?? ""),
      email: String(userDoc.email ?? ""),
      avatar: String(userDoc.image ?? userDoc.avatar ?? ""),
      bloodGroup: String(userDoc.bloodGroup ?? "O+"),
      district: String(userDoc.district ?? ""),
      upazila: String(userDoc.upazila ?? ""),
      role: (userDoc.role ?? "donor") as Role,
      status: userDoc.status === "blocked" ? "blocked" : "active",
    };

    req.user = user;
    return next();
  } catch (error) {
    return unauthorized(res, "Invalid or expired token");
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return unauthorized(res);
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action",
      });
    }
    return next();
  };
}
