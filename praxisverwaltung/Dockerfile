FROM node:24-bookworm-slim
WORKDIR /app
COPY requirements-pdf.txt ./
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv \
    && python3 -m venv /opt/praxis-pdf \
    && /opt/praxis-pdf/bin/python -m pip install --no-cache-dir -r requirements-pdf.txt \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node *.mjs *.json *.py ./
COPY --chown=node:node vendor ./vendor
COPY --chown=node:node public ./public
RUN node lab-schema.mjs && node --input-type=module -e "await import('./server.mjs')"
RUN mkdir /app/data && chown node:node /app/data \
    && install -d -o node -g node -m 0700 /var/lib/praxis-backup-status \
    && touch /var/lib/praxis-backup-status/.keep
USER node
ENV PRAXIS_HOST=0.0.0.0 PRAXIS_PORT=3080 PRAXIS_DB=/app/data/test.sqlite
ENV PRAXIS_PDF_PYTHON=/opt/praxis-pdf/bin/python
EXPOSE 3080
CMD ["node","server.mjs"]
