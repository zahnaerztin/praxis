FROM clamav/clamav:1.4.7@sha256:e52e6f2993b54546561fc1f574e5ceba98c05f1b09fc74471f54297cabb3f89b
RUN install -d -o clamav -g clamav -m 0755 /run/clamav \
    && touch /run/clamav/.keep
COPY clamav.conf /etc/clamav/clamd.conf
