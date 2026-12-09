FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json server.mjs ./
COPY public/ ./public/

ENV KANBAN_BIND_ADDRESS=0.0.0.0
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
