# Unified Checkout — Free Edition

> Self-hosted Stripe + PayPal checkout. No monthly fees. No SaaS. Runs on your server.

Accept credit/debit cards via Stripe and PayPal payments from a single, self-hosted Node.js server. Drop in the embed modal with one script tag, or install the WooCommerce plugin. Your accounts, your customers, your money — every payment goes directly to you.

## What's Included (Free — MIT Licensed)

- **Stripe card payments** — charge, confirm, refund. Visa, Mastercard, Amex.
- **PayPal checkout** — redirect-based payment with capture and refund.
- **WooCommerce plugin** — full PHP payment gateway. Drop-in, 2-minute install.
- **Embed modal** — one `<script>` tag on any HTML page. No iframe, no framework lock-in. Works on plain HTML, React, Vue, Laravel.
- **Transaction API** — view and search payments, webhook receiver.
- **Admin auth** — protect your transaction data with `ADMIN_PASSWORD`.

## What's in Pro

The paid edition adds features businesses need to scale:

| Feature | Free | Pro ($149) |
|---------|------|------------|
| Stripe + PayPal | ✅ | ✅ |
| WooCommerce plugin | ✅ | ✅ |
| Embed modal | ✅ | ✅ |
| **Recurring subscriptions + smart dunning** | — | ✅ |
| **License key generation + delivery** | — | ✅ |
| **Signed update delivery endpoint** | — | ✅ |
| **Store credits system** | — | ✅ |
| **Multi-gateway admin dashboard** | — | ✅ |
| **Crypto acceptance (USDT/BTC/ETH)** | — | ✅ |
| **SEPA, email-link payments** | — | ✅ |

**[Upgrade to Pro → tools4noobs.shop](https://tools4noobs.shop)**

## Quick Start

```bash
git clone https://github.com/your-org/unified-checkout-free.git
cd unified-checkout-free
cp checkout/.env.example checkout/.env
# Edit checkout/.env with your Stripe and PayPal keys
npm install
npm start
```

Your checkout server is now running on `http://localhost:3004`.

## WooCommerce Plugin

1. Copy `plugins/woocommerce/unified-checkout-woo.php` to your WordPress site's `wp-content/plugins/unified-checkout-woo/`
2. Activate the plugin in WordPress Admin → Plugins
3. Go to WooCommerce → Settings → Payments → Unified Checkout
4. Enter your checkout server URL and webhook secret
5. Enable the gateway

## Embed Modal

Add a checkout modal to any HTML page with one script tag:

```html
<script src="https://your-server.com/embed/checkout.js"></script>
<script>
  UnifiedCheckout.open({
    amount: 29.99,
    currency: 'USD',
    method: 'stripe',      // 'stripe' or 'paypal'
    customer_email: 'buyer@example.com',
    success_url: '/thank-you',
    cancel_url: '/cart'
  });
</script>
```

The embed JS is also available locally in `embed/checkout.js` if you want to self-host it.

## Requirements

- Node.js 18+ on any Linux VPS (1 GB RAM recommended)
- 5 minutes to install
- Your own Stripe and/or PayPal merchant accounts

## API

### `POST /api/checkout`
Create a payment. Accepts `method` (`stripe`|`paypal`), `amount`, `currency`, `customer_email`, `success_url`, `cancel_url`.

### `POST /api/confirm/stripe` / `POST /api/confirm/paypal`
Confirm or capture a payment after the customer approves.

### `POST /api/refund/stripe` / `POST /api/refund/paypal`
Refund a completed transaction.

### `GET /api/transactions?admin_key=your_password`
List transactions with admin auth.

See `docs/` for full API details.

## Support

- **Email**: support@tools4noobs.shop
- **Pro upgrade**: [tools4noobs.shop](https://tools4noobs.shop)

---

*This is the open-source, MIT-licensed edition of Unified Checkout. The Pro version is a paid code product sold at tools4noobs.shop — one-time license, no subscription, no revenue share.*
