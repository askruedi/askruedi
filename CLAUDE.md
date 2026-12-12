# askRuedi

askRuedi (askruedi.com) is an open-source, AI-native software and enterprise architecture tool.
Its first core feature is creating, managing and visualising C4 models. AI agents are
first-class users: everything a person can do in the UI should also be possible over MCP.

## Layout

- `backend/` is the server: one Gradle project, written in **Kotlin** (not Java) on Quarkus.
  It serves REST under `/api`, MCP under `/mcp` (can be switched off in config) and the
  frontend under `/`. Quinoa, in the backend, builds the
  frontend. Inside it, package `com.askruedi.core` is the shared kernel (configuration,
  Ruedi's own connection pool with Flyway and Exposed, workspaces, error and paging
  conventions, file storage, MCP plumbing), `com.askruedi.model` is the Model module and
  `com.askruedi.views` is the Views module beside it. `com.askruedi.technology` is the
  Technology module: the technology catalogue of a workspace. `com.askruedi.showcase` makes
  the showcase workspaces a new install starts with (askRuedi, Ruedi modelling itself, and
  Acme Corp; `ruedi.showcase.workspaces` names them); it may use `core`, `model`,
  `views` and `technology`, and nothing depends on it. A later module (ADR) becomes a
  package beside them.
- `frontend/` is the React app (Vite, TypeScript, Tailwind, shadcn). It is a Gradle
  subproject with no build logic of its own. `frontend/src/modules/views/` is the part of
  the app that belongs to Views, `frontend/src/modules/technology/` the part that belongs
  to Technology.
- `docs/superpowers/specs/` holds the concept; read it before changing behaviour.

Build and test on Java 25:
`JAVA_HOME=~/.sdkman/candidates/java/25.0.2-open ./gradlew :backend:test`. Add `-Pdb=mysql`
or `-Pdb=postgres` after `backend/scripts/test-databases.sh up` to run the same tests there.

## Ground rules

- The workspace is the topmost object. Every domain object belongs to exactly one workspace.
- Ruedi is modular: roughly Model, Views, ADR and Technology. Model, Views and
  Technology (catalogue, overview, radar, usage analysis, merging) are in scope so far.
  Model holds everything C4 describes outside of diagrams: people, software
  systems, containers and components; relationships; named groups; and deployment
  (environments, deployment nodes, infrastructure nodes, instances of software systems and
  containers). Views holds the saved C4 diagrams: system landscape, system context,
  container and component. Deployment views are not built yet. Where c4model.com is
  silent, Ruedi follows Structurizr.
- Model never depends on Views, in the backend or in the frontend. Views may use Model.
- Technology depends on neither, in the backend or in the frontend; Model and Views may use
  it. What it needs to know from Model (who has a technology) Model tells it through
  `TechnologyUsers`, and Model's part of a technology's details is a section Model adds.
- A technology exists once per workspace, in the catalogue. Every element and every
  relationship has an ordered list of technology ids, each once. A name is never stored on
  the owner: the `technology` text the API returns beside `technologies` is read from the
  catalogue, and a text written there is turned into references by `technologyNames`,
  which splits at commas and nowhere else. A technology's name has no comma.
- Every technology figure is counted from direct assignments: `TechnologyUsers.owners`,
  served as `GET /technologies/usage`. Usage is the number of distinct owners. Nothing is
  rolled up to a parent, taken from a relationship's ends or read from a description.
- Technologies are merged only when someone says which into which. The merge redirects
  the assignments, keeps the earliest position, and removes the sources in one transaction.
- The technology radar is drawn by the Zalando Tech Radar, vendored in
  `frontend/src/vendor/zalando-tech-radar/` and kept comparable with its source: do not
  format or restyle it. `Radar.tsx` is the only file that calls it.
- A module links to a thing of another module through `hrefOf` of the shell, not by
  knowing its addresses.
- A technology that is assigned cannot be deleted. Its lifecycle and its radar
  recommendation are independent and are never derived from how much it is used.
- A technology's `icon` is a reference, never markup or an address: `devicon:<key>` for a
  logo of the library, `upload:<id>` for a picture uploaded to its workspace, or the name
  of a generic icon. `TechnologyIcon` is the one component that draws it; `iconSrc` the one
  function that makes an address of it.
- The icon library is a pinned Devicon release, vendored unchanged in
  `backend/src/main/resources/icons/devicon/` by `backend/scripts/devicon-icons.mjs` and
  served by the application. Nothing is loaded from a CDN. A key is never renamed or
  dropped without a mapping: technologies refer to icons by key.
- Starters (`Starters.kt`) are the technologies Ruedi suggests. They are code: no table, no
  CRUD, no admin screen, no seeding. Adding one makes an ordinary technology; a starter
  carries no lifecycle, no radar and no version.
- `TechnologySearch` is the one way to find or add a technology, in an owner's list and in
  the catalogue: the workspace's entries, the suggestions, and "create from scratch", never
  mixed.
- Files (uploaded icons) go through `core.storage.FileStorage` under keys the server makes
  up. The database says which files exist and whose they are; a module never stores a path.
  Only local storage exists; `ruedi.storage.*` is deployment configuration: environment or
  yml, and no screen in the app. An upload is decoded and redrawn as a PNG (`IconImages`);
  SVG is never accepted by the server.
- An uploaded file is removed only after the change that let go of it is stored, and never
  while a technology still has it (`TechnologyIcons`).
- A view stores which elements are on it, where they are and which side of a card a line
  attaches to. It never stores which relationships exist: that is Model's to say.
- Views changes the model only through Model's services.
- The showcase is created through the services, never by SQL, and only on a new database:
  one that had no schema history before this start.
- The Eclipse Layout Kernel arranges the cards on the server. `Arranger.kt` is the only
  file that touches it.
- An element's colour follows from its C4 type and whether it is external, in
  C4-PlantUML's palette. The blue is replaced by the workspace's base colour (one of ten,
  C4 blue unless chosen) or a group's for what is in it; external stays grey. `c4Colour.ts` decides both; see `design/DESIGN.md`.
- Nothing we build may contradict the C4 model (c4model.com).
- The database is configurable: SQLite (default, one file), MySQL or PostgreSQL.
  Schema changes always go through Flyway migrations.
- Configuration comes from `RUEDI_*` environment variables or a `.yml` file.
- REST and MCP are two front doors onto the same services. Rules live in the services.
- The health check (`HealthService`, `GET /model/health`, `model_health`) only reads and only
  advises: warnings and suggestions. It has no errors, because the services refuse what breaks
  an invariant. A module adds its rules by implementing `HealthChecks`, as Views does. The
  technology rules are Model's (`TechnologyHealth`), since Technology may not depend on Model.
  A rule is added only for a state the services allow to be stored.
- Module code never branches on the database kind. Each SQL migration exists once per
  database. A migration that needs code (comparing names as `nameKey` does) is a Flyway
  Java migration: a bean of the module whose data it changes, one class for every database.
- Logo and visual design are handled in a separate design session.
- The brand is written "askRuedi", or just "Ruedi", always with an uppercase R. Lowercase
  `ruedi` is only for technical names: the package `com.askruedi`, `RUEDI_*` variables,
  `ruedi.*` keys, `ruedi.yml`, the Docker image and the MCP server name.
