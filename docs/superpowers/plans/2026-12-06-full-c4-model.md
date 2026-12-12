# Full C4 Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Model module holds all eight C4 element kinds, relationships, groups and deployment environments, reachable through REST, MCP and the workspace screen.

**Architecture:** Every element kind stays in `model_element`, which gains parent, technology, group and deployment columns. Relationships, groups and deployment environments get a table and a service each. REST resources and MCP tools stay thin over the services. The frontend loads the whole model with one request and builds the model tree from it.

**Tech Stack:** Kotlin on Quarkus 4.0.1, Exposed 1.6.1, Flyway, kotlinx.serialization, Quarkus MCP server 3.0.0.Alpha1; React 19, TypeScript, TanStack Query, Tailwind 4, shadcn; Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-full-c4-model-design.md`

## Global Constraints

- Build and test on Java 25: `JAVA_HOME=~/.sdkman/candidates/java/25.0.2-open ./gradlew :backend:test`. Abbreviated below as `gw`.
- Schema changes are Flyway scripts, one file of the same name in each of `backend/src/main/resources/db/migration/{sqlite,mysql,postgres}/`.
- Module code never branches on the database kind.
- Rules live in the services. REST resources and MCP tools open no transaction and apply no rule of their own.
- Every rule is an error: `validation_failed` (400) with the offending field, `not_found` (404), `name_taken` (409), `stale_version` (409), `relationship_exists` (409).
- Names are compared through `nameKey()`. Name at most 255 characters, description at most 2,000, technology at most 255.
- Every update carries `version`. MCP updates change only the fields given; an empty string clears an optional field.
- The model stores nothing that belongs to a diagram.
- Peer sessions work in this tree. Touch only the files this plan names. Never stage or commit `design/`, `frontend/public/`, `frontend/src/components/Logo.tsx`, `frontend/src/app/**`, `frontend/src/App.tsx`, `frontend/index.html`, `frontend/src/index.css`, `frontend/package*.json` or the MVP spec.
- Commit steps run only once the product owner has said to commit. Until then leave the work in the tree and stage by explicit path when the time comes.
- UI colour comes from the design tokens (`bg-primary`, `text-muted-foreground`); no colour is written into a component.

## Review Focus

1. **Deployment nodes nested deeper than 15 levels.** MySQL stops cascading at 15. Deleting the outermost node must still delete all of them. Test in Task 8.
2. **A move that breaks a descendant's relationship.** Moving a container into a system that one of its components points at would leave a component with a relationship to its own ancestor. The move must be refused, not only when the moved element itself has the relationship. Test in Task 2.
3. **A filter match inside a folded branch.** Typing in the tree's filter must show a matching component even if its system was folded. Test in Task 4.
4. **The selection no longer exists.** An agent deletes over MCP what a person has open. The details pane must say the thing is gone instead of failing. Test in Task 5.
5. **Renaming what an instance instantiates.** An instance shows the name of its container; after the container is renamed the instance must show the new name. Test in Task 8.

## File Structure

Backend, under `backend/src/main/kotlin/com/askruedi/model/`:

| File | Responsibility |
| --- | --- |
| `domain/Element.kt` | `Kind`, `Location`, `Element`, `NewElement`, `ElementChange`, `ElementFilter`, `Deletion` |
| `domain/ElementRules.kt` | Pure rules: allowed parents, which fields a kind has, permitted relationship pairs, the `instances` pattern |
| `domain/Hierarchy.kt` | The parent links of one workspace: ancestors, descendants by depth |
| `domain/ElementService.kt` | Elements: list, read, create, update with move, delete with what goes with it |
| `domain/Relationship.kt`, `domain/RelationshipService.kt` | Relationships |
| `domain/Group.kt`, `domain/GroupService.kt` | Groups |
| `domain/DeploymentEnvironment.kt`, `domain/EnvironmentService.kt` | Deployment environments |
| `domain/ModelService.kt` | The whole model of a workspace in one read |
| `persistence/Model*Table.kt` | One Exposed table object per table |
| `rest/ElementResources.kt` | The typed element resources |
| `rest/ModelResource.kt` | `GET /model` and `GET /model/elements` |
| `rest/RelationshipResource.kt`, `rest/GroupResource.kt`, `rest/EnvironmentResource.kt` | One resource each |
| `mcp/ModelTools.kt` | `model_outline` and the element tools |
| `mcp/RelationshipTools.kt`, `mcp/GroupTools.kt`, `mcp/EnvironmentTools.kt` | One tool class each |
| `mcp/ModelGuide.kt` | The Model section of `modeling_guide`, moved out of `ModelTools.kt` |

Frontend, under `frontend/src/`:

| File | Responsibility |
| --- | --- |
| `api/schema.d.ts`, `api/types.ts`, `api/client.ts` | Generated schema, the types the app uses, the client |
| `modules/model/kinds.ts` | What the screen knows about each kind: names, icon, parents, fields |
| `modules/model/queries.ts` | The whole-model query and the mutations |
| `modules/model/tree.ts` | Pure: the model as tree sections, with filter |
| `modules/model/ModelTree.tsx` | The tree: folding, hover actions, add menus |
| `modules/model/deletion.ts` | Pure: what a delete takes with it, as a sentence |
| `modules/model/useModel.ts` | The selection in the address |
| `modules/model/ElementForm.tsx` | The element form (today's `Inspector.tsx`, renamed) |
| `modules/model/Relationships.tsx`, `RelationshipForm.tsx`, `GroupForm.tsx`, `EnvironmentForm.tsx` | The other details |
| `modules/model/panes.tsx`, `search.ts`, `Overview.tsx` | Wiring, search, the unchanged middle pane |

`modules/model/Explorer.tsx` is deleted once `ModelTree.tsx` replaces it.

---

# Stage 1: the static model

### Task 1: Containers and components

**Files:**
- Create: `backend/src/main/resources/db/migration/{sqlite,mysql,postgres}/V202612061000__model_element_hierarchy.sql`
- Create: `model/domain/ElementRules.kt`, `model/domain/Hierarchy.kt`, `model/rest/ModelResource.kt`
- Modify: `model/domain/Element.kt`, `model/domain/ElementService.kt`, `model/persistence/ModelElementTable.kt`, `model/rest/ElementResources.kt`, `model/mcp/ModelTools.kt` (compile only: new signatures)
- Test: `backend/src/test/kotlin/com/askruedi/HierarchyApiTest.kt`, `backend/src/test/kotlin/com/askruedi/MigrationKeepsMvpDataTest.kt`

**Interfaces:**
- Produces:
  - `enum Kind` gains `CONTAINER("container", "container")`, `COMPONENT("component", "component")`.
  - `fun parentKindsOf(kind: Kind): Set<Kind>` (empty means top level), `fun Kind.hasTechnology(): Boolean`, `fun Kind.hasLocation(): Boolean` in `ElementRules.kt`.
  - `Element` gains `technology: String?`, `parent: String?`; `location` becomes `Location?`.
  - `data class NewElement(kind: Kind, name: String?, description: String? = null, location: Location? = null, technology: String? = null, parent: String? = null)`
  - `data class ElementChange(version: Int, name: String? = null, description: String? = null, location: Location? = null, technology: String? = null, parent: String? = null)`; `null` leaves a field, `""` clears description and technology.
  - `data class ElementFilter(kind: Kind? = null, q: String? = null, ids: List<String>? = null, location: Location? = null, parent: String? = null)`
  - `@Serializable data class Deletion(deleted: String, also: Map<String, Int>)`; `also` counts what went with it by kind wire name, plus `relationship` and `group` in later tasks. Zero counts are left out.
  - `ElementService.list(workspace: String, filter: ElementFilter, request: PageRequest): Page<Element>`, `create`, `update`, `get` as before, `delete(workspace, id, kind?): Deletion`.
  - `internal class Hierarchy(parentOf: Map<String, String?>)` with `ancestors(id): List<String>`, `descendantsByDepth(id): List<List<String>>` (nearest first), `isAncestor(ancestor, of): Boolean`; `internal fun hierarchyOf(workspaceId: String): Hierarchy` reads the links inside the caller's transaction.
  - Table columns `parentId`, `technology`, `scopeId`. `scope_id` is what a name is unique within: the parent's id, else the workspace's id.
  - REST: `/model/containers`, `/model/components` (filter `parent`), `GET /model/elements` and `/model/elements/{id}` (filters `kind`, `parent`, `location`, `q`, `ids`).

- [ ] **Step 1: Write the failing tests** in `HierarchyApiTest.kt`, with `ModelApiTest`'s helpers (`post`, `put`, `id`) and paths `containers`, `components`, `elements`.

```kotlin
@Test fun `a container lives in a software system and a component in a container`() {
    val sys = id(systems, """{"name":"Online Store"}""")
    val web = post(containers, """{"name":"Web App","technology":"React","parent":"$sys"}""").then().statusCode(201)
        .body("kind", equalTo("container")).body("parent", equalTo(sys)).body("technology", equalTo("React"))
        .body("location", equalTo(null as String?)).extract().path<String>("id")
    post(components, """{"name":"Basket","technology":"TypeScript","parent":"$web"}""").then().statusCode(201)
        .body("kind", equalTo("component")).body("parent", equalTo(web))
}
```

  Further tests, each asserting status, `code` and `errors.field`:
  - `a parent of the wrong kind is refused`: container without `parent`; container in a person; component in a software system; person with a `parent`; parent from another workspace. All 400 with field `parent`.
  - `fields that do not apply to the kind are refused`: person with `technology` (field `technology`); container with `location` (field `location`).
  - `names are unique among siblings of a kind`: container `API` in two systems is 201 twice; a second `api` in the same system is 409 `name_taken`.
  - `a container can move to another system unless its name is taken there`: `PUT` with the other system as `parent` is 200 and `version` 2; into a system that has the name is 409 `name_taken`.
  - `deleting a system deletes its containers and components`: after `DELETE`, `GET` on the component is 404.
  - `elements of every kind are listed together`: `GET /elements` total 3; `?kind=container` total 1; `?parent=$sys` returns the container; `/containers?parent=$other` total 0; `?kind=nonsense` is 400.
  - `technology is at most 255 characters`: 256 characters is 400 with field `technology`.
  - `a person must keep a location`: `PUT` on a person without `location` is 400 with field `location`.

  `MigrationKeepsMvpDataTest` (plain JUnit, skipped unless `ruedi.db.kind` is `sqlite`): migrate a fresh SQLite file to version `202612051300`, insert one workspace, one person and one software system by JDBC, migrate to latest, assert both elements are there with `scope_id` equal to the workspace id and `parent_id` null.

- [ ] **Step 2: Run them and see them fail**

Run: `gw --tests 'com.askruedi.HierarchyApiTest' --tests 'com.askruedi.MigrationKeepsMvpDataTest'`
Expected: FAIL, 404 on `/model/containers`.

- [ ] **Step 3: Write the migration**, once per database. New columns: `parent_id VARCHAR(36) NULL` referencing `model_element (id) ON DELETE CASCADE`, `technology VARCHAR(255) NULL`, `scope_id VARCHAR(36) NOT NULL` filled with `workspace_id` for existing rows. `location` becomes nullable. The unique constraint becomes `model_element_name_uq UNIQUE (workspace_id, scope_id, kind, name_key)`. Add an index on `parent_id`.
  - SQLite cannot change a constraint or nullability: build `model_element_new`, copy, drop, rename. Nothing references `model_element` yet, so this is safe with foreign keys on.
  - MySQL: add the new unique constraint under a temporary name before dropping the old one, because the workspace foreign key leans on it; then rename.

- [ ] **Step 4: Implement** the table columns, `ElementRules.kt`, `Hierarchy.kt`, the service changes and the resources. `ContainersResource` and `ComponentsResource` extend `ElementResource`. `ElementCreate` and `ElementUpdate` gain `technology` and `parent`, and `location` becomes optional in both. The service applies `internal` when a person or software system is created without a location. Deletion removes descendants deepest level first, one statement per level.

- [ ] **Step 5: Run the whole backend suite**

Run: `gw`
Expected: PASS, including the unchanged `ModelApiTest` and `McpTest`.

- [ ] **Step 6: Commit** `feat(model): containers and components, with parent, technology and moves`

### Task 2: Relationships and the whole-model read

**Files:**
- Create: migration `V202612061100__model_create_relationship.sql` ×3
- Create: `model/persistence/ModelRelationshipTable.kt`, `model/domain/Relationship.kt`, `model/domain/RelationshipService.kt`, `model/domain/ModelService.kt`, `model/rest/RelationshipResource.kt`
- Modify: `model/domain/ElementRules.kt`, `model/domain/ElementService.kt` (move check, deletion counts), `model/rest/ModelResource.kt`, `core/web/Problems.kt` (new code and title)
- Test: `backend/src/test/kotlin/com/askruedi/RelationshipApiTest.kt`

**Interfaces:**
- Consumes: `Hierarchy`, `hierarchyOf`, `Kind`, `Deletion` from Task 1.
- Produces:
  - `@Serializable data class Relationship(id, workspace, source, target, description: String?, technology: String?, createdAt, updatedAt, version: Int)`
  - `data class NewRelationship(source: String, target: String, description: String? = null, technology: String? = null)`
  - `data class RelationshipChange(version: Int, source: String? = null, target: String? = null, description: String? = null, technology: String? = null)`
  - `data class RelationshipFilter(source: String? = null, target: String? = null, element: String? = null, q: String? = null, ids: List<String>? = null)`
  - `RelationshipService.list(workspace, filter, request): Page<Relationship>`, `all(workspace): List<Relationship>`, `get`, `create`, `update`, `delete`. Sortable: `createdAt`, `updatedAt`; default `createdAt,asc`.
  - `fun mayConnect(source: Kind, target: Kind): Boolean` in `ElementRules.kt`.
  - `RuediException.RELATIONSHIP_EXISTS = "relationship_exists"`, title "The relationship already exists".
  - `@Serializable data class Model(elements: List<Element>, relationships: List<Relationship>)`; `ModelService.read(workspace: String): Model`.
  - REST: `/model/relationships` (filters `source`, `target`, `element`, `q`, `ids`); `GET /model`.
  - Table `model_relationship`: `id`, `workspace_id` (cascade), `source_id`, `target_id` (both referencing `model_element`, cascade), `description TEXT NULL`, `description_key TEXT NOT NULL` (normalised, for `q`), `description_hash VARCHAR(64) NOT NULL` (SHA-256 hex of the key), `technology VARCHAR(255) NULL`, `created_at`, `updated_at`, `version`; `UNIQUE (source_id, target_id, description_hash)`; index on `target_id`.

- [ ] **Step 1: Write the failing tests** in `RelationshipApiTest.kt`.

```kotlin
@Test fun `a relationship points from one element to another and carries a label`() {
    post(rels, """{"source":"$customer","target":"$store","description":"Buys books","technology":"HTTPS"}""").then()
        .statusCode(201).body("source", equalTo(customer)).body("target", equalTo(store))
        .body("description", equalTo("Buys books")).body("technology", equalTo("HTTPS")).body("version", equalTo(1))
}

@Test fun `the same pair needs a different description`() {
    post(rels, """{"source":"$customer","target":"$store","description":"Uses"}""").then().statusCode(201)
    post(rels, """{"source":"$customer","target":"$store","description":"  uses "}""").then()
        .statusCode(409).body("code", equalTo("relationship_exists"))
    post(rels, """{"source":"$customer","target":"$store","description":"Pays"}""").then().statusCode(201)
    post(rels, """{"source":"$store","target":"$customer"}""").then().statusCode(201)
    post(rels, """{"source":"$store","target":"$customer","description":""}""").then().statusCode(409)
}
```

  Further tests:
  - `people, systems, containers and components may all connect`: for every ordered pair of the four kinds that are not ancestor and descendant, 201.
  - `an element cannot point at itself or at its own ancestor or descendant`: self; container to its system; system to its component. All 400 with field `target`.
  - `both ends must exist in the workspace`: unknown id as `source` (field `source`); an element of another workspace as `target` (field `target`).
  - `an update can change both ends and is checked again`: retarget is 200; retarget to an ancestor is 400; a stale `version` is 409 `stale_version` with `current`.
  - `relationships are filtered by either end`: `?source=`, `?target=`, `?element=` and `?q=` totals.
  - `deleting an element deletes the relationships of everything inside it`: after deleting a system, a relationship from its component is 404.
  - `a move is refused when it would connect an element with its own ancestor`: component `X` in container `A` of system `S1` points at system `S2`; `PUT` moving `A` into `S2` is 400 with field `parent`. (Review Focus 2.)
  - `the whole model comes in one read`: `GET /model` has `elements.size()` and `relationships.size()` as created.

- [ ] **Step 2: Run them and see them fail**

Run: `gw --tests 'com.askruedi.RelationshipApiTest'`
Expected: FAIL, 404 on `/model/relationships`.

- [ ] **Step 3: Write the migration** ×3 with the table above.

- [ ] **Step 4: Implement** table, service, resource, `ModelService`, `GET /model`. In `ElementService.update`, when the parent changes, check every relationship of the moved element and of its descendants against the new ancestors. In `ElementService.delete`, count the relationships that go and put them in `Deletion.also["relationship"]`.

- [ ] **Step 5: Run the whole backend suite**

Run: `gw`
Expected: PASS.

- [ ] **Step 6: Commit** `feat(model): relationships and a whole-model read`

### Task 3: MCP for the static model

**Files:**
- Create: `model/mcp/RelationshipTools.kt`, `model/mcp/ModelGuide.kt`
- Modify: `model/mcp/ModelTools.kt`
- Test: `backend/src/test/kotlin/com/askruedi/McpModelTest.kt`; adjust `McpTest.kt` where the outline's text changes

**Interfaces:**
- Consumes: the services of Tasks 1 and 2.
- Produces tools:
  - `element_create(workspace, kind, name, description?, location?, technology?, parent?)`, `element_update(workspace, id, version, name?, description?, location?, technology?, parent?)`, `element_delete` returning the `Deletion` as JSON.
  - `element_list(workspace, kind?, parent?, q?, page?, size?)` returning the page as compact JSON.
  - `relationship_list(workspace, element?, page?, size?)`, `relationship_create(workspace, source, target, description?, technology?)`, `relationship_update(workspace, id, version, source?, target?, description?, technology?)`, `relationship_delete(workspace, id)`.
  - `model_outline` text: per top-level kind a heading `person (n)` or `software_system (n)`; one line per element `- Name [location] id=… version=… | description`; children indented two spaces more as `- container Name [technology] id=… version=… | description`; then `relationship (n)` with lines `- Source path -> Target path | description [technology] id=… version=…`, where a path is the names from the software system down, joined by ` / `. A missing description is `NO DESCRIPTION`, a missing technology on a container or component is `[NO TECHNOLOGY]`.

- [ ] **Step 1: Write the failing tests** in `McpModelTest.kt`, with `McpTest`'s `call` helper.

```kotlin
@Test fun `a container created over MCP shows in the outline under its system`() {
    val sys = call("element_create", "workspace" to ws, "kind" to "software_system", "name" to "Online Store").field("id")
    val web = call("element_create", "workspace" to ws, "kind" to "container", "name" to "Web App",
        "technology" to "React", "parent" to sys)
    assertFalse(web.error, web.text)
    val outline = call("model_outline", "workspace" to ws).text
    assertTrue(outline.contains("  - container Web App [React] id=${web.field("id")} version=1 | NO DESCRIPTION"), outline)
}
```

  Further tests:
  - `a relationship created over MCP is visible over REST, and the reverse`, with the outline line `- Customer -> Online Store / Web App | Buys books [HTTPS] id=… version=1`.
  - `relationship rules carry the same codes as REST`: `relationship_exists`, `validation_failed` for an ancestor, `stale_version` with `current`.
  - `deleting reports what went with it`: deleting a system with one container, one component and two relationships returns `also` equal to `{"container":1,"component":1,"relationship":2}`.
  - `elements and relationships can be listed in part`: `element_list` with `kind` and `parent`; `relationship_list` with `element`.
  - `the tool list carries the new tools and marks deletes destructive`: `element_list`, the four relationship tools; `relationship_delete` has `destructiveHint`.
  - `the guide explains containers, components and relationships`: contains `container`, `component`, `Not Docker`, `relationship_exists`, `unidirectional`.

- [ ] **Step 2: Run and see them fail**

Run: `gw --tests 'com.askruedi.McpModelTest'`
Expected: FAIL, unknown tool or missing argument.

- [ ] **Step 3: Implement** the tools and the guide. The guide's lists of kinds, parents and permitted pairs are generated from `Kind`, `parentKindsOf` and `mayConnect`.

- [ ] **Step 4: Run the whole backend suite**

Run: `gw`
Expected: PASS.

- [ ] **Step 5: Commit** `feat(mcp): containers, components and relationships`

### Task 4: The model tree

**Files:**
- Regenerate: `frontend/src/api/schema.d.ts`
- Modify: `frontend/src/api/types.ts`, `frontend/src/api/client.ts`, `frontend/src/modules/model/{kinds.ts,queries.ts,useModel.ts,panes.tsx,Overview.tsx}`
- Create: `frontend/src/modules/model/{tree.ts,ModelTree.tsx}`; delete `Explorer.tsx`
- Test: `frontend/src/modules/model/tree.test.ts`, `frontend/src/modules/model/ModelTree.test.tsx`

**Interfaces:**
- Consumes: `GET /model`, the typed resources.
- Produces:
  - `types.ts`: `Element` with `parent`, `technology` and nullable `location`; `Relationship`; `Model`; `ElementCollection` extended with `"containers" | "components"`; `COLLECTION_OF` for all kinds.
  - `client.ts`: `api.model(workspace).read(): Promise<Model>`, `api.relationships(workspace)` with `list/get/create/update/remove`.
  - `kinds.ts`: `KindInfo` gains `parentKinds: Kind[]` and `fields: { technology: boolean; location: boolean }`.
  - `queries.ts`: `useModelData(workspace)` on key `["workspaces", workspace, "model"]`; `useElementMutations` and `useRelationshipMutations` invalidate it.
  - `tree.ts`:
    ```ts
    export type AddOption = { label: string; to: string } // `to` is a query string such as "?new=container&parent=<id>"
    export type TreeNode = {
      key: string; type: "element" | "group" | "environment"; id: string; label: string
      kind?: Kind; hint?: string; external?: boolean; adds: AddOption[]; children: TreeNode[]
    }
    export type TreeSection = { id: "people" | "systems" | "external" | "deployment"; title: string; adds: AddOption[]; nodes: TreeNode[] }
    export function buildTree(model: Model, filter: string): TreeSection[]
    ```
    Sections in this stage: People, Software systems, External systems. With a filter, a node stays if its label or hint contains the filter, case ignored, or a descendant stays.
  - `ModelTree.tsx`: `ModelTree({ sections, selectedKey, filtering, onDelete, onCopy })`. Rows are links to `?element=<id>`. A row with children has a fold button; folding is ignored while `filtering`. On hover or focus a row shows Add (a menu when there are several options), Copy reference and Delete. The `<nav>` keeps `aria-label="Elements"`.
  - `useModel(workspace)` returns `{ model, loading, selection, select, add, clear }` where `selection` is `{ type: "element" | "relationship" | "new" | "missing" | "none", ... }`.

- [ ] **Step 1: Regenerate the schema.** Build and start the packaged application on a spare port with a scratch SQLite file, run `RUEDI_URL=http://127.0.0.1:18090 npm run generate:api` in `frontend/`, stop it.

- [ ] **Step 2: Write the failing tests.**

```ts
// tree.test.ts
it("nests containers under their system and components under their container", () => {
  const [people, systems, external] = buildTree(model, "")
  expect(people.nodes.map((n) => n.label)).toEqual(["Shopper", "Support"])
  expect(systems.nodes[0].children[0]).toMatchObject({ label: "Web App", hint: "React" })
  expect(systems.nodes[0].children[0].children[0].label).toBe("Basket")
  expect(external.nodes.map((n) => n.label)).toEqual(["Payment Provider"])
})
it("keeps a match and its ancestors when filtering", () => {
  const [, systems] = buildTree(model, "bask")
  expect(systems.nodes).toHaveLength(1)
  expect(systems.nodes[0].children[0].children.map((n) => n.label)).toEqual(["Basket"])
})
it("offers what may be created inside a row", () => {
  const [, systems] = buildTree(model, "")
  expect(systems.nodes[0].adds).toEqual([{ label: "Container", to: `?new=container&parent=${store.id}` }])
  expect(systems.adds[0]).toEqual({ label: "Software system", to: "?new=software_system" })
})
```

  `ModelTree.test.tsx` (server-rendered, like `shell.test.tsx`):
  - `marks the selected row`: the row of `selectedKey` has `aria-current="true"`.
  - `shows a folded branch's match while filtering`: render with `filtering` and a section whose system would be folded by default state; the component's label is in the markup. (Review Focus 3.)
  - `marks external people`: the row contains `ext`.

- [ ] **Step 3: Run and see them fail**

Run: `cd frontend && npm test -- tree ModelTree`
Expected: FAIL, module not found.

- [ ] **Step 4: Implement** types, client, `kinds.ts`, `queries.ts`, `tree.ts`, `ModelTree.tsx`, `useModel.ts`, and wire `panes.tsx`. `Overview.tsx` takes people and software systems from the model and is otherwise unchanged. Icons: person `UserIcon`, software system `BoxIcon`, container `AppWindowIcon`, component `PuzzleIcon`.

- [ ] **Step 5: Run the frontend checks**

Run: `cd frontend && npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 6: Commit** `feat(frontend): the model tree`

### Task 5: Details for elements and relationships

**Files:**
- Rename: `frontend/src/modules/model/Inspector.tsx` to `ElementForm.tsx`
- Create: `frontend/src/modules/model/{Relationships.tsx,RelationshipForm.tsx,deletion.ts}`
- Modify: `frontend/src/modules/model/{panes.tsx,search.ts}`, `frontend/src/api/client.ts` (`api.model(ws).elements.list`)
- Test: `frontend/src/modules/model/deletion.test.ts`, `frontend/src/modules/model/useModel.test.ts`, `frontend/src/modules/model/Relationships.test.tsx`

**Interfaces:**
- Consumes: Task 4's `useModel`, `useModelData`, mutations, `KindInfo.fields`.
- Produces:
  - `deletion.ts`: `export function whatGoesWith(model: Model, elementId: string): string | null`, for example `"This also deletes 4 containers, 12 components and 20 relationships."`; `null` when nothing else goes. Singular for one. Order: containers, components, groups, deployment kinds, instances, relationships.
  - `useModel.ts`: `export function selectionOf(model: Model | undefined, search: URLSearchParams): Selection`, pure, used by the hook.
  - `ElementForm`: fields by `info.fields`; `Parent` as a select of the elements of `info.parentKinds` when the kind has a parent; new elements take `parent` and `location` from the address.
  - `Relationships({ model, element })`: two lists, Outgoing and Incoming, each row a link to `?relationship=<id>` reading `→ Name · description [technology]` or `← Name · …`; a link `Add relationship` to `?new=relationship&source=<id>`.
  - `RelationshipForm`: Source and Target as selects over all elements labelled with their path, Description, Technology, Save, Delete.
  - `search.ts`: one request to `GET /model/elements?q=`, hint `Kind · technology or location`.

- [ ] **Step 1: Write the failing tests.**

```ts
// deletion.test.ts
it("counts what is inside and the relationships that touch it", () => {
  expect(whatGoesWith(model, store.id)).toBe("This also deletes 2 containers, 1 component and 3 relationships.")
  expect(whatGoesWith(model, shopperWithoutRelationships.id)).toBeNull()
})
// useModel.test.ts
it("says when the selected thing is gone", () => {
  expect(selectionOf(model, new URLSearchParams("element=deleted-id"))).toEqual({ type: "missing", what: "element" })
  expect(selectionOf(model, new URLSearchParams("relationship=deleted-id"))).toEqual({ type: "missing", what: "relationship" })
})
it("reads what to create and where from the address", () => {
  expect(selectionOf(model, new URLSearchParams(`new=container&parent=${store.id}`)))
    .toMatchObject({ type: "new", what: "container", parent: store.id })
})
```

  `Relationships.test.tsx`: `lists outgoing and incoming relationships with the other end's name`: markup contains `Web App`, `Buys books`, `HTTPS` and a link to `?relationship=<id>`.

- [ ] **Step 2: Run and see them fail**

Run: `cd frontend && npm test -- deletion useModel Relationships`
Expected: FAIL.

- [ ] **Step 3: Implement.** The details pane shows "This element is not in the workspace. It may have been deleted." for a missing selection (Review Focus 4), and the same wording with "relationship". The delete confirmation's body is `whatGoesWith(...)` followed by "This cannot be undone."

- [ ] **Step 4: Run the frontend checks**

Run: `cd frontend && npm test && npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Try it in the running app.** Build, start, and in a browser create a system, a container, a component and a relationship; move the component; delete the system and read the confirmation.

- [ ] **Step 6: Commit** `feat(frontend): details for containers, components and relationships`

---

### Task 6: Groups in the backend

**Files:**
- Create: migration `V202612061200__model_create_group.sql` ×3
- Create: `model/persistence/ModelGroupTable.kt`, `model/domain/Group.kt`, `model/domain/GroupService.kt`, `model/rest/GroupResource.kt`, `model/mcp/GroupTools.kt`
- Modify: `model/domain/{Element.kt,ElementService.kt,ModelService.kt}`, `model/persistence/ModelElementTable.kt`, `model/rest/{ElementResources.kt,ModelResource.kt}`, `model/mcp/{ModelTools.kt,ModelGuide.kt}`
- Test: `backend/src/test/kotlin/com/askruedi/GroupApiTest.kt`, additions to `McpModelTest.kt`

**Interfaces:**
- Produces:
  - `@Serializable data class Group(id, workspace, parent: String?, name, createdAt, updatedAt, version: Int)`; `NewGroup(name: String, parent: String? = null)`; `GroupChange(version: Int, name: String? = null)`.
  - `GroupService.list(workspace, parent: String?, q: String?, ids: List<String>?, request): Page<Group>` where `parent = "none"` means workspace level; `all`, `get`, `create`, `update`, `delete`.
  - `Element.group: String?`; `NewElement.group`, `ElementChange.group` (`""` clears), `ElementFilter.group`; `Kind.hasGroup()` true for the four static kinds.
  - `Model.groups: List<Group>`.
  - Table `model_group`: `id`, `workspace_id` (cascade), `parent_id NULL` referencing `model_element` (cascade), `scope_id NOT NULL` (parent id or workspace id), `name`, `name_key`, `created_at`, `updated_at`, `version`; `UNIQUE (workspace_id, scope_id, name_key)`. `model_element.group_id NULL` referencing `model_group` `ON DELETE SET NULL`.
  - REST `/model/groups` (filter `parent`); `group` on every element resource and as a filter on `/elements`.
  - MCP `group_create(workspace, name, parent?)`, `group_update(workspace, id, version, name)`, `group_delete(workspace, id)`; `group` on `element_create`, `element_update`, `element_list`. Outline: a group is a line `- group Name id=… version=…` at the level of its members, which are indented below it.
  - `Deletion.also["group"]` when deleting an element takes groups with it.

- [ ] **Step 1: Write the failing tests** in `GroupApiTest.kt`.

```kotlin
@Test fun `a group holds elements that share its parent`() {
    val bank = id(groups, """{"name":"Big Bank"}""")
    post(people, """{"name":"Teller","group":"$bank"}""").then().statusCode(201).body("group", equalTo(bank))
    val storefront = id(groups, """{"name":"Storefront","parent":"$sys"}""")
    post(containers, """{"name":"Web App","parent":"$sys","group":"$storefront"}""").then().statusCode(201)
    post(containers, """{"name":"API","parent":"$sys","group":"$bank"}""").then()
        .statusCode(400).body("errors.field", hasItems("group"))
}
```

  Further tests:
  - `a group belongs to the workspace, a software system or a container`: parent a person or a component is 400 with field `parent`.
  - `group names are unique within their parent`: 409 `name_taken`; the same name under another system is 201.
  - `a group's parent cannot change`: `PUT` with another `parent` is 400.
  - `deleting a group leaves its members ungrouped and unchanged`: member's `group` is null and its `version` still 1.
  - `a move leaves the group behind`: `PUT` moving a container with its old `group` is 400 with field `group`; with `group` null is 200.
  - `deleting a system deletes its groups`: the group is 404.
  - `groups come with the whole model and filter elements`: `GET /model` has `groups`; `/elements?group=$id` total.
  - MCP: `a group created over MCP shows in the outline with its members below it`; `moving over MCP without a group clears it`; `deleting a system reports its groups` (`also.group`).

- [ ] **Step 2: Run and see them fail.** Run: `gw --tests 'com.askruedi.GroupApiTest'`. Expected: FAIL, 404 on `/model/groups`.
- [ ] **Step 3: Write the migration** ×3.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the whole backend suite.** Run: `gw`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(model): groups, over REST and MCP`

### Task 7: Groups in the app

**Files:**
- Regenerate: `frontend/src/api/schema.d.ts`
- Modify: `frontend/src/api/{types.ts,client.ts}`, `frontend/src/modules/model/{tree.ts,kinds.ts,queries.ts,useModel.ts,ElementForm.tsx,panes.tsx,deletion.ts}`
- Create: `frontend/src/modules/model/GroupForm.tsx`
- Test: additions to `tree.test.ts`, `deletion.test.ts`

**Interfaces:**
- Produces: `Group` type, `Model.groups`, `api.groups(workspace)`, `useGroupMutations`; `KindInfo.fields.group`; tree nodes of `type: "group"` linking to `?group=<id>`; add options `Group` on the Software systems section (`?new=group`), on software systems and on containers (`?new=group&parent=<id>`); `GroupForm` with Name, the members as links, Save and Delete; a Group select in `ElementForm` offering the groups of the element's parent and "None".

- [ ] **Step 1: Write the failing tests.**

```ts
it("puts members inside their group and shows a workspace group in every section it has members in", () => {
  const [people, systems, external] = buildTree(modelWithGroups, "")
  expect(people.nodes[0]).toMatchObject({ type: "group", label: "Big Bank" })
  expect(systems.nodes[0]).toMatchObject({ type: "group", label: "Big Bank" })
  expect(external.nodes.some((n) => n.type === "group")).toBe(false)
  expect(systems.nodes[0].children.map((n) => n.label)).toEqual(["Online Store"])
})
it("shows a group without members under software systems", () => {
  expect(buildTree(modelWithEmptyGroup, "")[1].nodes.map((n) => n.label)).toContain("Empty")
})
```

  Also: `deletion.test.ts` counts groups ("1 group").

- [ ] **Step 2: Run and see them fail.** Run: `cd frontend && npm test -- tree deletion`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the frontend checks.** Run: `cd frontend && npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): groups in the tree and the details`

---

# Stage 3: deployment

### Task 8: Deployment environments and deployment elements

**Files:**
- Create: migration `V202612061300__model_deployment.sql` ×3
- Create: `model/persistence/ModelDeploymentEnvironmentTable.kt`, `model/domain/DeploymentEnvironment.kt`, `model/domain/EnvironmentService.kt`, `model/rest/EnvironmentResource.kt`
- Modify: `model/domain/{Element.kt,ElementRules.kt,ElementService.kt,ModelService.kt}`, `model/persistence/ModelElementTable.kt`, `model/rest/{ElementResources.kt,ModelResource.kt}`
- Test: `backend/src/test/kotlin/com/askruedi/DeploymentApiTest.kt`

**Interfaces:**
- Produces:
  - `Kind` gains `DEPLOYMENT_NODE("deployment_node", "deployment node")`, `INFRASTRUCTURE_NODE("infrastructure_node", "infrastructure node")`, `SOFTWARE_SYSTEM_INSTANCE("software_system_instance", "software system instance")`, `CONTAINER_INSTANCE("container_instance", "container instance")`; `Kind.isDeployment()`, `Kind.isInstance()`, `fun instantiates(kind: Kind): Kind?`.
  - `const val INSTANCES_PATTERN = """^\d+(\.\.(\d+|N))?$"""` and `fun validInstances(value: String): Boolean` in `ElementRules.kt`.
  - `Element.environment`, `Element.instances`, `Element.instanceOf`, all `String?`; the same on `NewElement`; `ElementChange.instances`; `ElementFilter.environment`, `ElementFilter.instanceOf`.
  - `@Serializable data class DeploymentEnvironment(id, workspace, name, description: String?, createdAt, updatedAt, version: Int)`; `NewEnvironment(name, description?)`; `EnvironmentChange(version, name?, description?)`; `EnvironmentService.list(workspace, q, ids, request)`, `all`, `get`, `create`, `update`, `delete(workspace, id): Deletion`.
  - `Model.deploymentEnvironments`.
  - Table `model_deployment_environment`: `id`, `workspace_id` (cascade), `name`, `name_key`, `description`, `created_at`, `updated_at`, `version`; `UNIQUE (workspace_id, name_key)`. `model_element` gains `environment_id NULL` referencing it (cascade), `instance_of_id NULL` referencing `model_element` (cascade), `instances VARCHAR(32) NULL`.
  - An instance row stores `name = ''` and `name_key = instance_of_id`, so the existing unique constraint gives "one instance of a thing per node". The service fills `Element.name` from what is instantiated when reading.
  - `scope_id` of a deployment node without a parent is its environment's id.
  - REST: `/model/deployment-environments`; `/model/deployment-nodes`, `/model/infrastructure-nodes`, `/model/software-system-instances`, `/model/container-instances` (filters `environment`, `parent`, `instanceOf`); `environment` and `instanceOf` filters on `/elements`.

- [ ] **Step 1: Write the failing tests** in `DeploymentApiTest.kt`.

```kotlin
@Test fun `nodes nest inside an environment and hold instances`() {
    val live = id(envs, """{"name":"Live"}""")
    val aws = post(nodes, """{"name":"AWS","environment":"$live"}""").then().statusCode(201)
        .body("environment", equalTo(live)).body("instances", equalTo("1")).extract().path<String>("id")
    val eks = post(nodes, """{"name":"EKS","technology":"Kubernetes","parent":"$aws","instances":"1..N"}""").then()
        .statusCode(201).body("environment", equalTo(live)).body("instances", equalTo("1..N")).extract().path<String>("id")
    post(containerInstances, """{"parent":"$eks","instanceOf":"$web"}""").then().statusCode(201)
        .body("name", equalTo("Web App")).body("instanceOf", equalTo(web)).body("environment", equalTo(live))
    post(infra, """{"name":"Load balancer","technology":"ALB","parent":"$aws"}""").then().statusCode(201)
}
```

  Further tests:
  - `a node needs an environment or a parent, and they must agree`: neither is 400 with field `environment`; a parent in another environment together with `environment` is 400.
  - `instances is a number or a range`: `4`, `0..1`, `2..N` are 201; `many`, `3..1`, `-1`, `1..` are 400 with field `instances`.
  - `an instance names a software system or a container of the matching kind`: container instance of a software system is 400 with field `instanceOf`; of an unknown id is 400; with a `name` is 400 with field `name`.
  - `a node holds one instance of a thing`: the second is 409 `name_taken`.
  - `an instance follows the name of what it instantiates`: after renaming the container, `GET` on the instance returns the new `name`. (Review Focus 5.)
  - `PUT on an instance may echo its name`: the read body sent back is 200; another name is 400.
  - `node names are unique among siblings`: two root nodes `AWS` in one environment is 409; in two environments is 201.
  - `a deployment element stays in its environment`: moving a node under a node of another environment is 400 with field `parent`; moving a node into its own descendant is 400.
  - `deleting a container deletes its instances`, `deleting an environment deletes everything in it` (the `Deletion` over MCP is tested in Task 9; here `GET` is 404).
  - `twenty nested nodes are deleted with the outermost`: create a chain of 20, delete the first, `GET /elements?environment=$live` total 0. (Review Focus 1.)
  - `environment names are unique in the workspace`: 409 `name_taken`.
  - `deployment comes with the whole model`: `GET /model` has `deploymentEnvironments` and the deployment elements.

- [ ] **Step 2: Run and see them fail.** Run: `gw --tests 'com.askruedi.DeploymentApiTest'`. Expected: FAIL, 404.
- [ ] **Step 3: Write the migration** ×3.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the whole backend suite.** Run: `gw`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(model): deployment environments, nodes and instances`

### Task 9: Deployment relationships and MCP

**Files:**
- Create: `model/mcp/EnvironmentTools.kt`
- Modify: `model/domain/{ElementRules.kt,RelationshipService.kt}`, `model/mcp/{ModelTools.kt,ModelGuide.kt}`
- Test: additions to `RelationshipApiTest.kt` and `McpModelTest.kt`

**Interfaces:**
- Produces:
  - `mayConnect` covers the deployment rows of the spec's table. `RelationshipService` also requires both deployment ends to be in one environment and applies the ancestor rule to nested nodes.
  - MCP `environment_create(workspace, name, description?)`, `environment_update(workspace, id, version, name?, description?)`, `environment_delete(workspace, id)` returning the `Deletion`; `environment`, `instances`, `instanceOf` on `element_create`; `instances` on `element_update`; `environment` on `element_list`.
  - Outline: after the static model, per environment a heading `deployment_environment Name id=… version=… | description`, its nodes as `- deployment_node Name [technology] x instances id=… version=…` (the `x …` part only when not `1`), nested by indentation, with `- infrastructure_node …` and `- container_instance of System / Container id=… version=…` lines.

- [ ] **Step 1: Write the failing tests.**

```kotlin
@Test fun `deployment elements connect as Structurizr allows`() {
    fun rel(s: String, t: String) = post(rels, """{"source":"$s","target":"$t"}""").then()
    rel(nodeA, nodeB).statusCode(201)
    rel(lb, nodeA).statusCode(201); rel(lb, dns).statusCode(201); rel(lb, webInstance).statusCode(201)
    rel(webInstance, lb).statusCode(201); rel(systemInstance, lb).statusCode(201)
    rel(webInstance, apiInstance).statusCode(400).body("errors.field", hasItems("target"))
    rel(nodeA, lb).statusCode(400); rel(customer, nodeA).statusCode(400); rel(nodeA, store).statusCode(400)
    rel(lb, lbInStaging).statusCode(400).body("errors.field", hasItems("target"))
    rel(outerNode, innerNode).statusCode(400)
}
```

  MCP: `deployment can be modelled over MCP and read in the outline` (environment, two nested nodes with `instances` `3`, an instance; the outline has `- deployment_node EKS [Kubernetes] x 3 id=` and `- container_instance of Online Store / Web App id=`); `deleting an environment reports what went with it` (`also` has `deployment_node` and `container_instance`); `the tool list has 21 tools`; `the guide explains deployment` (contains `deployment_node`, `instanceOf`, `1..N`).

- [ ] **Step 2: Run and see them fail.** Run: `gw --tests 'com.askruedi.RelationshipApiTest' --tests 'com.askruedi.McpModelTest'`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the whole backend suite.** Run: `gw`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(model): deployment relationships and MCP tools`

### Task 10: Deployment in the app

**Files:**
- Regenerate: `frontend/src/api/schema.d.ts`
- Modify: `frontend/src/api/{types.ts,client.ts}`, `frontend/src/modules/model/{kinds.ts,tree.ts,queries.ts,useModel.ts,ElementForm.tsx,RelationshipForm.tsx,panes.tsx,deletion.ts,search.ts}`
- Create: `frontend/src/modules/model/EnvironmentForm.tsx`
- Test: additions to `tree.test.ts`, `deletion.test.ts`

**Interfaces:**
- Produces: `DeploymentEnvironment` type, `Model.deploymentEnvironments`, `api.environments(workspace)`, the four new collections; `KindInfo.fields.instances` and `.instanceOf`; the tree's Deployment section: environments (`type: "environment"`, link `?environment=<id>`, add `Deployment node`), nodes (hint `× 3` when instances is not `1`, else the technology; adds `Deployment node`, `Infrastructure node`, `Software system instance`, `Container instance`), infrastructure nodes, instances labelled with what they instantiate; the section's add is `Deployment environment`. `ElementForm`: Instances field; Instance of as a select when creating and read-only afterwards; no Name or Description for instances. `RelationshipForm` offers as targets only kinds `mayConnect` allows for the source, mirrored in `kinds.ts` as `canConnect(source: Kind, target: Kind): boolean`. `EnvironmentForm` with Name, Description, Save, Delete.

- [ ] **Step 1: Write the failing tests.**

```ts
it("shows deployment by environment, with instances named after what they instantiate", () => {
  const deployment = buildTree(modelWithDeployment, "")[3]
  expect(deployment.title).toBe("Deployment")
  const live = deployment.nodes[0]
  expect(live).toMatchObject({ type: "environment", label: "Live" })
  expect(live.children[0].children[0]).toMatchObject({ label: "EKS", hint: "× 3" })
  expect(live.children[0].children[0].children[0].label).toBe("Web App")
})
```

  Also: `deletion.test.ts` for an environment ("This also deletes 2 deployment nodes and 1 instance."); `kinds.test.ts` `canConnect` agrees with the spec's table for all 64 pairs.

- [ ] **Step 2: Run and see them fail.** Run: `cd frontend && npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the frontend checks.** Run: `cd frontend && npm test && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(frontend): deployment in the tree and the details`

### Task 11: End to end, the three databases and the documents

**Files:**
- Create: `frontend/e2e/full-model.spec.ts`
- Modify: `CLAUDE.md`, `README.md`, `frontend/README.md`, the spec's status line

- [ ] **Step 1: Write the browser test** `a model is built in the app and read back through REST and MCP`: create a workspace through REST; in the app add a software system, a container in it, a component in the container, a person, a relationship from the person to the container, a group with the container in it, an environment, a node and a container instance; assert the tree shows each; then `GET /api/workspaces/<key>/model` has 6 elements, 1 relationship, 1 group and 1 environment, and `model_outline` over MCP contains the container's line and the relationship's line.
- [ ] **Step 2: Build and run it.** Run: `gw :backend:build -x test` then `cd frontend && npm run test:e2e`. Expected: both specs PASS.
- [ ] **Step 3: Run the backend suite on MySQL and PostgreSQL.** Run: `backend/scripts/test-databases.sh up`, `gw -Pdb=mysql`, `gw -Pdb=postgres`, `backend/scripts/test-databases.sh down`. Expected: PASS on both.
- [ ] **Step 4: Update the documents.** `CLAUDE.md`: the Model module's scope is the eight kinds, relationships, groups and deployment. `README.md` and `frontend/README.md`: the model, the API paths and the MCP tools. The spec's status becomes "implemented".
- [ ] **Step 5: Commit** `test: browser test for the full model; docs`
