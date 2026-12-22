FROM node:26.15.0@sha256:dbb2466ce9312874d6fb2e7424c0b85a11ba3da17d1c322d0760c78c47d031ff AS build

WORKDIR /workspace

COPY package.json ./
RUN npm install --global "$(node --print "require('./package.json').packageManager")"

COPY . ./
RUN pnpm install --frozen-lockfile
RUN pnpm --filter "{./apps/portal/*}..." run build
RUN pnpm --filter @platform-mesh/portal-backend deploy --prod /app/backend

FROM node:26.14.0-alpine@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb

ENV USER_UID=1001
ENV GROUP_UID=1001

COPY --from=build --chown=${USER_UID}:${GROUP_UID} /app/backend /app/backend
COPY --from=build --chown=${USER_UID}:${GROUP_UID} /workspace/apps/portal/frontend/dist /app/frontend/dist

WORKDIR /app/backend
EXPOSE 3000
USER ${USER_UID}:${GROUP_UID}
CMD ["node", "dist/main"]
