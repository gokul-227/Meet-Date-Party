# syntax=docker/dockerfile:1
# One public Next.js frontend, with the dating domain bound privately inside the container.
FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npm run db:generate
COPY . .
# Git SHA = Sentry release (server, client bundle, dating service, workers) and /api/version. Declared after npm ci
# so a new SHA does not invalidate the dependency layer.
ARG GIT_SHA=
ENV GIT_SHA=$GIT_SHA
# Sentry source-map upload: optional BuildKit secrets (docs/ops/SENTRY.md). They are mounted only for this RUN and
# never written to a layer or the image; without sentry_auth_token the build skips the upload.
RUN --mount=type=secret,id=sentry_auth_token,required=false \
    --mount=type=secret,id=sentry_org,required=false \
    --mount=type=secret,id=sentry_project,required=false \
    for n in auth_token org project; do f=/run/secrets/sentry_$n; \
      [ -s "$f" ] && export "SENTRY_$(echo $n | tr a-z A-Z)=$(cat "$f")"; done; \
    npm run build

FROM node:24-alpine@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS runtime
WORKDIR /app
# Commit SHA reported by /api/version (passed by ops/vm/deploy.sh and .github/workflows/deploy.yml).
ARG GIT_SHA=
ENV GIT_SHA=$GIT_SHA
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100 DATING_PORT=3089 NEXT_TELEMETRY_DISABLED=1
# The current process supervisor uses tsx and Prisma migrate; retain these build tools explicitly.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/scripts ./scripts
# The aggregation worker (`npm run worker` -> tsx scripts/worker.ts) imports src/lib through the
# tsconfig "@/*" path alias, so the TypeScript sources ship with the runtime image (tsx is in node_modules).
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/package.json /app/package-lock.json /app/next.config.ts /app/tsconfig.json ./
COPY --from=build --chown=node:node /app/modules/dating/src/server ./modules/dating/src/server
COPY --from=build --chown=node:node /app/modules/dating/scripts/migrate.ts ./modules/dating/scripts/migrate.ts
COPY --from=build --chown=node:node /app/modules/dating/migrations ./modules/dating/migrations
COPY --from=build --chown=node:node /app/modules/dating/package.json /app/modules/dating/tsconfig.json ./modules/dating/
RUN mkdir -p .local/media modules/dating/.data/media && chown -R node:node .local modules/dating/.data
USER node
EXPOSE 3100
VOLUME ["/app/.local/media", "/app/modules/dating/.data/media"]
# Liveness only (no DB); readiness (/api/health/ready) is checked by compose and Caddy.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["npm", "start"]
