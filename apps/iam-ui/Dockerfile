FROM node:26.15.0@sha256:dbb2466ce9312874d6fb2e7424c0b85a11ba3da17d1c322d0760c78c47d031ff AS build

WORKDIR /workspace

COPY package.json ./
RUN npm install --global "$(node --print "require('./package.json').packageManager")"

COPY . ./
RUN pnpm install --frozen-lockfile
RUN pnpm --filter "@platform-mesh/iam-ui..." run build

FROM nginx:alpine-slim@sha256:16e1ee2677b0d3bd86f318c5d92e53e77fd84ee60a51313f712b805367059865
COPY --from=build /workspace/apps/iam-ui/dist-ui /usr/share/nginx/html/ui/iam/ui
COPY --from=build /workspace/apps/iam-ui/dist-wc /usr/share/nginx/html/ui/iam/wc
COPY apps/iam-ui/nginx.conf /etc/nginx/nginx.conf
EXPOSE 8080
