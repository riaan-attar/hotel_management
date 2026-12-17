# Cottage booking site

Public booking site. Reads cottages from the same Supabase project as `../server` and creates bookings through the server's `/api/public/*` routes.

## Run
    pnpm install
    pnpm dev        # http://localhost:3001  (server runs on :3000)

## Photos
Put each cottage's photos in `public/cottages/<slug>/1.jpg, 2.jpg, ...` (slug = the cottage's URL).

## Server env (in `../server/.env`)
- `SUPABASE_SERVICE_ROLE_KEY`
- `CLIENT_ORIGINS` e.g. `http://localhost:3001` (comma-separated)
- `PAYMENT_MODE=demo` fakes the pay window, no Razorpay needed
- Live payments: leave `PAYMENT_MODE` empty and set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
