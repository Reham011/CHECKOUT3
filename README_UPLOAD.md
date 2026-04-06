# Worker Check-Out Widget

## Required environment variables

Create a `.env.local` file for local development or add these in Vercel:

```env
NEXT_PUBLIC_MAPBOX_TOKEN=your_public_mapbox_token_here
ZOHO_FLOW_WEBHOOK_URL=your_zoho_flow_webhook_url_here
```

Notes:
- The app accepts `NEXT_PUBLIC_MAPBOX_TOKEN` and also supports the older `NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN` name for compatibility.
- `ZOHO_FLOW_WEBHOOK_URL` is used by the server route `/api/checkout`.
- Do not prefix the Zoho variable with `NEXT_PUBLIC_`.
