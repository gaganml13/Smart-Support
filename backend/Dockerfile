FROM node:24-bookworm-slim
# fonts for the charts rendered into PDF reports
RUN apt-get update && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY src ./src
COPY scripts ./scripts
COPY data ./data
RUN mkdir -p reports logs && chown node:node reports logs
USER node
EXPOSE 5000
CMD ["node", "src/server.js"]
