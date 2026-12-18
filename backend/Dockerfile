FROM golang:1.23-alpine AS builder
WORKDIR /src/backend
COPY backend/go.mod ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -tags postgres -trimpath -ldflags="-s -w" -o /out/api ./cmd/api \
 && CGO_ENABLED=0 go build -tags postgres -trimpath -ldflags="-s -w" -o /out/worker ./cmd/worker \
 && CGO_ENABLED=0 go build -tags postgres -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate \
 && CGO_ENABLED=0 go build -tags postgres -trimpath -ldflags="-s -w" -o /out/webhook-add ./cmd/webhook-add \
 && CGO_ENABLED=0 go build -tags postgres -trimpath -ldflags="-s -w" -o /out/provider-event ./cmd/provider-event

FROM gcr.io/distroless/static-debian12:nonroot AS api
COPY --from=builder /out/api /flowpay-api
EXPOSE 8080
ENTRYPOINT ["/flowpay-api"]

FROM gcr.io/distroless/static-debian12:nonroot AS worker
COPY --from=builder /out/worker /flowpay-worker
ENTRYPOINT ["/flowpay-worker"]

FROM gcr.io/distroless/static-debian12:nonroot AS migrate
COPY --from=builder /out/migrate /flowpay-migrate
ENTRYPOINT ["/flowpay-migrate"]

FROM gcr.io/distroless/static-debian12:nonroot AS webhook-add
COPY --from=builder /out/webhook-add /flowpay-webhook-add
ENTRYPOINT ["/flowpay-webhook-add"]

FROM gcr.io/distroless/static-debian12:nonroot AS provider-event
COPY --from=builder /out/provider-event /flowpay-provider-event
ENTRYPOINT ["/flowpay-provider-event"]
