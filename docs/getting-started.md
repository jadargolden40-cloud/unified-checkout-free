# Getting Started

## Installation

1. **Clone the repo**

```bash
git clone https://github.com/your-org/unified-checkout-free.git
cd unified-checkout-free
```

2. **Install dependencies**

```bash
npm install
```

3. **Configure environment**

```bash
cp checkout/.env.example checkout/.env
```

Edit `checkout/.env` with your Stripe and PayPal credentials.

4. **Start the server**

```bash
npm start
```

The server starts on `http://localhost:3004`.

## Verify it works

```bash
curl http://localhost:3004/health
# → {"status":"ok","uptime":...}
```

## Next steps

- Read [stripe-setup.md](stripe-setup.md) to configure Stripe
- Read [paypal-setup.md](paypal-setup.md) to configure PayPal
- Install the [WooCommerce plugin](../plugins/woocommerce/README.md)
- Add the [embed modal](../embed/) to any HTML page
