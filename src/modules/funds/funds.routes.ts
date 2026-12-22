import { Router } from "express";
import { ObjectId } from "mongodb";
import { z } from "zod";

import { env } from "../../config/env";
import { funds, type FundDoc } from "../../config/collections";
import { requireAuth } from "../auth/auth.middleware";

export const fundsRouter = Router();

const initSchema = z.object({
  amount: z.number().int().min(10).max(100000),
});
const validateSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
  session_id: z.string().optional(),
  mock: z.boolean().optional(),
});

const ipnSchema = z.object({
  tran_id: z.string().min(1),
  val_id: z.string().optional(),
  status: z.string().optional(),
});

function toPublicDTO(doc: FundDoc) {
  return {
    id: doc._id.toString(),
    userName: doc.userName,
    amount: doc.amount,
    date: doc.date.toISOString(),
    paymentStatus: doc.paymentStatus,
  };
}

function toOwnerDTO(doc: FundDoc) {
  return {
    ...toPublicDTO(doc),
    transactionId: doc.transactionId,
  };
}

type PaymentGateway = "stripe" | "sslcommerz" | "mock";
type VerificationResult = "valid" | "invalid" | "error";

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

async function fetchWithTimeout(input: string | URL, init: RequestInit, timeoutMs = 10000) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) });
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

  const response = await fetchWithTimeout("https://api.stripe.com/v1/checkout/sessions", {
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

async function verifyStripeSession(sessionId: string, tranId: string): Promise<VerificationResult> {
  try {
    const response = await fetchWithTimeout(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
      },
    );
    const payload = (await response.json().catch(() => null)) as {
      payment_status?: string;
      status?: string;
      metadata?: { tran_id?: string };
      client_reference_id?: string;
    } | null;

    if (!response.ok || !payload) return "error";
    const matchesTran =
      payload.metadata?.tran_id === tranId || payload.client_reference_id === tranId;
    if (payload.payment_status === "paid" && matchesTran) return "valid";
    if (payload.payment_status === "unpaid" || payload.status === "expired") return "invalid";
    return "error";
  } catch {
    return "error";
  }
}

function interpretSslStatus(payload: { status?: string; tran_id?: string } | null, tranId: string): VerificationResult {
  if (!payload) return "error";

  const matchesTran = payload.tran_id === tranId;
  const status = (payload.status ?? "").toUpperCase();
  const validStatus = status === "VALID" || status === "VALIDATED";
  if (validStatus && matchesTran) return "valid";

  const failedStatus = ["FAILED", "CANCELLED", "CANCELED", "UNATTEMPTED", "EXPIRED"].includes(status);
  if (failedStatus && matchesTran) return "invalid";

  // Unknown or mismatched status: treat as temporary error so pending records can be retried.
  return "error";
}

async function verifySslcommerzTransaction(
  valId: string,
  tranId: string,
): Promise<VerificationResult> {
  const hasSslKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  if (!hasSslKeys) return "error";

  try {
    const base = env.SSLCOMMERZ_IS_SANDBOX
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com";
    const url = `${base}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(env.SSLCOMMERZ_STORE_ID)}&store_passwd=${encodeURIComponent(env.SSLCOMMERZ_STORE_PASSWORD)}&format=json`;
    const response = await fetchWithTimeout(url, { method: "GET" });
    const payload = (await response.json().catch(() => null)) as {
      status?: string;
      tran_id?: string;
    } | null;

    if (!response.ok) return "error";
    return interpretSslStatus(payload, tranId);
  } catch {
    return "error";
  }
}

async function verifySslcommerzByTranId(tranId: string): Promise<VerificationResult> {
  const hasSslKeys = Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
  if (!hasSslKeys) return "error";

  try {
    const base = env.SSLCOMMERZ_IS_SANDBOX
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com";
    const url = `${base}/validator/api/merchantTransIDvalidationAPI.php?tran_id=${encodeURIComponent(tranId)}&store_id=${encodeURIComponent(env.SSLCOMMERZ_STORE_ID)}&store_passwd=${encodeURIComponent(env.SSLCOMMERZ_STORE_PASSWORD)}&format=json`;
    const response = await fetchWithTimeout(url, { method: "GET" });
    const payload = (await response.json().catch(() => null)) as {
      element?: Array<{ status?: string; tran_id?: string; val_id?: string }>;
    } | null;

    if (!response.ok || !payload?.element?.length) return "error";

    // Prefer a record that matches tran_id and is VALID/VALIDATED.
    const match = payload.element.find((item) => item.tran_id === tranId) ?? payload.element[0];
    return interpretSslStatus(match ?? null, tranId);
  } catch {
    return "error";
  }
}

async function applyFundVerification(
  tranId: string,
  verification: VerificationResult,
): Promise<FundDoc | null> {
  if (verification === "error") {
    return funds().findOne({ transactionId: tranId });
  }

  const result = await funds().findOneAndUpdate(
    { transactionId: tranId, paymentStatus: "pending" },
    { $set: { paymentStatus: verification === "valid" ? "success" : "failed" } },
    { returnDocument: "after" },
  );

  const doc = (result as { value?: FundDoc | null })?.value ?? result;
  if (doc) return doc as FundDoc;

  // Another request (IPN/validate) may have updated the record first.
  return funds().findOne({ transactionId: tranId });
}

fundsRouter.get("/", async (_req, res) => {
  const docs = await funds()
    .find({ paymentStatus: "success" })
    .sort({ date: -1 })
    .limit(100)
    .toArray();
  return res.status(200).json({ success: true, data: docs.map(toPublicDTO) });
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

  try {
    const response = await fetchWithTimeout(`${base}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const payload = (await response.json().catch(() => null)) as {
      status?: string;
      GatewayPageURL?: string;
      failedreason?: string;
    } | null;

    if (!response.ok || !payload || payload.status !== "SUCCESS" || !payload.GatewayPageURL) {
      await funds().updateOne({ transactionId: tranId }, { $set: { paymentStatus: "failed" } });
      return res.status(502).json({
        success: false,
        message: payload?.failedreason ?? "Payment session could not be created",
      });
    }

    return res.status(200).json({
      success: true,
      data: { url: payload.GatewayPageURL, transactionId: tranId, mocked: false, gateway: "sslcommerz" },
    });
  } catch (error) {
    await funds().updateOne({ transactionId: tranId }, { $set: { paymentStatus: "failed" } });
    return res.status(502).json({
      success: false,
      message: error instanceof Error ? error.message : "Payment session could not be created",
    });
  }
});

fundsRouter.post("/ipn", async (req, res) => {
  const parsed = ipnSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid IPN payload" });
  }

  const existing = await funds().findOne({ transactionId: parsed.data.tran_id });
  if (!existing) return res.status(404).json({ success: false, message: "Transaction not found" });
  if (existing.paymentStatus === "success") {
    return res.status(200).json({
      success: true,
      data: { transactionId: existing.transactionId, paymentStatus: existing.paymentStatus },
    });
  }

  const failedStatus = ["FAILED", "CANCELED", "CANCELLED"].includes(
    (parsed.data.status ?? "").toUpperCase(),
  );

  if (existing.gateway === "stripe") {
    // Stripe payments are confirmed via /validate (session retrieval).
    // A real webhook would require raw-body signature verification.
    return res.status(200).json({
      success: true,
      data: { transactionId: existing.transactionId, paymentStatus: existing.paymentStatus },
    });
  }

  if (existing.gateway !== "sslcommerz") {
    return res.status(400).json({ success: false, message: "Unsupported payment verification" });
  }

  let verification: VerificationResult = "error";
  if (parsed.data.val_id) {
    verification = await verifySslcommerzTransaction(parsed.data.val_id, parsed.data.tran_id);
  } else if (failedStatus) {
    verification = "invalid";
  } else {
    verification = await verifySslcommerzByTranId(parsed.data.tran_id);
  }

  if (verification === "error") {
    return res.status(502).json({
      success: false,
      message: "Payment verification is temporarily unavailable. Please try again.",
      data: { transactionId: existing.transactionId, paymentStatus: existing.paymentStatus },
    });
  }

  const doc = await applyFundVerification(parsed.data.tran_id, verification);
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

  if (existing.paymentStatus === "success") {
    return res.status(200).json({
      success: true,
      data: toOwnerDTO(existing),
      message: "Payment already confirmed",
    });
  }
  if (existing.paymentStatus !== "pending") {
    return res.status(409).json({
      success: false,
      data: toOwnerDTO(existing),
      message: "Payment cannot be re-verified",
    });
  }

  let verification: VerificationResult = "invalid";

  if (existing.gateway === "stripe") {
    if (!parsed.data.session_id) {
      return res.status(400).json({
        success: false,
        message: "Missing Stripe session reference",
      });
    }
    verification = await verifyStripeSession(parsed.data.session_id, parsed.data.tran_id);
  } else if (existing.gateway === "sslcommerz") {
    if (parsed.data.val_id) {
      verification = await verifySslcommerzTransaction(parsed.data.val_id, parsed.data.tran_id);
    } else {
      verification = await verifySslcommerzByTranId(parsed.data.tran_id);
    }
  } else {
    // Mock gateway is a development fallback. Only confirm pending mock records.
    verification = existing.gateway === "mock" ? "valid" : "invalid";
  }

  if (verification === "error") {
    return res.status(502).json({
      success: false,
      data: toOwnerDTO(existing),
      message: "Payment verification is temporarily unavailable. Please try again.",
    });
  }

  const doc = await applyFundVerification(parsed.data.tran_id, verification);
  if (!doc) return res.status(404).json({ success: false, message: "Transaction not found" });

  if (doc.paymentStatus === "success") {
    return res.status(200).json({
      success: true,
      data: toOwnerDTO(doc),
      message: "Payment confirmed",
    });
  }

  if (doc.paymentStatus === "pending") {
    return res.status(502).json({
      success: false,
      data: toOwnerDTO(doc),
      message: "Payment verification is temporarily unavailable. Please try again.",
    });
  }

  return res.status(409).json({
    success: false,
    data: toOwnerDTO(doc),
    message: "Payment could not be verified",
  });
});
