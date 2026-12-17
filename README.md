# GS IT Website Go-Live Tracker

Internal portal for tracking the go-live of the new **gs-it.ae** website. Each page moves through approval stages
(Marketing → SEO → Content writing → Technical → QA → Marketing sign-off → Review → Ads (optional) → Final approval) before it is ready to
go live.

Live: https://gsit-livetracker.vercel.app

## Stack

Next.js 15 · PostgreSQL · Prisma · Auth.js · Tailwind CSS

## Run locally

```bash
npm install
cp .env.example .env     # set DATABASE_URL, DIRECT_URL, AUTH_SECRET and the seed passwords
npm run setup            # migrate, seed, import the page menu (GS_IT_Final_Menu.xlsx in the project root)
npm run dev              # http://localhost:3000
```

Staff names and emails go in `prisma/staff.local.json` (copy `prisma/staff.example.json`); it is not committed.

## Tests

```bash
npm test
```
