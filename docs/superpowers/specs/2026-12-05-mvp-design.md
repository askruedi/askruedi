# ruedi MVP

Status: implemented on branch `mvp`, 2026-12-06

## Summary

ruedi's first deliverable is a complete, running application: a Kotlin/Quarkus server with
a React app, in which people and AI agents create and manage workspaces, people and software
systems. It proves every platform capability later work depends on, using the thinnest real
slice of the domain. The backend is built first; that is the order of work, not the scope.

One build produces one Docker image (or a fat jar). The application serves a REST API under
`/api`, an MCP server under `/mcp` and a React app under `/`. It stores its data in SQLite,
MySQL or PostgreSQL, chosen at startup, and is configured through `RUEDI_*` environment
variables or a yml file.

The decisions that shape everything else:

- **Data access is JetBrains Exposed on a connection pool that ruedi creates itself.**
  Quarkus's datasource extensions are not used, because they fix the database kind at
  build time.
- **Schema changes are Flyway scripts written once per database.** A test keeps the three
  sets in step.
- **The repository has two parts:** `backend` (the server) and `frontend` (the React app).
  Inside the backend each domain module is a package that owns its tables, REST resources
  and MCP tools.
- **REST and MCP are two thin front doors onto the same services,** so they cannot apply
  different rules.
- **The app at `/` is a real app on a modern React stack,** with a
  three-pane layout but no diagram canvas yet. Its look stays neutral until the design
  session.
- **The unverified parts were proven while building.** The results are under "What building
  proved".

## Why

ruedi (askruedi.com) will be an open-source, AI-native software and enterprise architecture
tool. Its first core feature is creating, managing and visualising C4 models. Architects use
it through a browser; AI agents use it through MCP and are first-class users.

Logo and visual design are the subject of a separate design session. Before that session is
worth having, the platform has to exist, work end to end and be trusted. This MVP therefore
puts capabilities before features: a configurable database with migrations, a REST API, an
MCP server, a working React app, configuration and a modular code base. Person
and Software System are in scope because they are the smallest part of C4 that exercises all
of these.

## Goals

1. One artifact, a Docker image or a fat jar, serves the UI at `/`, REST at `/api` and MCP
   at `/mcp`.
2. The database is chosen at startup: SQLite (default, a single file), MySQL or PostgreSQL.
   Started with no configuration at all, ruedi creates a SQLite file and works.
3. The schema is versioned. Flyway migrations run at startup.
4. Configuration comes from `RUEDI_*` environment variables or a yml file.
5. REST offers create, read, update, delete and paged, sorted, filtered lists for Workspace,
   Person and Software System, described by OpenAPI.
6. MCP offers the same capabilities to agents and can be switched off in configuration
   without rebuilding.
7. In the React app at `/`, a person can create, edit and delete workspaces, people and
   software systems, and can see how to connect an agent.
8. The code is modular: adding the next module (Views, ADR, Technology) does not require
   editing `model`.
9. Nothing contradicts the C4 model as published on c4model.com.
10. The automated tests run against all three databases.
11. The whole chain is proven to work by a browser test that goes through the UI, the API,
    MCP and the database.

## Non-goals for this MVP

- Containers, components, relationships, views and diagrams, ADRs, the technology module.
  The data model must not block them, but none is built.
- Named groups of people and systems, such as the "Big Bank" boundary in the official C4
  example. The MVP records inside or outside the organisation as an attribute; groups arrive
  with landscape views.
- Authentication, users and permissions. The MVP is unauthenticated.
- Visual design and branding. The app's look stays neutral.
- The diagram canvas. It needs stored positions, which belong to the Views module.
- In the app: a command palette, undo, keyboard shortcuts, themes and translations.
- A native (GraalVM) executable. ruedi runs on the JVM.
- Import and export, change history and undo, live updates, batch operations, in-app AI chat.
- A CI pipeline. It is the obvious next step but was not asked for.

## Anti-goals

These would make the MVP a failure even if it technically worked:

- The model stores anything that belongs to a diagram, such as positions or colours.
- REST and MCP reach the database by different paths and drift apart in what they allow.
- Module code contains database-specific branches.
- Rules that only warn. Whatever ruedi enforces, it enforces as an error. What C4 merely
  recommends, such as a description on every element, is guidance for people and agents and
  is not enforced.
- The MCP surface mirrors REST one to one and floods an agent's context. a tool
  list of 40 tools reaches 82 KB; ruedi should stay near ten.

## Constraints found during research

| Area | Finding | Consequence |
| --- | --- | --- |
| Quarkus | The scaffold is on Quarkus 4.0.1 (released December 2026). It needs Java 21 or later (25 recommended) and Gradle 9.6 or later, and its BOM pins Kotlin 2.4.20. | Build with the Java 25 toolchain. Local default `java` is 21; 25.0.2 is installed through SDKMAN. |
| Datasources | `quarkus.datasource.db-kind` is fixed at build time. | One build for three databases cannot use a single Quarkus datasource. |
| SQLite | The Quarkiverse SQLite extension was last released in October 2024 for Quarkus 3. | ruedi does not depend on it. |
| MCP | In the Quarkus MCP server extension, `http.enabled` and `http.root-path` are fixed at build time. The platform BOM pins extension version 2.1.0. | The runtime switch is ruedi's own code. |
| Exposed | Current version is 1.6.1, in packages `org.jetbrains.exposed.v1.*`. Versions before 1.5.1 have a published SQL injection flaw. It manages its own transactions and has no Quarkus integration. | Pin 1.6.1 or later. Quarkus's `@Transactional` is not used. |
| Scaffold | It is set up for Java, carries H2 and SQL Server drivers, has no SQLite driver, and includes the OIDC extensions. | See "Calls made for you to check". |
| Frontend | The reference tool's UI is React 19, Tailwind 4, shadcn/Radix components and React Flow. | `/` uses that stack. |
| Licences | Exposed, Flyway, HikariCP and Quarkus are Apache-2.0. Tailwind and React Flow are MIT. | Nothing restricts ruedi's own licence choice. |

## Approaches considered

### Data access

All three options below sit on top of the same question of how to reach one of three
databases; they differ in what the module code is written against.

- **Hibernate 8 with three persistence units.** This is the route Quarkus documents for
  several database kinds in one build. It rules out Panache, fits Kotlin awkwardly, and puts
  the default database on the least proven parts: Hibernate 8 is still a release candidate
  in Quarkus 4.0.1 and the SQLite dialect is community-maintained.
- **jOOQ.** Typed SQL with the dialect chosen at runtime, and SQLite, MySQL and PostgreSQL
  all first-class. It needs generated or hand-written table definitions and more mapping
  code per entity.
- **Exposed (chosen).** Tables are plain Kotlin objects with no code generation. The dialect
  follows the connection. Its migration utilities can compare table definitions with a live
  database, which gives ruedi a test that the three migration sets agree.

The product owner asked for a choice between jOOQ and Exposed and leaned towards Exposed
because it does more of the lifting and rules out a class of SQL mistakes. Claude had first
recommended Hibernate and dismissed Exposed over its separate transaction handling. That
objection only mattered with an ORM in the picture, so the choice is Exposed. jOOQ remains
the fallback if the spike shows Exposed failing on SQLite.

### Reaching the database

- **ruedi creates its own pool (chosen).** At startup `core` reads `ruedi.db.*`, builds one
  pooled `DataSource`, runs Flyway on it and hands it to Exposed. There is one code path,
  the database kind is a pure runtime setting, and adding a fourth database later means a
  driver and a folder of migrations. The cost is that Quarkus's database conveniences
  (Dev Services, the Flyway extension, the built-in health check) are not available and
  ruedi provides the small replacements itself.
- **Three named Quarkus datasources, one switched on.** This is the documented Quarkus
  pattern. It triples the configuration, needs a mapping from `ruedi.db.kind` to three
  activation flags, and still needs a workaround for SQLite. It is the fallback if plain
  Flyway cannot find its scripts inside Quarkus's packaging.
- **One build per database.** Rejected: it contradicts a single image.

### Modularity

"Modular" means compile-time boundaries, with every module shipped in every build. Modules
that can be switched off per deployment, or supplied by third parties, were considered and
left out: both need machinery that is better designed once two or three modules exist.
Nothing in this design prevents either later.

## Design

### Repository layout

```
ruedi/
├── settings.gradle.kts, gradlew        the Gradle root; its two subprojects are below
├── backend/     the server: one Gradle project. Quinoa builds the frontend and the backend serves it at /
├── frontend/    the React app (Vite, TypeScript); a Gradle subproject with no build logic of its own
└── docs/        this design and the design references
```

Inside the backend, modules are packages:

```
backend/src/main/kotlin/com/askruedi/
├── core/      configuration, database layer, workspaces, error and paging conventions, MCP plumbing
└── model/     the Model module: domain, persistence, rest, mcp
backend/src/main/resources/db/migration/{sqlite,mysql,postgres}/
```

`model` may use `core`; `core` never uses `model`. `views`, `adr` and `technology` will
later be packages beside `model`.

### Database layer (`core`)

At startup, in this order:

1. Read `ruedi.db.*` and build the JDBC URL for the configured kind.
2. Create one HikariCP pool. The driver class is named explicitly, so driver discovery does
   not depend on Quarkus's class loaders.
3. Run Flyway on the pool, with scripts from `classpath:db/migration/<kind>`.
4. Call `Database.connect(dataSource)` and keep the resulting Exposed `Database` as an
   application-scoped bean.

On shutdown, including a dev-mode reload, the pool is closed.

For SQLite the pool sets write-ahead logging, a busy timeout and foreign-key enforcement on
every connection, and creates the parent directory of the file if it is missing.

**Transactions.** `core` exposes a small helper, in spirit `db.tx { }` and `db.read { }`,
which wraps Exposed's `transaction`. Services are the transaction boundary. REST resources
and MCP tools never open a transaction; they call a service. All handlers are blocking and
run on worker threads.

**Migrations.**

- Each module ships its own scripts, in its own jar, under the three kind folders.
- There is one history table for the whole application, `ruedi_schema_history`.
- Versions are timestamps, for example `V202612051200__core_create_workspace.sql`, so that
  scripts from different modules never collide and always apply in the order they were
  written.
- Every version exists in all three folders with the same name.

Three tests keep this honest. The first checks that the three folders contain identical
sets of versions. The second migrates each database and asserts that Exposed's
`MigrationUtils.statementsRequiredForDatabaseMigration` returns nothing for all tables.
That catches missing tables, columns and indexes, but its detection of type differences is
limited, so the third runs the repository tests against each database to cover types.

**Health.** A readiness check runs a trivial query, exposed through Quarkus's health
endpoint for the Docker health check.

**Supported versions.** SQLite as bundled with its driver, MySQL 8.4 or later, PostgreSQL 16
or later. MariaDB is not supported in the MVP: it is in practice a fourth dialect and would
add a fourth set of migrations and a fourth leg to the tests.

### Data model

Two tables in this MVP.

`workspace`, owned by `core`:

| Column | Notes |
| --- | --- |
| `id` | UUID stored as a 36-character string; primary key |
| `key` | short handle used in URLs and by agents, for example `acme`. Lowercase letters, digits and hyphens, 2 to 64 characters, unique, never changes after creation. See "Workspace keys" below. |
| `name` | required |
| `name_key` | the name in normalised form, see "Names" below |
| `description` | optional |
| `created_at`, `updated_at` | UTC |
| `version` | integer, increased on every update |

`model_element`, owned by `model`:

| Column | Notes |
| --- | --- |
| `id` | UUID string; primary key |
| `workspace_id` | foreign key to `workspace`, deleting a workspace deletes its elements |
| `kind` | `person` or `software_system`; fixed at creation |
| `name` | required, at most 255 characters |
| `name_key` | the name in normalised form; unique within workspace and kind |
| `description` | optional, at most 2,000 characters |
| `external` | `true` or `false`: whether it is outside the organisation the workspace describes. Applies to people and software systems alike. Defaults to `false`. |
| `created_at`, `updated_at`, `version` | as above |

**Rules enforced in the MVP.** Each is an error when broken, through REST and MCP alike:

1. `kind` is `person` or `software_system` and cannot change after creation.
2. People and software systems are top-level. Nothing in the MVP can be given a parent.
3. `name` is required, is not blank after trimming, is at most 255 characters and is unique
   within its workspace and kind, by the rule under "Names" below.
4. `external` is `true` or `false`.
5. `description`, when given, is at most 2,000 characters.

A workspace's name and description have the same two length limits.

**Workspace keys.** If no key is supplied, ruedi derives one from the name: lowercase, with
every run of other characters turned into one hyphen. If the result is already taken, is
longer than 64 characters, or has fewer than two usable characters, creation fails with a
validation error on `key`. The error asks for an explicit key and, for a collision, suggests a free one. ruedi
never picks a different key silently, because the key is permanent. The create forms in the
app show the key, filled in from the name and editable.

**One table for all element kinds.** Person and Software System share every field, and so
largely will Container and Component. Relationships and view membership will later need to
point at "any element" with one foreign key, which a table per kind cannot give. The API
still presents people and software systems as separate, typed resources.

**Only what this slice needs.** `parent_id` and `technology` arrive with containers. Adding
them will be the first real exercise of the migration mechanism.

**Names.** Two names are the same if they are equal after trimming and lowercasing, so `CRM`
and `crm` cannot both exist as software systems in one workspace. ruedi computes that
normalised form itself and stores it in `name_key`. Uniqueness, text search and sorting by
name all use `name_key`, so the databases only ever compare exact strings. That is what
makes the behaviour identical on all three, including for non-English letters, where their
own case handling differs. Names are stored and shown as typed. Workspace names need not be
unique, because the `key` already is.

**Concurrent edits.** Every row has its own `version`. The rules are the same through REST
and MCP:

- Every update must carry the version it was based on. A missing version is a validation
  error.
- A version other than the stored one is rejected with `stale_version`. The error includes
  the current record, so the caller can retry without another read.
- Deletes do not check the version.

The version is per entity on purpose. One counter per workspace is not used, so moving
a box on a diagram conflicts with an unrelated model edit.

### How the design follows C4

The whole of c4model.com was read for this design: the abstractions, diagrams, notation,
checklist, tooling and both FAQs. The official example diagrams were examined as well,
because the site's text alone does not say how inside and outside are shown.

| What C4 says | What ruedi does |
| --- | --- |
| "A software system is the highest level of abstraction." | Software systems have no parent. A workspace is a container for a model, like a file; it is not a C4 abstraction. |
| People (actors, roles, personas, named individuals) use software systems. They are not part of the containment hierarchy. | Person is a top-level element and can never have children or a parent. |
| Every element should have a name, an explicit type and a short description. Technology is specified for containers and components. | Name and kind are required. Description is optional in the model, because C4 words it as a recommendation; the agent guide asks for one on every element. Person and Software System have no technology field. |
| People and software systems are inside or outside the organisation being described. In the official landscape example, bank staff and the bank's systems sit inside a "Big Bank" boundary, while the customer and a cloud email service sit outside it. The context example shows the same elements without drawing the boundary, so this is a fact about the element and not about a diagram. | Person and Software System both carry `external`: `internal` or `external`. Which system a diagram has in scope is a separate matter and will belong to the view. |
| "Think about the software architecture model as being a data structure that you can visualise in different ways." | The Model module stores no geometry or styling. Views will reference elements. |
| The abstractions are a fixed hierarchy. Adding levels is "an advanced manoeuvre". Product domains, bounded contexts, business capabilities and teams are not software systems. | `kind` is a closed list. There is no "custom" kind. The agent guide repeats what a software system is not. |
| Relationships are unidirectional and labelled. | Not built yet. Every element is addressable by one id, so relationships can be added without reshaping the model. |

### REST API

All resources live under `/api`. The path is fixed at build time.

| Method and path | Purpose |
| --- | --- |
| `GET`, `POST /api/workspaces` | list, create |
| `GET`, `PUT`, `DELETE /api/workspaces/{workspace}` | one workspace, addressed by its `key` |
| `GET`, `POST /api/workspaces/{workspace}/model/people` | list, create |
| `GET`, `PUT`, `DELETE /api/workspaces/{workspace}/model/people/{id}` | one person |
| `GET`, `POST /api/workspaces/{workspace}/model/software-systems` | list, create |
| `GET`, `PUT`, `DELETE /api/workspaces/{workspace}/model/software-systems/{id}` | one software system |
| `GET /api/info` | ruedi version, database kind, whether MCP is on, and its address |
| `GET /api/openapi` | the OpenAPI document |

The module name is part of the path, so each module owns a clear part of the API.

- **Lists** accept `page`, `size`, `sort` (for example `name,asc`), `q` for text search and
  `ids` for fetching several records at once. `page` starts at 1; `size` defaults to 25 and
  may not exceed 200. People and software systems can also be filtered by `external`. Lists
  return
  `{ "items": [...], "total": 42, "page": 1, "size": 25 }`.
- **Updates** use `PUT`, which replaces every editable field and must carry `version`. The
  body has the shape of the record that `GET` returns, so a caller can read, change and send
  back. Fields that cannot change (`id`, a workspace's `key`, an element's `kind`) may be
  included and must then equal the stored values. `createdAt` and `updatedAt` may be
  included and are ignored.
- **Errors** follow RFC 9457 problem details and add a stable `code`, such as
  `validation_failed`, `not_found`, `name_taken` or `stale_version`, plus per-field messages.
- **Unknown fields** in a request are rejected. Dropping them silently, which hides
  typos from agents.
- **JSON** is handled by kotlinx.serialization, as in the scaffold.

### MCP server

The Quarkus MCP server extension provides Streamable HTTP at `/mcp`, in the version the
Quarkus platform pins.

**Runtime switch.** `ruedi.mcp.enabled` defaults to true. When it is false, a route that
`core` registers ahead of the MCP routes answers 404 for `/mcp` and everything below it.

**Tools.** About ten, generic over element kind so the list does not grow with every kind:

| Tool | Purpose |
| --- | --- |
| `modeling_guide` | what a ruedi model contains and the C4 rules it enforces |
| `workspace_list`, `workspace_create`, `workspace_update`, `workspace_delete` | workspaces |
| `model_outline` | the whole model of a workspace in a compact form, for orientation |
| `element_get` | one element in full |
| `element_create`, `element_update`, `element_delete` | elements. Create takes `kind`, name, description and `external`; update can change everything except `kind`. |

- Tools call the same services as the REST resources.
- `workspace_update` and `element_update` change only the fields they are given, so an agent
  does not have to repeat a whole record. They must carry `version`, and they run the same
  service operation as REST's `PUT`.
- `workspace_list`, `model_outline` and `element_get` include each item's version, so an
  agent never needs an extra read before an edit.
- Unknown arguments are rejected with `validation_failed`, as unknown fields are in REST.
  This matters most for updates, where a misspelled argument would otherwise be ignored and
  the call would still succeed.
- Tool errors carry the same `code` as REST errors.
- Results are compact JSON, serialised by ruedi with the same serializer as REST.
- Each module registers its own tools and contributes its own section to `modeling_guide`.
  The guide's lists of kinds and rules are generated from the constants the code enforces.
- Delete tools are marked as destructive.

A batch operation with a dry run, which is a good idea, belongs with
relationships and is not in this MVP.

### Configuration

Every `ruedi.*` setting is a runtime setting.

| Key | Environment variable | Default | Meaning |
| --- | --- | --- | --- |
| `ruedi.db.kind` | `RUEDI_DB_KIND` | `sqlite` | `sqlite`, `mysql` or `postgres` |
| `ruedi.db.path` | `RUEDI_DB_PATH` | `./data/ruedi.db` | SQLite file |
| `ruedi.db.host` | `RUEDI_DB_HOST` | `localhost` | MySQL, PostgreSQL |
| `ruedi.db.port` | `RUEDI_DB_PORT` | the kind's default | MySQL, PostgreSQL |
| `ruedi.db.name` | `RUEDI_DB_NAME` | `ruedi` | database name |
| `ruedi.db.username`, `ruedi.db.password` | `RUEDI_DB_USERNAME`, `RUEDI_DB_PASSWORD` | none | credentials |
| `ruedi.db.url` | `RUEDI_DB_URL` | none | a full JDBC URL; overrides host, port and name |
| `ruedi.db.pool-size` | `RUEDI_DB_POOL_SIZE` | a small per-kind default | connections |
| `ruedi.mcp.enabled` | `RUEDI_MCP_ENABLED` | `true` | MCP on or off |
| `ruedi.http.host`, `ruedi.http.port` | `RUEDI_HTTP_HOST`, `RUEDI_HTTP_PORT` | `0.0.0.0`, `8844` | listen address |

- **The yml file.** Exactly one file is read, the first of: the path named by
  `RUEDI_CONFIG`, `ruedi.yml` in the working directory, `config/ruedi.yml`. If `RUEDI_CONFIG`
  names a file that does not exist, startup fails and says so. The file uses the same keys,
  nested under `ruedi:`.
- **Precedence:** an environment variable beats the yml file, which beats the defaults.
- **Typos:** an unknown `ruedi.*` key in the yml file stops startup with a message naming it.
- **Spelling:** the PostgreSQL kind is `postgres` wherever ruedi names it: this setting, the
  migration folder and `/api/info`.
- **Scope:** only `ruedi.*` keys are part of ruedi's contract. Quarkus's own keys keep
  working as an escape hatch but are not documented or promised.

### Frontend

The frontend is one Vite, React and TypeScript project in `ui/`. The Quinoa extension builds
it during the Gradle build, downloads its own pinned Node, and serves the result at `/` with
client-side routing. `/api`, `/mcp` and Quarkus's own `/q` are excluded from that routing.

**Stack.** The app uses a common modern stack, so the
design session starts from the right base: React 19, Tailwind 4, shadcn components,
TanStack Query for data from the server, and resizable panels for the layout. The shadcn
components are generated with shadcn's own tool.
The look is the neutral shadcn default.

**Screens.**

| Route | What it is |
| --- | --- |
| `/` | Home: the list of workspaces with create, edit and delete; a card showing whether MCP is on and its address. |
| `/w/{workspace}/{module}` | One module of a workspace, in three panes, described below. `/w/{workspace}` leads to the first module. The selected element is part of the URL, so a link can point at it. |
| `?mcp` on any screen | A dialog with MCP status and address, and ready-to-copy instructions for connecting a client such as Claude Code. It opens from the top bar over whatever screen is showing; `/settings/mcp` redirects to it. |
| `?settings` on any screen | A dialog with the settings of the person using Ruedi, opened from the profile icon at the end of the top bar. The only setting so far is the colour mode: light, dark or system, kept in the browser. It closes like the MCP dialog; `/settings` redirects to it. The icon is where sign-in and the profile will go once Ruedi has authentication. |

**Modules in the UI.** A workspace is shown in one fixed frame: the top bar, a rail on the
far left with one entry per module, and three panes. The module chosen in the rail fills the
panes with its own things: a list on the left, its main area in the middle, the details of
the selection on the right. Model is the only module so far. Two places are shared between
modules. The details pane shows, below a thing's own fields, the sections other modules add
for it; none exists yet. The search in the top bar asks every module and opens a result in
the module it belongs to. A new module is one folder under `frontend/src/modules/` and one
line in `frontend/src/shell/modules.ts`.

The sketch below shows the three panes of the Model module; the rail sits to their left.

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ruedi   Acme ▾                                                    MCP   │
├────────────────┬─────────────────────────────────────┬──────────────────┤
│ Filter…        │ PEOPLE                              │ Software system  │
│                │ ┌───────────┐ ┌───────────┐         │                  │
│ PEOPLE       + │ │ Customer  │ │ Support   │         │ Name             │
│  Customer  ext │ │ external  │ │ internal  │         │ [Online Store  ] │
│  Support       │ └───────────┘ └───────────┘         │ Description      │
│                │ SOFTWARE SYSTEMS                    │ [              ] │
│ SYSTEMS      + │ ┌───────────┐ ┌───────────┐         │ External         │
│  Online Store  │ │ Online    │ │ Payment   │         │ (•) internal     │
│  Payment   ext │ │ Store     │ │ Provider  │         │ ( ) external     │
│                │ │ internal  │ │ external  │         │                  │
│                │ └───────────┘ └───────────┘         │ [Save] [Delete]  │
└────────────────┴─────────────────────────────────────┴──────────────────┘
```

- **Explorer, left.** The people and software systems of the workspace, with a filter, a
  marker on external ones and a button to add each kind.
- **Overview, middle.** The same elements as cards, grouped by kind as in the sketch, with
  internal ones before external ones and whether it is external shown on each card. It arranges itself
  and stores nothing. The diagram canvas will take this place
  once Views exist.
- **Inspector, right.** The selected element's name, description and whether it is external, with Save and
  Delete. Adding an element opens the inspector on an empty form.

Behaviour that applies on every screen:

- A validation error from the API is shown at the field it concerns.
- A stale version is reported as "changed elsewhere", with the option to reload.
- Deleting asks for confirmation and says what goes with it: deleting a workspace deletes
  its model.
- The types for API requests and responses come from the OpenAPI document, so the UI and the
  API cannot drift apart unnoticed.

Notes for the design session, which commit to nothing now:

- Basic components are stock shadcn and can be reused freely. A canvas bound to another tool's API is a source of parts and patterns and cannot be lifted whole.
- An element is always created in the model and, if a diagram is open, placed
  on it in the same step. One element can sit on many diagrams, and relationships belong to
  the model. That matches the split between Model and Views planned here.
- Each field is saved as it is edited, with no Save button. The canvas will
  therefore want partial updates, which this MVP's full-record `PUT` does not yet offer.
- Cards show an INTERNAL or EXTERNAL badge on every card and groups external systems
  separately in its element list. The `external` attribute supports the same.

### Packaging

- The default build produces the Quarkus application directory used by the Docker image.
  A build flag produces a single fat jar instead.
- The image runs on a Java 25 runtime, listens on 8844, declares `/data` as a volume and
  defaults `RUEDI_DB_PATH` to `/data/ruedi.db`. Its health check calls the readiness
  endpoint.
- Because there is no authentication yet, the README's `docker run` example publishes the
  port on `127.0.0.1` only and says why.

### Testing

- **Rules and parsing:** plain unit tests.
- **Database matrix:** repository and service tests run against a temporary SQLite file and
  against MySQL and PostgreSQL in containers. A plain `./gradlew check` runs SQLite only so
  it stays fast; a build property runs all three.
- **API:** REST tests with REST Assured and MCP tests with the extension's test client,
  including one that creates through REST and reads through MCP and the reverse.
- **Configuration:** precedence of environment over yml over defaults; a typo in yml fails
  startup; MCP switched off answers 404 while REST keeps working.
- **Migrations:** the three tests described under "Database layer".
- **Serving:** `/` returns the app, and `/api` and `/mcp` are not swallowed by client-side
  routing.
- **Frontend:** component tests for the API client's error handling and the inspector
  form.
- **End to end:** one browser test against the packaged application with a fresh SQLite
  file. It creates a workspace and a person, edits the person in the inspector at `/`, and confirms the change through REST and through MCP.

Product code is written test-first.

## What building proved

The plan was to prove the unverified parts in a throwaway spike first. At the product
owner's request they were proven in the real code instead. The claim numbers are those of
the original plan.

| # | Claim | Result |
| --- | --- | --- |
| 1 | A Gradle multi-project with Kotlin works on Quarkus 4.0.1, and Quarkus finds beans, REST resources and MCP tools in `core` and `model`. | Holds. Each module needs an empty `META-INF/beans.xml` to be found. `internal` classes are found. |
| 2 | One self-made pool with plain Flyway and Exposed works on all three databases, in every packaging. | Holds. The whole test suite passes on SQLite, MySQL 8.4 and PostgreSQL 16; the application directory and the fat jar both run on all three. |
| 3 | Exposed transactions work in REST handlers and MCP tools; SQLite copes with concurrent writes. | Holds. 200 concurrent creates succeeded. SQLite runs with write-ahead logging, immediate transactions, a 10-second busy timeout and a pool of 4. |
| 4 | The MCP extension the platform pins runs on Quarkus 4.0.1, and ruedi can switch `/mcp` off at runtime. | **Fallback taken.** Version 2.1.0, which the 4.0.1 platform pins, was built for Quarkus 3.40 and fails on 4. ruedi uses 3.0.0.Alpha1, the only version built for Quarkus 4. The runtime switch works as designed. |
| 5 | `RUEDI_*` beats `ruedi.yml` beats defaults; a typo in yml stops startup; stray variables do not. | Holds, checked against the packaged application. |
| 7 | kotlinx.serialization works for REST bodies, problem responses, OpenAPI and MCP results. | Holds. |
| 8 | The Docker image and the fat jar start with no configuration. | Holds for both. In Docker the data survives replacing the container, and the health check reports healthy. |
| 10 | An MCP call with an unknown argument can be refused. | Holds, through an input guardrail the extension offers. |
| 11 | Exposed can confirm that the three migration sets match the table definitions. | **Not done.** Running the whole suite on all three databases covers most of it today. |

| 6 | Quinoa serves the UI at `/` with client-side routing while `/api`, `/mcp` and `/q` keep working. | Holds, in the packaged application, the Docker image and dev mode. |

**Where the code differs from this document**

- **Modules are packages, not Gradle projects.** The first build split the server into three
  Gradle projects (`core`, `model`, `app`) to have the compiler enforce module boundaries.
  The product owner rejected that as indirection between tightly coupled parts, and it was
  collapsed into one `backend` project. Wherever this document says a module "ships" or
  "owns" something, read it as a package.
- **Timestamps** are stored as milliseconds since 1970 in a number column, which is
  identical on all three databases. The API returns ISO-8601 strings.
- **The workspace key column** is named `workspace_key`, because `key` is a reserved word in
  MySQL. The API field is still `key`.
- **Database tests** select their database with `-Pdb=sqlite|mysql|postgres`. MySQL and
  PostgreSQL are started by `scripts/test-databases.sh`, not by the tests themselves.
- **Still open:** a component test for the inspector form; a schema for the problem body in
  the OpenAPI document; lists in the app show at most 200 workspaces; the UI's main bundle is 686 kB before compression.
- **The MCP extension is a pre-release.** It should be replaced by 3.0.0 final, or by the
  version a corrected Quarkus platform pins, as soon as either exists.

## Calls made for you to check

These were decided by Claude, not by the product owner. Any of them can be changed before
the plan is written.

1. **ruedi creates its own connection pool** (HikariCP) and does not use Quarkus
   datasources.
2. **One `model_element` table** for all element kinds, with typed REST resources on top.
3. **`external` is a yes-or-no attribute, defaulting to `false`,** on both Person
   and Software System. The official C4 example expresses the same fact with named groups,
   which ruedi adds later. An earlier draft left the attribute out; the product owner
   challenged that and was right.
4. **No technology on Person or Software System,** following C4.
5. **UUID strings as ids;** workspaces also get a short `key` that never changes.
6. **Per-database migration folders, timestamp versions, one history table.**
7. **kotlinx.serialization is kept** from the scaffold, in preference to Jackson.
8. **No authentication in the MVP.** The OIDC extensions are removed from the build until
   authentication is designed. The H2 and SQL Server drivers are removed too.
9. **The MCP tools are generic over element kind** and number about ten.
10. **The REST list shape and the error format** described above.
11. **`ruedi.yml` as the file name,** and the three places it is looked for.
12. **Java 25** as the build and runtime version.
13. **The app at `/` uses a three-pane layout,** with an overview of
    cards where the canvas will later go, and explicit Save in the inspector.
14. **`CRM` and `crm` count as the same name.** Uniqueness, search and sorting use a
    normalised copy of the name that ruedi computes.
15. **Every update must carry a version,** through REST and MCP alike. MCP updates change
    only the fields given. Deletes do not check the version.
16. **MySQL 8.4 or later and PostgreSQL 16 or later.** MariaDB is not supported in the MVP.

## Left to the builder

- Gradle conventions: version catalog, shared build logic, how modules are indexed for
  Quarkus.
- The exact shape of the transaction helper and of the repository base code.
- Exact SQL types per database, and the collation that makes text comparison identical.
- How the yml file is loaded, provided precedence and typo handling are as specified.
- The mechanism of the MCP switch, provided the behaviour is as specified.
- How the UI's types are generated from the OpenAPI document.
- The frontend's routing and test libraries, and how the browser test is wired into the
  build.
- Pool sizes and SQLite settings.

## Open questions

- **Licence.** ruedi is to be open source, but the licence has not been named. It changes
  nothing in this design and is needed before the first public commit.

## Sources

- c4model.com: introduction, all abstraction pages and their FAQ, all diagram pages,
  notation, checklist, diagram FAQ, tooling, general FAQ, and the example diagrams for the
  system landscape and system context with their keys.
- Quarkus 4.0 guides: datasource, Hibernate ORM, Flyway, configuration, REST, and the 4.0
  migration guide. Quarkiverse docs for the MCP server and Quinoa.
- Exposed 1.6.1 documentation.
