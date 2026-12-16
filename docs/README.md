# MELO Documentation

Start with **[reference/ARCHITECTURE.md](./reference/ARCHITECTURE.md)** for how the code works, then use the setup guides as needed.

```
docs/
├── reference/        # How the code works today (kept in sync with the code)
├── setup/            # Step-by-step guides for services and deployment
│   ├── infra/        # Database & Vercel deployment
│   └── channels/     # Gmail invoices & social / WhatsApp
├── plans/            # Proposed or in-progress work
│   ├── backend/      # Security, API layer, DB optimization & password reset
│   ├── design/       # Storefront rebrand & UI upgrade
│   └── marketing/    # Social media rebrand & growth
├── archive/          # Older documents kept as a record
│   ├── melo/         # Historical MELO plans
│   └── external/     # Non-MELO reference blueprints
└── ai/               # Instructions for AI coding assistants
```

## Reference

| Doc | What it covers |
| :--- | :--- |
| [`reference/ARCHITECTURE.md`](./reference/ARCHITECTURE.md) | Stack, folder layout, routes, data flow, services, business rules, admin map, database, env vars, known issues |
| [`reference/COMMANDS.md`](./reference/COMMANDS.md) | Day-to-day terminal commands (dev, test, lint, images, deploy) |

## Setup guides

### Infrastructure (`setup/infra/`)
| Doc | What it covers |
| :--- | :--- |
| [`setup/infra/DATABASE_AND_CHAT_SETUP.md`](./setup/infra/DATABASE_AND_CHAT_SETUP.md) | Supabase project, SQL run order, admin login, manual bKash workflow, chat widget |
| [`setup/infra/VERCEL_DEPLOYMENT.md`](./setup/infra/VERCEL_DEPLOYMENT.md) | Deploying from the `live` branch, env vars, custom domain |

### Channels (`setup/channels/`)
| Doc | What it covers |
| :--- | :--- |
| [`setup/channels/GMAIL_INVOICE_SETUP.md`](./setup/channels/GMAIL_INVOICE_SETUP.md) | Turning on email invoices via Gmail SMTP |
| [`setup/channels/SOCIAL_AND_WHATSAPP_SETUP.md`](./setup/channels/SOCIAL_AND_WHATSAPP_SETUP.md) | Facebook, Instagram, WhatsApp Business, store links, manual social orders |
| [`setup/channels/WHATSAPP_BUSINESS_PROFILE_AND_CATALOG.md`](./setup/channels/WHATSAPP_BUSINESS_PROFILE_AND_CATALOG.md) | Ready-to-paste WhatsApp Business profile, greeting/away messages, quick replies and a 15-item catalog with images |
| [`setup/channels/FACEBOOK_POSTS.md`](./setup/channels/FACEBOOK_POSTS.md) | Two weeks of ready-to-post Facebook posts (captions, images, Reel shot lists), comment replies and hashtags |

## Plans (proposed or in progress)

### Backend & Security (`plans/backend/`)
| Doc | What it covers |
| :--- | :--- |
| [`plans/backend/DATABASE_OPTIMIZATION_PLAN.md`](./plans/backend/DATABASE_OPTIMIZATION_PLAN.md) | Security (RLS, passwords, private order tracking), transactional order placement, migrations, indexes, pagination, caching, backups — with a phased rollout |
| [`plans/backend/API_LAYER_PLAN.md`](./plans/backend/API_LAYER_PLAN.md) | Detailed plan for Phase 1: server API routes, signed-cookie sessions, hashed passwords, then locking the database. Lists every route, the owner's steps and how to verify |
| [`plans/backend/PASSWORD_RESET_PLAN.md`](./plans/backend/PASSWORD_RESET_PLAN.md) | Customer password reset by email: one-time 30-minute links, a hashed-token table, Gmail now and a transactional provider later, WhatsApp help for accounts without email, abuse limits |

### Design (`plans/design/`)
| Doc | What it covers |
| :--- | :--- |
| [`plans/design/STOREFRONT_DESIGN_UPGRADE_PLAN.md`](./plans/design/STOREFRONT_DESIGN_UPGRADE_PLAN.md) | Bringing the storefront in line with the Cobalt → Emerald rebrand: audit findings, colour tokens with a palette per category (done), misleading card-payment badges, rebrand, multi-category navigation and conversion polish |

### Marketing (`plans/marketing/`)
| Doc | What it covers |
| :--- | :--- |
| [`plans/marketing/SOCIAL_MEDIA_UPGRADE_PLAN.md`](./plans/marketing/SOCIAL_MEDIA_UPGRADE_PLAN.md) | Rebranding & upgrading Facebook, Instagram, WhatsApp Business, and TikTok with the new Cobalt → Emerald identity and multi-category (jewelry, toys & gadgets) strategy |

## Archive (historical)

Written before or during the build. Each starts with a status note saying what was actually implemented.

| Doc | Status |
| :--- | :--- |
| [`archive/melo/MELO_Website_Development_Plan.md`](./archive/melo/MELO_Website_Development_Plan.md) | Original product plan. MVP built, but on Next.js rather than the suggested React + Vite |
| [`archive/melo/DESIGN_REDESIGN_PLAN.md`](./archive/melo/DESIGN_REDESIGN_PLAN.md) | Editorial gold-and-ivory redesign. Implemented; to be replaced by the storefront upgrade plan |
| [`archive/melo/FREE_EMAIL_INVOICE_AND_SOCIAL_PLAN.md`](./archive/melo/FREE_EMAIL_INVOICE_AND_SOCIAL_PLAN.md) | Invoice plan. Built with Gmail SMTP instead of the Resend option it recommends |
| [`archive/external/ANGULAR_PROJECT_GUIDELINES.md`](./archive/external/ANGULAR_PROJECT_GUIDELINES.md) | Generic Angular blueprint from another project. **Does not apply to MELO** |

## AI assistants

| Doc | What it covers |
| :--- | :--- |
| [`ai/CLAUDE_INSTRUCTIONS.md`](./ai/CLAUDE_INSTRUCTIONS.md) | Rules for AI assistants working in this repo |
| [`ai/AGENTS.md`](./ai/AGENTS.md) | Copy of the Next.js agent notice. `next dev` writes the live copy to `AGENTS.md` in the project root |

## Where to put a new doc

- Describes how the code works now → `reference/`
- Tells someone how to set up or configure something → `setup/infra/` or `setup/channels/`
- Proposes work → `plans/backend/`, `plans/design/`, or `plans/marketing/`. When the work is done, fold the facts into `reference/` and move the plan to `archive/melo/` with a status note at the top.
