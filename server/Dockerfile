# PromoLingo backend (Express, Node.js ES modules)
FROM node:20-alpine

WORKDIR /app

# Install production dependencies only (devDependencies are for live tests).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Copy application source.
COPY src ./src

# Ensure the local-storage output dir exists and is writable by the app user.
RUN mkdir -p generated && chown -R node:node /app

# Default backend port. The web client expects the backend on 3001.
ENV NODE_ENV=production
ENV PORT=3001
EXPOSE 3001

# Run as the built-in non-root user.
USER node

CMD ["node", "src/index.js"]
