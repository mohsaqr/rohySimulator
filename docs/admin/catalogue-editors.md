# Lab & medication editors

Use the catalogue editors to add and curate the lab tests and medications
trainees can order. **Two surfaces sit over the same data** for the duration
of the catalogue migration. Pick the right one for the task.

## The two surfaces

| Surface | Where | Who | Scope behavior |
|---|---|---|---|
| `/api/master/*` | Legacy settings editors | writes need a platform admin (an admin in the platform tenant) | Scope-blind: writes are global. |
| `/api/catalogue/*` | Scope-aware catalogue | authenticated users | Scope-aware: students may add to their own scope; search proxies live here. |

The editors are **Settings → Lab Database** and **Settings → Medications**.
The Lab Database editor writes through `/api/labs/*`, which also requires a
platform admin. Endpoints:
[catalogue API reference](/reference/api/catalogue) and the
`master/*` endpoints in the [admin API reference](/reference/api/admin).

## The scope model

Every catalogue row has a **scope** that decides who can see and edit it:

```text
platform  →  tenant  →  user  →  session
```

- **platform**: visible to all tenants. Granted **only** to admins via
  the `/promote` path. Shown as the **Curated** / **Platform** badge.
- **tenant**: visible to everyone in the tenant. Requires **educator**
  rank or higher in the same tenant. Shown as the **Tenant** badge.
- **user**: visible only to the creator. The default scope for every
  write by anyone. Shown as the **My** badge.
- **session**: transient; purged when the session ends.

A write is pinned to **user** scope unless the caller has the rank to
elevate it. Elevating to **tenant** requires educator+. Reaching **platform**
requires the `/promote` path.

## Who can edit a row

Edit/delete authority is centralized (`canMutate()`); a row is mutable if
**any** of these hold:

- You created it (`created_by` is you), **or**
- It is **tenant**-scoped and you are educator+ in that same tenant,
  **or**
- It is **platform**-scoped and you are an admin.

The UI shows an edit affordance only when you can mutate the row, so a
greyed/absent edit button on a Curated row is expected for non-admins.

## Add or edit a lab test

1. Open **Settings → Lab Database**.
2. Use **Add Test** to create one, or pick a row to edit.
3. Set the fields: test name, group, category (male, female or both),
   normal minimum and maximum, unit, and optional normal sample values.
   Turnaround is not set here; educators set it per case (see
   [Platform settings](/admin/platform-settings)).
4. Save. You can also **Import Lab Tests from CSV** for bulk loads.

## Add or edit a medication

1. Open **Settings → Medications**.
2. Search for an existing entry or add a new one. The scope-aware
   surface can look a drug up in RxNorm and the openFDA drug labels. On a
   server that holds these registers the search needs no internet connection.
3. Edit the fields you need and **Save**. The **scope badge** on each row
   tells you whether it is **Curated/Platform**, **Tenant**, or **My**.

::: tip Default to narrow scope
Leave new entries at **user** scope unless the whole tenant needs them.
Promote to **tenant** only when a class will rely on it, and reserve
**platform** for cross-tenant clinical content (admin only).
:::
