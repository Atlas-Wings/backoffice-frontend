# Atlas Wings back office (frontend)

The web app of the Atlas Wings back office: bookings, clients, products, fleet and payments.

Stack: Next.js, React, TypeScript, Tailwind CSS and shadcn/ui. Hosted on Vercel.

## Run it locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Checks

```bash
npm run lint
npm run build
```

## Environment

- `BACKEND_URL`: address of the backend API (`backoffice-backend`). Not used yet.
