# syntax=docker/dockerfile:1
# Imagem da Casa 23: app (site, dashboard e API). O worker (fase 5) usa a mesma imagem.
# Compilada no servidor (WSL) pelo compose.yaml; ver docs/07-publicacao.md.

ARG NODE_IMAGE=node:24-alpine

# --- dependências -----------------------------------------------------------
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
RUN npm install -g pnpm@10.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# --- compilação -------------------------------------------------------------
FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1
# Endereço público: as páginas estáticas levam os endereços canónicos e hreflang já escritos.
ARG SITE_URL
ENV SITE_URL=${SITE_URL}
COPY . .
RUN test -n "$SITE_URL" || (echo "Falta o argumento de compilação SITE_URL" && exit 1)
RUN pnpm build

# --- migrações (corre uma vez antes da app; ver compose.yaml) -----------------
FROM build AS migrator
USER node
CMD ["pnpm", "db:migrate"]

# --- execução ---------------------------------------------------------------
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    # Obrigatório: o Docker define HOSTNAME com o nome do contentor, e com outro valor
    # que não 0.0.0.0 o servidor standalone entra em ciclo nos redireccionamentos de idioma.
    HOSTNAME=0.0.0.0

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Worker das tarefas agendadas (mesma imagem; ver compose.yaml).
COPY --from=build --chown=node:node /app/scripts/worker.mjs ./worker.mjs

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
