import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { env } from "../../config/env";
import { funds, type FundDoc } from "../../config/collections";
import { requireAuth } from "../auth/auth.middleware";

export const fundsRouter = Router();

const initSchema = z.object({ amount: z.number().positive().min(10) });
const validateSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
  session_id: z.string().optional(),
});

const ipnSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
  status: z.string().optional(),
});

function toDTO(doc: FundDoc) {
  return {
    id: doc._id.toString(),
    userName: doc.userName,
    amount: doc.amount,
    date: doc.date.toISOString(),
    paymentStatus: doc.paymentStatus,
    transactionId: doc.transactionId,
  };
}

type PaymentGateway = "stripe" | "sslcommerz" | "mock";

function resolveGateway(): PaymentGateway {
  const pref = env.PAYMENT_GATEWAY;
  const hasStripe = Boolean(env.STRIPE_SECRET_KEY);
  const hasSsl = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);

  if (pref === "stripe") return hasStripe ? "stripe" : "mock";
  if (pref === "sslcommerz") return hasSsl ? "sslcommerz" : "mock";
  // auto: prefer Stripe when configured (current alternative), then SSLCommerz, then mock
  if (hasStripe) return "stripe";
  if (hasSsl) return "sslcommerz";
  return "mock";
}

async function createStripeCheckout(args: {
  tranId: string;
  amount: number;
  customerName: string;
  customerEmail: string;
}): Promise<string> {
  const successUrl = `${env.FRONTEND_URL}/payment/success?tran_id=${encodeURIComponent(args.tranId)}&session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${env.FRONTEND_URL}/payment/fail?tran_id=${encodeURIComponent(args.tranId)}`;

  const body = new URLSearchParams();
  body.set("mode", "payment");
  body.set("success_url", successUrl);
  body.set("cancel_url", cancelUrl);
  body.set("client_reference_id", args.tranId);
  body.set("customer_email", args.customerEmail);
  body.set("metadata[tran_id]", args.tranId);
  body.set("metadata[customer_name]", args.customerName);
  body.set("line_items[0][quantity]", "1");
  body.set("line_items[0][price_data][currency]", "bdt");
  body.set("line_items[0][price_data][unit_amount]", String(Math.round(args.amount * 100)));
  body.set("line_items[0][price_data][product_data][name]", "OneDrop support contribution");
  body.set(
    "line_items[0][price_data][product_data][description]",
    "Voluntary contribution to support the OneDrop blood donation network",
  );

  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  const payload = (await response.json()) as {
    url?: string;
    error?: { message?: string };
  };

  if (!response.ok || !payload.url) {
    throw new Error(payload.error?.message ?? "Stripe checkout session could not be created");
  }

  return payload.url;
}

async function verifyStripeSession(sessionId: string, tranId: string): Promise<boolean> {
  const response = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
    {
      headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
    },
  );
  const payload = (await response.json()) as {
    payment_status?: string;
    status?: string;
    metadata?: { tran_id?: string };
    client_reference_id?: string;
  };

  if (!response.ok) return false;
  const matchesTran =
    payload.metadata?.tran_id === tranId || payload.client_reference_id === tranId;
  return payload.payment_status === "paid" && matchesTran;
}

fundsRouter.get("/", async (_req, res) => {
  const docs = await funds().find({}).sort({ date: -1 }).toArray();
  return res.status(200).json({ success: true, data: docs.map(toDTO) });
});

fundsRouter.post("/init", requireAuth, async (req, res) => {
  const parsed = initSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid amount" });
  }

  const tranId = `OD-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const gateway = resolveGateway();
  const fund: FundDoc = {
    _id: new ObjectId(),
    userId: req.user!.id,
    userName: req.user!.name,
    amount: parsed.data.amount,
    currency: "BDT",
    date: new Date(),
    transactionId: tranId,
    paymentStatus: "pending",
    gateway,
    createdAt: new Date(),
  };
  await funds().insertOne(fund);

  if (gateway === "mock") {
    return res.status(200).json({
      success: true,
      data: {
        url: `${env.FRONTEND_URL}/payment/success?tran_id=${tranId}&mock=true`,
        transactionId: tranId,
        mocked: true,
        gateway: "mock",
      },
    });
  }

  if (gateway === "stripe") {
    try {
      const url = await createStripeCheckout({
        tranId,
        amount: parsed.data.amount,
        customerName: req.user!.name,
        customerEmail: req.user!.email,
      });
      return res.status(200).json({
        success: true,
        data: { url, transactionId: tranId, mocked: false, gateway: "stripe" },
      });
    } catch (error) {
      await funds().updateOne(
        { transactionId: tranId },
        { $set: { paymentStatus: "failed" } },
      );
      return res.status(502).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Stripe payment session could not be created",
      });
    }
  }

  const base = env.SSLCOMMERZ_IS_SANDBOX
    ? "https://sandbox.sslcommerz.com"
    : "https://securepay.sslcommerz.com";
  const body = new URLSearchParams({
    store_id: env.SSLCOMMERZ_STORE_ID,
    store_passwd: env.SSLCOMMERZ_STORE_PASSWORD,
    total_amount: String(parsed.data.amount),
    currency: "BDT",
    tran_id: tranId,
    success_url: `${env.FRONTEND_URL}/payment/success?tran_id=${tranId}`,
    fail_url: `${env.FRONTEND_URL}/payment/fail?tran_id=${tranId}`,
    cancel_url: `${env.FRONTEND_URL}/payment/fail?tran_id=${tranId}`,
    ipn_url: `${env.BETTER_AUTH_URL}/api/funds/ipn`,
    cus_name: req.user!.name,
    cus_email: req.user!.email,
    cus_add1: req.user!.district,
    cus_city: req.user!.district,
    cus_country: "Bangladesh",
    shipping_method: "NO",
    product_name: "Blood donation support fund",
    product_category: "Charity",
    product_profile: "general",
  });

  const response = await fetch(`${base}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    status?: string;
    GatewayPageURL?: string;
    failedreason?: string;
  };

  if (payload.status !== "SUCCESS" || !payload.GatewayPageURL) {
    return res.status(502).json({
      success: false,
      message: payload.failedreason ?? "Payment session could not be created",
    });
  }

  return res.status(200).json({
    success: true,
    data: { url: payload.GatewayPageURL, transactionId: tranId, mocked: false, gateway: "sslcommerz" },
  });
});

fundsRouter.post("/ipn", async (req, res) => {
  const parsed = ipnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid IPN payload" });
  }

  const existing = await funds().findOne({ transactionId: parsed.data.tran_id });
  if (!existing) return res.status(404).json({ success: false, message: "Transaction not found" });

  const hasSslKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  const failedStatus = ["FAILED", "CANCELED", "CANCELLED"].includes(
    (parsed.data.status ?? "").toUpperCase(),
  );
  let valid = !hasSslKeys && !failedStatus;

  if (existing.gateway === "stripe") {
    // Stripe payments are confirmed via /validate (session retrieval). Webhook signing
    // would require raw-body handling; treat IPN as a no-op for Stripe.
    return res.status(200).json({
      success: true,
      data: { transactionId: existing.transactionId, paymentStatus: existing.paymentStatus },
    });
  }

  if (hasSslKeys && parsed.data.val_id) {
    const base = env.SSLCOMMERZ_IS_SANDBOX
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com";
    const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(parsed.data.val_id)}&store_id=${env.SSLCOMMERZ_STORE_ID}&store_passwd=${env.SSLCOMMERZ_STORE_PASSWORD}&format=json`;
    const response = await fetch(url);
    const payload = (await response.json()) as { status?: string };
    valid = payload.status === "VALID" || payload.status === "VALIDATED";
  }

  const result = await funds().findOneAndUpdate(
    { transactionId: parsed.data.tran_id },
    { $set: { paymentStatus: valid ? "success" : "failed" } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: FundDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "Transaction not found" });

  return res.status(200).json({
    success: true,
    data: { transactionId: doc.transactionId, paymentStatus: doc.paymentStatus },
  });
});

fundsRouter.post("/validate", async (req, res) => {
  const parsed = validateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid payment data" });
  }

  const existing = await funds().findOne({ transactionId: parsed.data.tran_id });
  if (!existing) return res.status(404).json({ success: false, message: "Transaction not found" });

  let valid = false;

  if (existing.gateway === "stripe") {
    if (!parsed.data.session_id) {
      return res.status(400).json({
        success: false,
        message: "Missing Stripe session reference",
      });
    }
    valid = await verifyStripeSession(parsed.data.session_id, parsed.data.tran_id);
  } else if (existing.gateway === "sslcommerz") {
    const hasSslKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
    valid = !hasSslKeys;
    if (hasSslKeys && parsed.data.val_id) {
      const base = env.SSLCOMMERZ_IS_SANDBOX
        ? "https://sandbox.sslcommerz.com"
        : "https://securepay.sslcommerz.com";
      const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(parsed.data.val_id)}&store_id=${env.SSLCOMMERZ_STORE_ID}&store_passwd=${env.SSLCOMMERZ_STORE_PASSWORD}&format=json`;
      const response = await fetch(url);
      const payload = (await response.json()) as { status?: string };
      valid = payload.status === "VALID" || payload.status === "VALIDATED";
    }
  } else {
    // mock gateway (no real keys configured)
    valid = true;
  }

  const result = await funds().findOneAndUpdate(
    { transactionId: parsed.data.tran_id },
    { $set: { paymentStatus: valid ? "success" : "failed" } },
    { returnDocument: "after" },
  );
  const doc = (result as { value?: FundDoc | null })?.value ?? result;
  if (!doc) return res.status(404).json({ success: false, message: "Transaction not found" });

  return res.status(200).json({
    success: valid,
    data: toDTO(doc as FundDoc),
    message: valid ? "Payment confirmed" : "Payment could not be verified",
  });
});

