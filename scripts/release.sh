#!/bin/sh
# Apply database migrations and seed master data / first admin. Safe to run on every deploy.
set -e
# Railway and most hosts give a single DATABASE_URL; Neon on Vercel also gives an unpooled one.
export DATABASE_URL_UNPOOLED="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}"
npx prisma migrate deploy
npx tsx prisma/seed.ts
