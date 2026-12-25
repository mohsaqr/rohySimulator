# Deploying Rohy to production

The deployment guide is **[docs/operator/deploy.md](operator/deploy.md)**, also
published at
[saqr.me/rohy/docs/operator/deploy.html](https://saqr.me/rohy/docs/operator/deploy.html)
(the easier one to read: its cross-links work there). This page only says where
each topic is, so that the two cannot disagree. Install first
([INSTALL.md](INSTALL.md)); for upgrades see [UPDATING.md](UPDATING.md).

---

## Build-from-source vs published-image

[Guide section](operator/deploy.md#build-from-source-vs-published-image).
`deploy/docker/compose.image.yml` runs the published image,
`ghcr.io/mohsaqr/rohy`; `deploy/docker/compose.yml` builds from a checkout.

### Scope the compose project name

[Guide section](operator/deploy.md#scope-the-compose-project-name), with the
steps to move an existing stack to a new name. Choose the name before the
first run: `COMPOSE_PROJECT_NAME=rohy` in `deploy/docker/.env`, or `-p rohy`.

## Production checklist

[Guide section](operator/deploy.md#production-checklist). Walk it before any
user reaches the server.

## Reverse proxy

[Guide section](operator/deploy.md#reverse-proxy): nginx, Caddy, and serving
under `/rohy/` or at the root. The nginx template is
[`deploy/nginx/rohy.conf.example`](https://github.com/mohsaqr/rohySimulator/blob/main/deploy/nginx/rohy.conf.example).

## TLS

[Guide section](operator/deploy.md#tls): Let's Encrypt, or a self-signed
certificate for a LAN host.

## Environment reference

[Guide section](operator/deploy.md#environment-reference) for the variables
that matter in production, and the generated
[configuration reference](reference/config/index.md) for all of them.

## Deploy verification & live monitoring

[Guide section](operator/deploy.md#deploy-verification--live-monitoring):

```bash
sudo deploy/preflight.sh                              # before a restart
scripts/smoke.sh https://your-host/rohy               # quick check
scripts/tech-test.sh https://your-host/rohy           # full check
```

The same section covers the Oyon contract probe. Logs and health endpoints are
in [Observability](operator/observability.md).

## Retention

[Retention & purges](operator/retention.md).

## Backups

[Backup & restore](operator/backup-restore.md), for systemd and Docker. When
something has already gone wrong, start with the
[incident playbooks](operator/incidents.md).

## Postgres readiness

Rohy runs on SQLite only.
[Guide section](operator/deploy.md#postgres-readiness).

## Security

[Guide section](operator/deploy.md#security), and the
[hardening checklist](security/hardening.md).

## Multi-user setup

[Guide section](operator/deploy.md#multi-user-setup): the first administrator,
roles, tenants and cohorts.

## Disabling features

[Guide section](operator/deploy.md#disabling-features).
