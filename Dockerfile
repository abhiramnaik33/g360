# syntax=docker/dockerfile:1
#
# G-PANDAL 360 ships as one container: the Express API also serves the built
# React client, so the browser talks to a single origin and the session cookie
# stays same-site. `client/` and `server/` are separate npm projects (no
# workspace root), so each gets its own install layer.

# ---- build the React client -------------------------------------------------
FROM node:22-alpine AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- compile the Express API ------------------------------------------------
FROM node:22-alpine AS api
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

# ---- runtime ----------------------------------------------------------------
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app/server

COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=api /app/server/dist ./dist
COPY --from=client /app/client/dist /app/client/dist

# Evidence uploads are written here; a Railway volume mounts over it so they
# survive redeploys.
RUN mkdir -p /app/server/uploads

CMD ["node", "dist/index.js"]
