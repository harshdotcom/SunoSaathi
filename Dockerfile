# syntax=docker/dockerfile:1
# Two runnable targets: `backend` (Node API) and `web` (nginx serving the built UI and proxying /api).

# ---- build the UI ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- backend: dependency-free Node server ----
FROM node:22-alpine AS backend
WORKDIR /app
COPY server ./server
COPY shared ./shared
COPY functions/shared ./functions/shared
RUN mkdir -p /data && chown node:node /data
ENV NODE_ENV=production PORT=8787 DATA_FILE=/data/data.json
USER node
EXPOSE 8787
CMD ["node", "server/index.mjs"]

# ---- web: static UI + reverse proxy to the backend ----
FROM nginx:1.27-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
