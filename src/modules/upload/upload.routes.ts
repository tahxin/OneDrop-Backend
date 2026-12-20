import { Router } from "express";
import { z } from "zod";

import { env } from "../../config/env";

export const uploadRouter = Router();

const schema = z.object({ image: z.string().min(10) });

uploadRouter.post("/avatar", async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Image is required" });
  }

  if (!env.IMAGEBB_API_KEY) {
    const seed = req.user?.name ?? "OneDrop";
    const fallback = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}`;
    return res.status(200).json({
      success: true,
      data: { url: fallback },
      message: "ImageBB key not configured; using fallback avatar",
    });
  }

  const base64 = parsed.data.image.replace(/^data:image\/[a-z]+;base64,/i, "");
  const body = new URLSearchParams({ key: env.IMAGEBB_API_KEY, image: base64 });

  const response = await fetch("https://api.imgbb.com/1/upload", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    success?: boolean;
    data?: { url?: string };
    error?: { message?: string };
  };

  if (!payload.success || !payload.data?.url) {
    const seed = req.user?.name ?? "OneDrop";
    const fallback = `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(seed)}`;
    return res.status(200).json({
      success: true,
      data: { url: fallback },
      message: payload.error?.message ?? "Image upload unavailable; using fallback avatar",
    });
  }

  return res.status(200).json({ success: true, data: { url: payload.data.url } });
});
