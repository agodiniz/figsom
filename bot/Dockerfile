FROM node:22-slim

# ffmpeg do Debian vem com libwebp (libwebp_anim) e libopus.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src

ENV NODE_ENV=production
ENV AUTH_DIR=/data/sessao
VOLUME ["/data"]
USER node
CMD ["node", "--import", "tsx", "src/main.ts"]
