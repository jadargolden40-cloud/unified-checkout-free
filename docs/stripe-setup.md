# Stripe Setup

## 1. Create a Stripe account

If you don't have one, sign up at [stripe.com](https://stripe.com).

## 2. Get your API keys

1. Log into the [Stripe Dashboard](https://dashboard.stripe.com)
2. Go to **Developers → API keys**
3. Copy your **Secret key** (`sk_live_...` or `sk_test_...`) and **Publishable key** (`pk_live_...` or `pk_test_...`)

## 3. Configure webhook (optional, for async payment confirmation)

1. In Stripe Dashboard, go to **Developers → Webhooks**
2. Click **Add endpoint**
3. Endpoint URL: `https://your-server.com/api/webhook/stripe`
4. Select event: `payment_intent.succeeded`
5. Copy the **Signing secret** (`whsec_...`)

## 4. Add to .env

```env
STRIPE_SECRET_KEY=sk_live_your_secret_key
STRIPE_PUBLISHABLE_KEY=pk_live_your_publishable_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
```

## 5. Test

```bash
curl -X POST http://localhost:3004/api/checkout \
  -H "Content-Type: application/json" \
  -d '{"method":"stripe","amount":10.00,"currency":"USD","customer_email":"test@example.com"}'
```
