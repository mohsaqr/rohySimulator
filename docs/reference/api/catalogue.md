# catalogue API

> **Generated file — do not hand-edit.** Produced from `server/routes/*.js`
> by `scripts/docs-gen/gen-api.mjs`. Regenerate with `npm run docs:gen:api`.

20 endpoints. All paths are
relative to the `/api` base. See the [API index](./index.md) for the auth
model.

| Method | Path | Auth | Source |
|--------|------|------|--------|
| `GET` | `/api/catalogue/` | `authenticateToken` | `server/routes/catalogue.js:650` |
| `POST` | `/api/catalogue/` | `authenticateToken` | `server/routes/catalogue.js:671` |
| `DELETE` | `/api/catalogue/:id` | `authenticateToken` | `server/routes/catalogue.js:720` |
| `PUT` | `/api/catalogue/:id` | `authenticateToken` | `server/routes/catalogue.js:699` |
| `GET` | `/api/catalogue/:id/items` | `authenticateToken` | `server/routes/catalogue.js:737` |
| `POST` | `/api/catalogue/:id/items` | `authenticateToken` | `server/routes/catalogue.js:756` |
| `DELETE` | `/api/catalogue/:id/items/:itemId` | `authenticateToken` | `server/routes/catalogue.js:778` |
| `GET` | `/api/catalogue/lab-tests` | `authenticateToken` | `server/routes/catalogue.js:462` |
| `POST` | `/api/catalogue/lab-tests` | `authenticateToken` | `server/routes/catalogue.js:491` |
| `DELETE` | `/api/catalogue/lab-tests/:id` | `authenticateToken` | `server/routes/catalogue.js:565` |
| `PUT` | `/api/catalogue/lab-tests/:id` | `authenticateToken` | `server/routes/catalogue.js:533` |
| `POST` | `/api/catalogue/lab-tests/:id/promote` | `authenticateToken, requireAdmin` | `server/routes/catalogue.js:585` |
| `GET` | `/api/catalogue/lab-tests/search` | `authenticateToken` | `server/routes/catalogue.js:608` |
| `GET` | `/api/catalogue/medications` | `authenticateToken` | `server/routes/catalogue.js:250` |
| `POST` | `/api/catalogue/medications` | `authenticateToken` | `server/routes/catalogue.js:281` |
| `DELETE` | `/api/catalogue/medications/:id` | `authenticateToken` | `server/routes/catalogue.js:363` |
| `PUT` | `/api/catalogue/medications/:id` | `authenticateToken` | `server/routes/catalogue.js:327` |
| `POST` | `/api/catalogue/medications/:id/promote` | `authenticateToken, requireAdmin` | `server/routes/catalogue.js:384` |
| `GET` | `/api/catalogue/medications/label` | `authenticateToken` | `server/routes/catalogue.js:444` |
| `GET` | `/api/catalogue/medications/search` | `authenticateToken` | `server/routes/catalogue.js:413` |
