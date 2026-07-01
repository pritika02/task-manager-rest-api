# Scalability Notes

A short note on how this project would evolve to handle significantly more
users and traffic, as requested in the assignment deliverables.

## Current architecture (what's in this repo)
A single Express monolith backed by MongoDB, with a stateless JWT auth layer
(access + refresh tokens) and a static frontend that talks to it over REST.
Stateless auth is the key design decision that makes everything below possible:
because no session state lives on the server, any request can be served by
any server instance.

## Horizontal scaling
- Because auth is stateless (JWT, not server-side sessions), the API layer
  can be scaled horizontally behind a load balancer (e.g. NGINX, AWS ALB) —
  just add more container instances, no sticky sessions required.
- The app is already organized into routes/controllers/models, so it's
  straightforward to containerize (Docker) and run under an orchestrator
  (ECS, Kubernetes, Render, Railway) with auto-scaling based on CPU/request
  volume.

## Database scaling
- MongoDB supports horizontal scaling via **sharding** once a single replica
  set can't keep up, and **replica sets** for read scaling and high
  availability well before that point.
- Indexes matter more than hardware at moderate scale: this project already
  indexes `Task.owner + createdAt` since "list my tasks, newest first" is the
  hottest query path. New query patterns should get matching indexes, and
  slow queries should be caught early with `explain()` / the Mongo profiler.
- Pagination is already implemented (`page`/`limit`) rather than returning
  full collections, which keeps response size and query cost bounded as data
  grows.

## Caching
- A read-through cache (Redis) in front of frequently-read, rarely-changed
  data — e.g. a user's task count, admin summary aggregates — would cut
  database load significantly. Redis is also the natural place to store
  refresh-token denylists (for logout/revocation) and rate-limit counters,
  which currently live in-memory per-instance and wouldn't be consistent
  across multiple server instances.

## Microservices (as the domain grows)
- At small-to-medium scale a modular monolith (what this repo is) is the
  right call — it's simpler to build, test, and deploy. If the product grows
  distinct domains (e.g. billing, notifications, search), those are natural
  candidates to peel off into separate services communicating over REST or a
  message queue (RabbitMQ/SQS/Kafka), so they can be scaled, deployed, and
  owned independently.
- An API gateway would then take over the routing/auth-verification role
  this Express app currently plays directly.

## Reliability & observability
- Centralized structured logging (e.g. Winston/Pino shipping to
  CloudWatch/ELK) and metrics (Prometheus/Grafana) become necessary once
  there's more than one instance to reason about — `console.log` doesn't
  scale past a single dev machine.
- Health checks (`/health`, already implemented) plug directly into load
  balancer and orchestrator liveness/readiness probes.

## Security at scale
- Move refresh tokens to httpOnly, secure cookies instead of
  client-readable storage, to reduce XSS token-theft risk.
- Centralize rate limiting in Redis (`rate-limit-redis`) so limits apply
  correctly across multiple instances rather than per-process.
- Add automated dependency scanning (`npm audit`, Dependabot/Snyk) to the
  CI pipeline, since this is a security-sensitive auth service.
