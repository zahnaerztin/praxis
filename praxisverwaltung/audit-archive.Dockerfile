FROM node:24-bookworm-slim
WORKDIR /app
COPY --chown=node:node audit-archive.mjs audit-archive-worker.mjs ./
RUN install -d -o node -g node -m 0700 /var/lib/praxis-audit-status \
    && touch /var/lib/praxis-audit-status/.keep
USER node
CMD ["node", "audit-archive-worker.mjs"]
