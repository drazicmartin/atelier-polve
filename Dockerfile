FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --omit=dev --no-audit --no-fund && mkdir /data && chown node:node /data
COPY --chown=node:node static static
COPY --chown=node:node server.mjs .
USER node
ENV DB=/data/atelier.db
EXPOSE 3000
CMD ["node","server.mjs"]
