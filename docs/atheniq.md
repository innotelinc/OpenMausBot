# AthenIQ in OpenMaus

OpenMaus shows the institute and lets staff run it: the public site at
`atheniq.institute`, the catalog and the LMS at `atheniq.courses`, and
admissions, students and registrations at `registrar.atheniq.institute`.

It does that through **atheniq-mcp**, a small service that holds the institution
service token. OpenMaus holds one bridge token and never the institution
credential, so the renderer cannot leak what it never sees.

```
OpenMaus (bot.innotel.site)
   │  ATHENIQ_MCP_URL + ATHENIQ_MCP_TOKEN
   ▼
atheniq-mcp  ──  ATHENIQ_ADMIN_TOKEN  ──►  institution service  (/api/admin/*)
   │                                        atheniq.institute + registrar
   └──────────  OPENEDX_URL  ─────────────►  atheniq.courses (Open edX public catalog)
   └──────────  OPENCO_MCP_TOKEN  ────────►  OpenCompany (design brief → web design team)
```

## Configuration

On the institution service (the AthenIQ container):

| Variable | Purpose |
| --- | --- |
| `ATHENIQ_ADMIN_TOKEN` | Enables `/api/admin/*`. At least 24 characters. Unset hides the API entirely (404). |

On atheniq-mcp:

| Variable | Purpose |
| --- | --- |
| `PORT` | Default `8811`. |
| `ATHENIQ_MCP_TOKEN` | The bearer token OpenMaus and MCP clients present. Unset means loopback only. |
| `ATHENIQ_ADMIN_URL` | The institution service, e.g. `https://registrar.atheniq.institute`. |
| `ATHENIQ_ADMIN_TOKEN` | The same value set on the institution service. |
| `OPENEDX_URL` | `https://atheniq.courses`. Optional; the LMS tools explain when absent. Read-only: Open edX has no REST authoring endpoint, so the three `atheniq_lms_*` authoring tools name Studio instead of faking a write. |
| `OPENCO_MCP_URL`, `OPENCO_MCP_TOKEN` | Optional. Enables "brief the design team". |
| `ATHENIQ_DESIGN_DEPARTMENT` | Department name to brief, default `Web Design`. |
| `ATHENIQ_SITE_URL`, `ATHENIQ_COURSES_URL`, `ATHENIQ_REGISTRAR_URL` | Links shown in the screen. |

On the OpenMaus server:

| Variable | Purpose |
| --- | --- |
| `ATHENIQ_MCP_URL` | `http://<atheniq-mcp>:8811` (a `/mcp` suffix is accepted). |
| `ATHENIQ_MCP_TOKEN` | The bearer token. |
| `ATHENIQ_CONSOLE_URL` | Optional "open registrar" link; falls back to `ATHENIQ_REGISTRAR_URL`. |

## What staff can do from OpenMaus

Sidebar → **Institution**. Owner/admin only; a guest session never sees it.

- **Website** — the announcement bar, the home hero, its note and the admissions
  contact. Saved to the institution's `site.json` and rendered on the next
  request. Empty fields restore the published copy.
- **Courses** — create a catalog course, publish, archive or remove it, and check
  the catalog against the courses atheniq.courses actually serves.
- **Admissions** — read the queue, admit or decline. Admitting issues the student
  number, portal account and `@atheniq.institute` mailbox; the temporary password
  is shown once, in this screen, and never stored.
- **Students** — the roster with enrollments, register a student in a course,
  complete a registration with a grade, and reset access.
- **Overview → Public site work** — writes one task for the web design team in
  OpenCompany (department `Web Design`, or the closest design-titled employee)
  with the pages and the acceptance test.

## MCP

atheniq-mcp speaks MCP over HTTP at `POST /mcp` and offers 20 tools
(`atheniq_snapshot`, `atheniq_site_update`, `atheniq_course_*`,
`atheniq_application_decide`, `atheniq_student_*`, `atheniq_lms_*`,
`atheniq_design_brief`). Add it to any MCP client:

```json
{
  "mcpServers": {
    "atheniq": {
      "type": "http",
      "url": "http://127.0.0.1:8811/mcp",
      "headers": { "Authorization": "Bearer $ATHENIQ_MCP_TOKEN" }
    }
  }
}
```

The REST surface mirrors the tools for screens: `GET /atheniq` (one snapshot) and
`POST /atheniq/action` (an allow-listed action). Both require the bearer token.

## Deploying it durably

The integration is only as durable as the three places it is configured:

- **Coolify apps.** `openmausbot` carries `ATHENIQ_MCP_URL`, `ATHENIQ_MCP_TOKEN`,
  `OPENCO_MCP_URL` and `OPENCO_MCP_TOKEN`; the `atheniq` (institution) app carries
  `ATHENIQ_ADMIN_TOKEN` and `LMS_BASE_URL`. They are stored on the app records, so
  a Coolify redeploy regenerates them rather than dropping them.
- **atheniq-mcp is not a Coolify resource.** It is defined once in
  `/opt/atheniq/deploy/atheniq-mcp.compose.yml`, reads its secrets from
  `/etc/atheniq/atheniq-mcp.env` (root, mode 0640), and is started on boot by
  `atheniq-mcp.service`. Change it with
  `docker compose -f /opt/atheniq/deploy/atheniq-mcp.compose.yml up -d --build`;
  `systemctl restart atheniq-mcp` reapplies the definition.
- **Images are pinned.** They are published to `registry.innotel.tech`:
  `openmausbot:atheniq-20261207e`, `atheniq-institution:evo-20261207` and
  `atheniq-mcp:20261207`. The `openmausbot` Coolify app pulls the bot tag; the
  `atheniq` app runs `docker-compose.runtime.yml` from `atheniq-evo`, which names
  the institution tag. A Coolify redeploy therefore reproduces what is live
  rather than rebuilding a branch or pulling upstream.
- **Source.** `innotelinc/atheniq-runtime` holds the deployed institution and
  atheniq-mcp sources, their tests and the compose/systemd files. `atheniq-evo`
  carries the same admin API, site settings and catalog decision (90 tests).
  The live image is now `atheniq-institution:evo-20261207`, built from
  `atheniq-evo` through its verify gate (165 tests, four pins recorded in
  `/health`). The earlier runtime snapshot remains as the rollback image.
- **The bot image was rebuilt too.** `openmausbot:atheniq-20261207e`
  (`sha256:9cf0092e6461202f271fb97f0c511034541f3585f0aac0f42b8c2d7ce41626c2`)
  is upstream v0.1.198 plus this work, built from the fork's `Dockerfile` on
  `main` (`afded62fb`) and tagged `SOURCE_COMMIT=afded62fb`; it replaced the
  earlier `atheniq-20261207b` and is what `bot.innotel.site` answers from. Its
  stopped predecessor is kept as `2yy0lwjfzhiiqvoehngl3tgy-prev-20261207h`; the
  older `prev-*` containers were removed, so a rollback is one `docker run`
  away from that one image. The
  Company screen's Recent activity shows a time rather than `Invalid Date` (the
  bridge calls that field `createdAt`, and the row read `at`).

## Reconciling the catalog with the LMS

The registrar's catalog is the record of record; `atheniq.courses` is what is
being taught. They need not match, but each difference has to be *decided*, or
the courses page raises the same warning forever.

`POST /api/admin/courses/decisions` takes a patch — send `pending`, `external`,
both, or one at a time — and persists it in `catalog.json`:

```json
{ "pending": ["AI101"], "external": ["ACCT201"], "by": "registrar@atheniq.institute" }
```

- `pending` — catalog codes deliberately not built at the LMS yet (planned in
  Studio). They leave `unexplained`.
- `external` — LMS codes deliberately outside this catalog. They leave
  `unexpected` and are listed as `excluded`.

`GET /api/admin/snapshot` therefore returns `sync.unexplained` and
`sync.unexpected` as the only differences that still need someone's attention.
The registrar's **Courses** page offers the same two decisions as buttons.
On 2026-12-07 the live picture was decided as 13 catalog courses awaiting Studio
and 100 LMS courses outside the catalog; nothing is imported or deleted by that
decision.

## What was checked on the live install

- `bot.innotel.site` runs `openmausbot:atheniq-20261207e`
  (`sha256:9cf0092e6461202f271fb97f0c511034541f3585f0aac0f42b8c2d7ce41626c2`),
  `main` built on upstream v0.1.198. A paired browser read the Institution and
  Company screens there: the catalog line says 0 of 13 live and 13 missing from
  the LMS, the drift line says 100 only in the LMS, and the authority badge reads
  *Internal only*. The surfaces are English only, by the owner's decision: no
  language pack carries these strings, and `src/locales/{pt-br,de}.json` are left
  as upstream has them rather than gaining institution, company or sidebar copy.
  `grep Institui dist/assets/pt-br-*.js` in the image finds nothing, so a device
  that asks for Portuguese cannot be served the screen in it.
- That read found one defect and it is fixed: every row in the Company screen's
  **Recent activity** showed `Invalid Date`, because the bridge names that
  timestamp `createdAt` and the row read `at`. The rebuilt image shows the times.
- The English-only build was read the same way, in a browser set to German with
  `omb-language=pt-br` saved: the workspace (Inbox, Institution, Company) drew in
  English, and Settings → General had no language row — only the *Typing* group's
  two Enter-key rows. The stored server language is `en` too, so an unset choice no
  longer falls back to the browser.
- `atheniq.institute` answers `evo-20261207` with its build stamp (165/165 tests,
  four pins), and `npm run check:live-stamp` in `atheniq-evo` compares that stamp
  with the tag the compose file pins.

## Boundaries

- This install is English only. `src/lib/english-only.ts` (`ENGLISH_ONLY = true`, the same shape as
  `simple-only.ts`) removes the language row from Settings, and `pageLanguage` in
  `src/lib/language-preference.ts` answers `en` for every page, so a saved choice or a German browser
  still draws the Institution and Company screens from the English source. Presence reports `en` too.
  Setting the constant to `false` restores the upstream behaviour, and the two startup tests in
  `language-preference.test.ts` document that this build starts in English. The group headings say
  *Typing* (and *Notifications* in Simple) rather than naming a language there is none to pick, and
  `src/lib/english-only.test.ts` pins the switch so CI names the build whose behaviour changed.

- OpenMaus does not store the registrar password or the Open edX session; the LMS
  is read through its public catalog endpoint only.
- The screen allowlist in `server/routes/atheniq.ts` is the only set of actions a
  browser session can request; atheniq-mcp repeats the check.
- The entity that decides an admission, a seat and a grade is the institution
  service. This integration adds a surface, not a second authority.
