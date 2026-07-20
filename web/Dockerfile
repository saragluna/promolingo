# PromoLingo web (Next.js 15 / React 19)

# ---- Build stage ----
FROM node:20-alpine AS builder

WORKDIR /app

# Backend base URL is inlined at build time (NEXT_PUBLIC_*).
ENV NEXT_PUBLIC_API_BASE_URL=https://promolingo-server.delightfultree-b34399df.eastasia.azurecontainerapps.io

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Enable Next.js standalone output for a smaller runtime image, without
# modifying the committed next.config.ts (overwritten only inside the container).
RUN printf 'import type { NextConfig } from "next";\nconst nextConfig: NextConfig = { output: "standalone" };\nexport default nextConfig;\n' > next.config.ts

RUN npm run build

# ---- Runtime stage ----
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Troubleshooting tools (curl, ping, dig/nslookup, netstat, etc.).
RUN apk add --no-cache curl iputils bind-tools busybox-extras

# Copy the self-contained standalone build (minimal server + pruned deps).
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public

EXPOSE 3000

CMD ["node", "server.js"]
