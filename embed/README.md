# Embed Modal

Drop a complete checkout modal into any HTML page with one script tag.

## Usage

```html
<script src="https://your-server.com/embed/checkout.js"></script>
<script>
  UnifiedCheckout.open({
    amount: 29.99,
    currency: 'USD',
    method: 'stripe',          // 'stripe' or 'paypal'
    customer_email: 'buyer@example.com',
    customer_name: 'John Doe',
    product_name: 'Digital Product',
    success_url: 'https://yoursite.com/thank-you',
    cancel_url: 'https://yoursite.com/cart',
    webhook_url: 'https://yoursite.com/webhook-handler'
  });
</script>
```

## Options

| Option | Required | Description |
|--------|----------|-------------|
| `amount` | ✅ | Payment amount (e.g. `29.99`) |
| `currency` | ✅ | `USD`, `EUR`, etc. |
| `method` | ✅ | `stripe` or `paypal` |
| `customer_email` | ✅ | Buyer's email |
| `customer_name` | — | Buyer's name |
| `product_name` | — | Description shown in payment |
| `success_url` | ✅ | Redirect URL on success |
| `cancel_url` | ✅ | Redirect URL on cancel |
| `webhook_url` | — | URL for async webhook notifications |

## Requirements

Your checkout server must be running and accessible at the URL configured in the embed script (`BASE_URL`). Edit this in `checkout.js` if self-hosting.

## Compatibility

Works on all modern browsers. No framework dependency — use with plain HTML, React, Vue, Laravel, or anything that renders HTML.
