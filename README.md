# GrowLexi CRM

CRM for GrowLexi, an outbound lead-generation agency: client accounts, outbound campaigns across sending platforms (Outbound overview and Action Centre), contacts, deals, meetings and tasks.
Fathom notes and calendar meetings are matched to customers by attendee email.
Connectors, metrics, AI chat and automations run on the Meerkats.ai white-label API.

- Working rules for Claude and developers: [CLAUDE.md](CLAUDE.md)
- Architecture, external API and the Meerkats flows: [docs/PLAN.md](docs/PLAN.md)
- Stack: Next.js 16 (App Router), Tailwind 4, shadcn, next-intl, zod, drizzle (types) + node-pg-migrate (DDL), Neon Postgres, Neon Auth

```bash
cp .env.example .env
createdb growlexi_crm
npm run db:up && npm run db:seed
npm run dev -- -p 3400
```

Checks: `npm run typecheck`, `npm run lint`, `npm run db:check`.
