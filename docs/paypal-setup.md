# PayPal Setup

## 1. Create a PayPal Business account

If you don't have one, sign up at [paypal.com](https://paypal.com).

## 2. Get your API credentials

1. Log into the [PayPal Developer Dashboard](https://developer.paypal.com/dashboard)
2. Go to **Apps & Credentials**
3. Under **REST API apps**, click **Create App**
4. Copy the **Client ID** and **Secret**

## 3. Add to .env

```env
PAYPAL_CLIENT_ID=your_client_id
PAYPAL_CLIENT_SECRET=your_secret
PAYPAL_MODE=sandbox  # Change to 'live' when going live
```

## 4. Test

```bash
curl -X POST http://localhost:3004/api/checkout \
  -H "Content-Type: application/json" \
  -d '{"method":"paypal","amount":10.00,"currency":"USD","customer_email":"test@example.com","success_url":"http://localhost:3000/success","cancel_url":"http://localhost:3000/cancel"}'
```
