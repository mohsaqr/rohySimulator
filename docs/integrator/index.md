---
title: "Building on Rohy"
description: "Developer guide to Rohy: architecture, API authentication, embedding the talking avatar, adding LLM and speech providers, plugins and translation review."
---

# Building on Rohy

For the **integrator / developer** — calling the API, embedding, extending.

## In this section

| Page | What it covers |
|---|---|
| [Architecture seams](/integrator/architecture) | Request path, the parts you can't see from one file |
| [API authentication](/integrator/api-auth) | JWT/cookie, CSRF, token revocation |
| [Embedding the avatar kit](/integrator/embedding) | `../talking-avatars` (workspace-sibling repo) in a third-party app |
| [Adding a TTS/LLM provider](/integrator/providers) | The async-iterator service contract |
| [Knowledge base](/integrator/knowledge-base) | One searchable SQLite record of commits, releases, bugs and docs |
| [Contributing & tests](/integrator/contributing) | Test split, coverage ratchet, conventions |
| [Vendored packages](/integrator/vendored-packages) | Packages copied from their own repos, and the stamp that tracks them |
| [Translation review (XLIFF)](/integrator/i18n-review) | Status sidecar, XLIFF 1.2 export/import for native reviewers |

See also the generated [API reference](/reference/api/) and
[data model](/reference/data/).
