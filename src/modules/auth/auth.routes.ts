import { Router } from "express";

import { requireAuth } from "./auth.middleware";
import { updateProfile, updateProfileSchema } from "./auth.service";

export const authRouter = Router();

authRouter.get("/me", requireAuth, (req, res) => {
  res.status(200).json({ success: true, data: req.user });
});

authRouter.patch("/me", requireAuth, async (req, res, next) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile data",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const user = await updateProfile(req.user!.id, parsed.data);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    return res.status(200).json({ success: true, data: user });
  } catch (error) {
    return next(error);
  }
});
