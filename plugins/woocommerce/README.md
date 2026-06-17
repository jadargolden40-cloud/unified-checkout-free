# Unified Checkout for WooCommerce

A full PHP payment gateway plugin that adds Unified Checkout as a payment method in your WooCommerce store.

## Installation

1. Copy the `unified-checkout-woo.php` file into your WordPress site at:
   `wp-content/plugins/unified-checkout-woo/unified-checkout-woo.php`

2. Activate the plugin in **WordPress Admin → Plugins**

3. Go to **WooCommerce → Settings → Payments → Unified Checkout**

4. Configure:
   - **Checkout Server URL**: `https://your-checkout-server.com`
   - **Webhook Secret**: Must match the `WEBHOOK_SECRET` in your checkout server's `.env`
   - Enable the gateway

## How it works

- The plugin sends payment requests to your self-hosted checkout server
- Supports Stripe (card via Payment Element) and PayPal
- Handles webhook callbacks to update order status automatically
- Supports refunds from the WooCommerce order admin

## Requirements

- WooCommerce 6.0+
- WordPress 5.0+
- A running Unified Checkout server (Free or Pro)
