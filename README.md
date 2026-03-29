# Pharmacy Assistance AI Tool (V1 demo)

Next.js + Prisma + SQLite locally (no paid services required). Dummy inventory is seeded for the **Demo Pharmacy** store.

## Setup

```bash
cd Projects/PharmacyAssistanceAITool
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Owner-only inventory (demo)

API route `PATCH /api/inventory/:id` requires header `x-owner-key` matching `OWNER_API_KEY` in `.env`. The inventory page stores the key in `localStorage` for convenience (replace with Clerk + DB roles later).

## WhatsApp

- **Simulator:** `/whatsapp` — no phone number needed.
- **Webhook stub:** `GET/POST /api/webhooks/whatsapp` — `GET` supports Meta verify token (`WHATSAPP_VERIFY_TOKEN`); `POST` accepts dev JSON `{ "text": "...", "from": "..." }` until you wire the real provider payload.

## Do I need a dummy WhatsApp number?

**No** for local demos: use the in-app simulator or `curl` the webhook with JSON.

When you connect Meta or Twilio, use their **sandbox / test sender** first; that behaves like a controlled “dummy” without affecting customers.
