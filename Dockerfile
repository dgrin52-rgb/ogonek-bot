FROM node:24-slim

WORKDIR /usr/src/app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .

ENV NODE_ENV=production
ENV DATA_DIR=/app/data

RUN mkdir -p /app/data

CMD ["node", "src/index.js"]
