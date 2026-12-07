FROM node:22-bookworm-slim

WORKDIR /app

# Build better-sqlite3 for the VM's CPU architecture.
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install --omit=dev \
    && apt-get purge -y --auto-remove python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY . .

RUN mkdir -p /app/data \
    && chown -R node:node /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/nexus.sqlite

USER node
EXPOSE 3000
CMD ["node", "src/index.js"]
