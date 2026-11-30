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

- `BACKEND_URL`: address of the backend API (`backoffice-backend`): `http://localhost:8080` locally, `https://api.atlaswings.ma` in production.
- The app forwards every `/api/*` call to `BACKEND_URL`, so the browser only talks to this site. Without it, `/api/*` returns 404.
