FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS age
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && case "$TARGETARCH" in \
         amd64) sha=63d2f666efd5456eff86c956449ecb322f2b6eb6c5a5af4714ebb318650867cd ;; \
         arm64) sha=2d6f8a8c3eb30f365103993601a71fce71e57eeccf6a4c43c42192f899eab436 ;; \
         *) exit 1 ;; \
       esac \
    && curl --fail --silent --show-error --location \
         "https://github.com/FiloSottile/age/releases/download/v1.4.0/age-v1.4.0-linux-$TARGETARCH.tar.gz" --output /tmp/age.tar.gz \
    && printf '%s  %s\n' "$sha" /tmp/age.tar.gz | sha256sum --check \
    && mkdir /out \
    && tar -xzf /tmp/age.tar.gz --strip-components=1 -C /out age/age

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=age /out/age /usr/local/bin/age
COPY --chown=node:node backup.mjs backup-scheduler.mjs db.mjs ./
RUN install -d -o node -g node -m 0700 /var/lib/praxis-backup-status \
    && touch /var/lib/praxis-backup-status/.keep
USER node
CMD ["node","backup-scheduler.mjs"]
