"use strict";
const express = require("express");
const cors = require("cors");
const path = require("path");
const sqlite3 = require("better-sqlite3");
const Stripe = require("stripe");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3004;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "data", "checkout.db");
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-me";

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Database ───

const fs = require("fs");
const dir = path.dirname(DB_PATH);
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
const db = new sqlite3(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    method TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    customer_email TEXT,
    customer_name TEXT,
    product_name TEXT,
    product_id TEXT,
    order_id TEXT,
    payment_intent_id TEXT,
    payment_details TEXT DEFAULT '{}',
    success_url TEXT,
    cancel_url TEXT,
    webhook_url TEXT,
    metadata TEXT DEFAULT '{}',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  )
`);

// ─── Helpers ───

function adminAuth(req) {
  const header = req.headers["authorization"] || "";
  const queryKey = req.query.admin_key || "";
  return header === `Bearer ${ADMIN_PASSWORD}` || queryKey === ADMIN_PASSWORD;
}

function requireAdmin(req, res, next) {
  if (!adminAuth(req)) return res.status(403).json({ error: "Forbidden" });
  next();
}

function createTransaction(fields) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO transactions (id, amount, currency, method, status, customer_email, customer_name, product_name, product_id, order_id, payment_intent_id, payment_details, success_url, cancel_url, webhook_url, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    id, fields.amount || 0, fields.currency || "USD", fields.method || "", fields.status || "pending",
    fields.customer_email || "", fields.customer_name || "", fields.product_name || "", fields.product_id || "",
    fields.order_id || "", fields.payment_intent_id || "", JSON.stringify(fields.payment_details || {}),
    fields.success_url || "", fields.cancel_url || "", fields.webhook_url || "", JSON.stringify(fields.metadata || {})
  );
  return id;
}

function getTransaction(id) {
  return db.prepare("SELECT * FROM transactions WHERE id = ?").get(id);
}

function getTransactionByIntent(pid) {
  return db.prepare("SELECT * FROM transactions WHERE payment_intent_id = ?").get(pid);
}

function getTransactionByOrder(oid) {
  return db.prepare("SELECT * FROM transactions WHERE order_id = ?").get(oid);
}

function updateTransaction(id, fields) {
  const allowed = ["status", "payment_intent_id", "payment_details", "refund_id", "refunded_at", "updated_at"];
  const sets = [];
  const vals = [];
  for (const k of allowed) {
    if (fields[k] !== undefined) {
      sets.push(`${k} = ?`);
      vals.push(typeof fields[k] === "object" ? JSON.stringify(fields[k]) : fields[k]);
    }
  }
  if (sets.length) {
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    db.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
  }
}

function listTransactions(limit, offset) {
  return db.prepare("SELECT * FROM transactions ORDER BY created_at DESC LIMIT ? OFFSET ?").all(limit, offset);
}

// ─── Health ───

app.get("/health", (req, res) => {
  res.json({ status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.get("/api/version", (req, res) => {
  res.json({ version: "1.0.0", name: "Unified Checkout — Free Edition" });
});

// ─── Checkout ───

app.post("/api/checkout", async (req, res) => {
  try {
    const { method, amount, currency, customer_email, customer_name, product_name, product_id, order_id, success_url, cancel_url, webhook_url, metadata } = req.body;
    if (!method || !amount) return res.status(400).json({ error: "Method and amount required" });

    const txId = createTransaction({
      amount, currency: currency || "USD", method,
      customer_email, customer_name, product_name, product_id, order_id,
      success_url, cancel_url, webhook_url, metadata
    });

    let result;
    switch (method) {
      case "stripe": {
        const key = process.env.STRIPE_SECRET_KEY;
        if (!key) return res.status(500).json({ error: "Stripe not configured" });
        const stripe = new Stripe(key);
        const pi = await stripe.paymentIntents.create({
          amount: Math.round(amount * 100),
          currency: (currency || "usd").toLowerCase(),
          metadata: { txId, product_name: product_name || "" },
          automatic_payment_methods: { enabled: true }
        });
        updateTransaction(txId, { payment_intent_id: pi.id, payment_details: pi });
        result = { provider: "stripe", type: "card", id: pi.id, clientSecret: pi.client_secret, amount: pi.amount / 100, currency: pi.currency, status: pi.status };
        break;
      }
      case "paypal": {
        const clientId = process.env.PAYPAL_CLIENT_ID;
        const secret = process.env.PAYPAL_CLIENT_SECRET;
        const mode = process.env.PAYPAL_MODE || "sandbox";
        if (!clientId || !secret) return res.status(500).json({ error: "PayPal not configured" });
        const axios = require("axios");
        const base = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
        const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
        const tokenRes = await axios.post(`${base}/v1/oauth2/token`, "grant_type=client_credentials", {
          headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" }
        });
        const accessToken = tokenRes.data.access_token;
        const orderRes = await axios.post(`${base}/v2/checkout/orders`, {
          intent: "CAPTURE",
          purchase_units: [{ amount: { currency_code: (currency || "USD"), value: Number(amount).toFixed(2) }, description: product_name || "Unified Checkout" }],
          payment_source: { paypal: { experience_context: { return_url: success_url, cancel_url: cancel_url } } }
        }, { headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" } });
        const approvalUrl = orderRes.data.links.find(l => l.rel === "payer-action")?.href;
        updateTransaction(txId, { payment_intent_id: orderRes.data.id, payment_details: orderRes.data });
        result = { provider: "paypal", type: "paypal", id: orderRes.data.id, status: orderRes.data.status, approvalUrl };
        break;
      }
      default:
        return res.status(400).json({ error: `Unknown payment method: ${method}` });
    }

    res.json({ transaction_id: txId, ...result });
  } catch (e) {
    console.error("[Checkout Error]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ─── Confirm ───

app.post("/api/confirm/:method", async (req, res) => {
  try {
    const { method } = req.params;
    const { transaction_id, payment_intent_id, order_id } = req.body;
    let tx = transaction_id ? getTransaction(transaction_id) : null;
    if (!tx && payment_intent_id) tx = getTransactionByIntent(payment_intent_id);
    if (!tx && order_id) tx = getTransactionByOrder(order_id);
    if (!tx) return res.status(404).json({ error: "Transaction not found" });

    let result;
    switch (method) {
      case "stripe": {
        const key = process.env.STRIPE_SECRET_KEY;
        if (!key) return res.status(500).json({ error: "Stripe not configured" });
        const stripe = new Stripe(key);
        const pi = await stripe.paymentIntents.retrieve(tx.payment_intent_id);
        result = { id: pi.id, status: pi.status, amount: pi.amount / 100, currency: pi.currency, paid: pi.status === "succeeded" };
        break;
      }
      case "paypal": {
        const clientId = process.env.PAYPAL_CLIENT_ID;
        const secret = process.env.PAYPAL_CLIENT_SECRET;
        const mode = process.env.PAYPAL_MODE || "sandbox";
        const axios = require("axios");
        const base = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
        const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
        const tokenRes = await axios.post(`${base}/v1/oauth2/token`, "grant_type=client_credentials", {
          headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" }
        });
        const captureRes = await axios.post(`${base}/v2/checkout/orders/${tx.payment_intent_id}/capture`, {}, {
          headers: { Authorization: `Bearer ${tokenRes.data.access_token}`, "Content-Type": "application/json" }
        });
        result = { id: captureRes.data.id, status: captureRes.data.status };
        break;
      }
      default:
        return res.status(400).json({ error: `Confirmation not supported for ${method}` });
    }

    const completed = result.status === "completed" || result.status === "COMPLETED" || result.status === "succeeded" || result.status === "CAPTURE";
    if (completed) updateTransaction(tx.id, { status: "completed" });
    res.json({ transaction_id: tx.id, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Refund ───

app.post("/api/refund/:method", async (req, res) => {
  try {
    const { method } = req.params;
    const { transaction_id, amount } = req.body;
    const tx = getTransaction(transaction_id);
    if (!tx) return res.status(404).json({ error: "Transaction not found" });

    let result;
    switch (method) {
      case "stripe": {
        const key = process.env.STRIPE_SECRET_KEY;
        if (!key) return res.status(500).json({ error: "Stripe not configured" });
        const stripe = new Stripe(key);
        const params = { payment_intent: tx.payment_intent_id };
        if (amount) params.amount = Math.round(amount * 100);
        const refund = await stripe.refunds.create(params);
        result = { id: refund.id, status: refund.status, amount: refund.amount / 100 };
        break;
      }
      case "paypal": {
        const clientId = process.env.PAYPAL_CLIENT_ID;
        const secret = process.env.PAYPAL_CLIENT_SECRET;
        const mode = process.env.PAYPAL_MODE || "sandbox";
        const axios = require("axios");
        const base = mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
        const auth = Buffer.from(`${clientId}:${secret}`).toString("base64");
        const tokenRes = await axios.post(`${base}/v1/oauth2/token`, "grant_type=client_credentials", {
          headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" }
        });
        const refundRes = await axios.post(`${base}/v2/payments/captures/${tx.payment_intent_id}/refund`, {}, {
          headers: { Authorization: `Bearer ${tokenRes.data.access_token}`, "Content-Type": "application/json" }
        });
        result = { id: refundRes.data.id, status: refundRes.data.status };
        break;
      }
      default:
        return res.status(400).json({ error: `Refund not supported for ${method}` });
    }

    updateTransaction(tx.id, { status: "refunded", refund_id: result.id, refunded_at: new Date().toISOString() });
    res.json({ transaction_id: tx.id, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ─── Transaction lookup ───

app.get("/api/transaction/:id", (req, res) => {
  const tx = getTransaction(req.params.id);
  if (!tx) return res.status(404).json({ error: "Transaction not found" });
  tx.payment_details = JSON.parse(tx.payment_details || "{}");
  tx.metadata = JSON.parse(tx.metadata || "{}");
  res.json(tx);
});

app.get("/api/transactions", requireAdmin, (req, res) => {
  const limit = parseInt(req.query.limit) || 50;
  const offset = parseInt(req.query.offset) || 0;
  res.json({ transactions: listTransactions(limit, offset) });
});

// ─── Webhook ───

app.post("/api/webhook/:method", async (req, res) => {
  try {
    const { method } = req.params;
    if (method === "stripe") {
      const key = process.env.STRIPE_SECRET_KEY;
      const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!key || !endpointSecret) return res.status(500).json({ error: "Stripe webhook not configured" });
      const stripe = new Stripe(key);
      const sig = req.headers["stripe-signature"];
      const raw = req.rawBody || JSON.stringify(req.body);
      let event;
      try { event = stripe.webhooks.constructEvent(raw, sig, endpointSecret); }
      catch { return res.status(400).json({ error: "Invalid signature" }); }
      if (event.type === "payment_intent.succeeded") {
        const pi = event.data.object;
        const tx = getTransactionByIntent(pi.id);
        if (tx) updateTransaction(tx.id, { status: "completed" });
      }
      return res.json({ received: true });
    }
    if (method === "paypal") {
      const tx = getTransactionByIntent(req.body.resource?.id || req.body.id);
      if (tx && req.body.event_type === "CHECKOUT.ORDER.APPROVED") updateTransaction(tx.id, { status: "completed" });
      return res.json({ received: true });
    }
    res.status(400).json({ error: `Unknown webhook method: ${method}` });
  } catch (e) {
    console.error("[Webhook Error]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ─── Error handler ───

app.use((err, req, res, next) => {
  console.error("[Error]", err.message);
  res.status(500).json({ error: "Internal server error" });
});

// ─── Start ───

app.listen(PORT, () => {
  console.log(`[Unified Checkout — Free] Running on port ${PORT}`);
});
