# Railway cache bust 2026-07-31
FROM rust:1.85-slim AS builder
WORKDIR /app

# Install build tools
RUN apt-get update && apt-get install -y pkg-config libssl-dev && rm -rf /var/lib/apt/lists/*

# Cache dependencies — copy manifests first
COPY cloud-api/Cargo.toml cloud-api/Cargo.lock ./
RUN mkdir -p src && echo 'fn main() {}' > src/main.rs
RUN cargo build --release --locked
RUN rm -rf src

# Build actual source
COPY cloud-api/src/ src/
COPY cloud-api/migrations/ migrations/
RUN touch src/main.rs && cargo build --release --locked

# ─── Runtime image ─────────────────────────────────────────────────────────────
FROM debian:bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/target/release/todays-mission-api /usr/local/bin/todays-mission-api
COPY --from=builder /app/migrations /migrations

# Non-root user for security
RUN useradd -r -s /bin/false appuser
USER appuser

EXPOSE 3948
ENV PORT=3948 RUST_LOG=info

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
    CMD curl -sf http://localhost:3948/health || exit 1

CMD ["todays-mission-api"]
