FROM node:24-alpine AS build
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --include=dev --no-audit --no-fund
COPY admin.jsx admin.css admin-data.mjs ./
COPY --chown=node:node static static
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/static static
COPY server.mjs package.json ./
USER node
ENV DB=/data/atelier.db
EXPOSE 3000
CMD ["node","server.mjs"]
