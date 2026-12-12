# The full C4 model

Status: implemented on branch `mvp`, 2026-12-06

## Summary

The Model module grows from people and software systems to everything C4 describes outside
of diagrams: containers and components, relationships between elements, named groups, and
the deployment side (environments, deployment nodes, infrastructure nodes and instances of
software systems and containers). REST, MCP and the workspace screen all cover the whole of
it.

The decisions that shape the rest:

- **Every element kind lives in the one `model_element` table.** Relationships, groups and
  deployment environments each get a table of their own.
- **Ruedi follows c4model.com, and Structurizr where c4model.com is silent.** c4model.com
  defines the abstractions but says little about deployment and nothing about groups or
  which elements a relationship may connect. Structurizr is the C4 author's own tool, so
  its rules are the closest thing to a reference.
- **The explorer becomes a model tree.** The middle pane stays as it is. There
  is still no diagram canvas; that belongs to the Views module.
- **MCP covers every capability Ruedi offers.** The MVP's "stay near ten tools" is dropped
  at the product owner's request.
- **The work is built in three stages** (static model, groups, deployment). Each leaves a
  working application with passing tests.

## Why

Creating, managing and visualising C4 models is Ruedi's first core feature. The MVP proved
the platform on the thinnest slice of C4. A model with only people and software systems
cannot describe a system's architecture, and nothing can be drawn from it beyond a context
diagram. The Views module needs the complete model underneath it first.

## Goals

1. The model holds all eight C4 element kinds, with the containment C4 gives them.
2. Elements can be connected by unidirectional, labelled relationships.
3. People and software systems, the containers of a system and the components of a container
   can be put into named groups.
4. The deployment of software systems and containers can be modelled per environment.
5. Everything a person can do in the app, an agent can do over MCP, and both can be done
   over REST.
6. The explorer shows the model as a tree a person can fold, filter and act on, modelled on
   common model-tree explorers.
7. The tests run on SQLite, MySQL and PostgreSQL.
8. Existing workspaces keep their people and software systems unchanged.

## Non-goals

- Views, diagrams and the canvas. They are the Views module.
- Implied relationships (a person uses a container, therefore uses its software system) and
  the copies of container relationships between container instances. Both are derived when
  a diagram needs them and are never stored. They arrive with Views.
- Nested groups, and groups for deployment nodes.
- Structurizr's deployment groups, tags, properties, URLs, perspectives and health checks.
  None of them is part of C4.
- The code level. C4 advises against modelling it by hand.
- A batch operation with a dry run for agents. It is a good next round.
- Import and export, undo, live updates.

## Anti-goals

- Anything that contradicts C4: a custom element kind, a container outside a software
  system, a bidirectional relationship.
- The model stores anything that belongs to a diagram, such as positions or colours.
- Rules that only warn. What Ruedi enforces is an error; what C4 merely recommends is
  guidance in the agent guide.
- REST and MCP apply different rules. All rules stay in the services.
- Module code that branches on the database kind.

## What C4 and Structurizr say

c4model.com was read again for this design (abstractions, container, component, deployment,
system landscape, notation and the FAQs), and so was the Structurizr DSL reference with its
cookbook pages on groups, deployment and implied relationships.

| Source | What it says | What Ruedi does |
| --- | --- | --- |
| c4model.com | "A software system is made up of one or more containers"; each container "contains one or more components". | A container always has one software system as its parent. A component always has one container. |
| c4model.com | A container "represents an application or a data store", something that "needs to be running in order for the overall software system to work". It is not a Docker container. | The agent guide and the app's help text say so. |
| c4model.com | "Every container and component should have a technology explicitly specified." | Containers and components have an optional `technology`. The guide asks for one. |
| c4model.com | "Every line should represent a unidirectional relationship", "should be labelled", and relationships between containers "should have a technology/protocol explicitly labelled". | A relationship has one source, one target, a description and a technology. Description and technology are optional in the model; the guide asks for both. |
| c4model.com | A deployment diagram shows "one or more software systems within a single deployment environment". A deployment node is "where an instance of a software system/container is running"; "deployment nodes can be nested". Infrastructure nodes are things "such as DNS services, load balancers, firewalls". | Deployment elements belong to exactly one deployment environment. Nodes nest. Instances and infrastructure nodes sit inside nodes. |
| c4model.com | Groupings such as subsystems, bounded contexts or layers are not abstractions. Adding levels is "an advanced manoeuvre". | A group is not an element. It has no relationships and never appears as a parent. |
| Structurizr | Groups hold "elements of the same type": people and software systems at model level, containers in a software system, components in a container. A group has only a name. | The same three places, and only a name. |
| Structurizr | Permitted relationships: person, software system, container and component may each connect to any of the four. Deployment node → deployment node. Infrastructure node → deployment node, infrastructure node, software system instance, container instance. Software system instance → infrastructure node. Container instance → infrastructure node. | Ruedi enforces exactly this table. |
| Structurizr | A deployment node has name, description, technology and `instances`, "a static number, or a range (e.g. 0..1, 1..3, 5..10, 0..N, 1..N)". | The same fields. |
| Structurizr | Instances name the software system or container they are an instance of and have no name of their own. | The same. An instance is shown under the name of what it instantiates. |
| Structurizr | It has no internal/external attribute any more; groups took its place. | Ruedi keeps `external` on people and software systems, as decided for the MVP, and adds groups beside it. |

## Approaches considered

### Where the new things are stored

- **One element table for all eight kinds (chosen).** `model_element` gains the columns the
  new kinds need. Relationships, and later view membership, point at "any element" with one
  foreign key. This is what the MVP design prepared for. The cost is a table whose columns
  do not all apply to every kind; the service enforces which apply.
- **The static model in `model_element`, deployment in its own tables.** The types are
  tidier. But a relationship can connect an infrastructure node to a container instance, so
  relationships and views would need two kinds of pointer.
- **A table per kind.** Ruled out by the MVP design for the same reason.

The product owner left this choice to Claude.

### What agents get over MCP

The product owner decided this: MCP covers the capabilities Ruedi offers, and the limit on
the number of tools "was made up by a predecessor and can go". The alternatives were to keep
ten tools by making them generic over every kind of thing, which makes each tool harder to
use correctly, or to add a batch tool now, which is deferred.

### What the middle pane shows until Views exist

The product owner chose to keep it minimal: cards for people and software systems, as today.
The alternative was a page for the selected element with its children as cards and a table
of its relationships. Hierarchy lives in the tree; relationships are listed and edited in
the inspector.

### Order of work

One design, three stages: the static model, then groups, then deployment. Groups and
deployment both build on the static model and do not depend on each other.

## Design

### Element kinds

The list stays closed. Four kinds are added to the static model and four make up deployment.

| Kind | Parent | Fields beyond name and description |
| --- | --- | --- |
| `person` | none | `external`, `group` |
| `software_system` | none | `external`, `group` |
| `container` | a software system, required | `technology`, `group` |
| `component` | a container, required | `technology`, `group` |
| `deployment_node` | another deployment node, or none | `environment`, `technology`, `instances` |
| `infrastructure_node` | a deployment node, required | `technology` |
| `software_system_instance` | a deployment node, required | `instanceOf` |
| `container_instance` | a deployment node, required | `instanceOf` |

Every element keeps `id`, `workspace`, `kind`, `createdAt`, `updatedAt` and `version`.

- **`technology`** is optional text of at most 255 characters.
- **`external`** applies to people and software systems only. Containers and components take
  theirs from their software system; it is not stored and the API returns it as `null`.
- **`environment`** is the id of the deployment environment. It is required when a
  deployment node is created without a parent. Every other deployment element takes it from
  its parent. The API returns it on all four deployment kinds. It never changes.
- **`instances`** says how many of a deployment node there are: a whole number or a range,
  such as `4`, `1..3`, `0..N`. It matches `^\d+(\.\.(\d+|N))?$`, and in a range of two
  numbers the second is not smaller than the first. It defaults to `1`.
- **`instanceOf`** is the id of a software system (for a software system instance) or a
  container (for a container instance) in the same workspace. It is fixed at creation.
- **Instances have no name or description of their own.** The API returns the name of what
  they instantiate as their `name`. Sending a name or description when creating an instance,
  or through MCP, is an error. A `PUT` may send the name back as it was read, like the
  other fields that cannot change; any other value is an error.

### Rules for elements

Each is an error when broken, through REST and MCP alike.

1. `kind` is one of the eight and cannot change.
2. The parent is of the kind the table above allows. People and software systems have none.
3. A name is unique among the elements of the same kind under the same parent. For people
   and software systems that is the workspace, as today. For deployment nodes without a
   parent it is the environment. Comparison uses the normalised name, as today.
4. A deployment node holds at most one instance of a given software system or container.
   More copies are what the node's `instances` is for.
5. A field that does not apply to the kind is rejected: `technology` on a person,
   `external` on a container, and so on.
6. `group`, when given, is a group whose parent is the element's parent (see Groups).
7. **Moving.** An update may change the parent of a container, a component, a deployment
   node, an infrastructure node or an instance. The new parent must be of the allowed kind.
   A deployment element stays in its environment, and a deployment node cannot move into
   itself or its own descendants. The name must be free at the destination. A move is
   refused if it would leave a relationship between an element and one of its own ancestors
   (see Relationships). A group does not travel: through MCP, a move without a `group`
   clears it; through REST's `PUT`, the body's `group` must be `null` or a group of the new
   parent.
8. **Deleting** an element also deletes everything inside it, every group that belongs to it
   or to something inside it, every instance of it or of something inside it, and every
   relationship that touches any of those. Nothing asks for an extra flag; this matches how
   deleting a workspace deletes its model. The MCP tool reports what went with it, and the
   app's confirmation says so before the fact.

Name, description and version rules are unchanged from the MVP.

### Relationships

A relationship has `id`, `workspace`, `source`, `target`, `description`, `technology`,
`createdAt`, `updatedAt` and `version`.

- `source` and `target` are element ids. `description` is optional, at most 2,000
  characters. `technology` is optional, at most 255 characters.

Rules:

1. Source and target are different elements of the same workspace.
2. The pair of kinds is one Structurizr permits:

   | Source | May point at |
   | --- | --- |
   | person, software system, container, component | person, software system, container, component |
   | deployment node | deployment node |
   | infrastructure node | deployment node, infrastructure node, software system instance, container instance |
   | software system instance, container instance | infrastructure node |

3. Deployment elements at both ends are in the same environment.
4. Neither end is an ancestor of the other. A container cannot have a relationship with its
   own software system or with one of its own components.
5. Two relationships with the same source and target must differ in their description,
   compared in normalised form. An empty description counts as a value. The error code is
   `relationship_exists`.
6. An update may change source and target; the result must pass the same rules.

Relationships between container instances are not stored. They follow from the
relationships between the containers and will be derived by Views.

### Groups

A group has `id`, `workspace`, `parent`, `name`, `createdAt`, `updatedAt` and `version`.

- `parent` is `null`, a software system or a container. A group with no parent holds people
  and software systems. A software system's groups hold its containers. A container's groups
  hold its components.
- `parent` is fixed at creation.
- The name is unique among the groups with the same parent.
- Membership is the element's `group` field. An element is in at most one group.
- Groups do not nest.
- `colour` is optional: one of `blue`, `violet`, `magenta`, `red`, `amber`, `yellow`,
  `green`, `teal`, `white`, `black`. The elements in the group, and what is inside them, are drawn in shades of it
  instead of the workspace's colour (also one of these; blue unless chosen), unless a
  group further in has a colour of its own. External
  elements stay grey. Added after the first version; see `design/DESIGN.md`.
- Deleting a group leaves its members in place, ungrouped. Their versions do not change.

### Deployment environments

A deployment environment has `id`, `workspace`, `name`, `description`, `createdAt`,
`updatedAt` and `version`. The name is unique within the workspace. Deleting an environment
deletes every deployment element in it.

### Storage

`model_element` gains `parent_id`, `technology`, `group_id`, `environment_id`,
`instance_of_id` and `instances`. Three tables are new: `model_relationship`, `model_group`
and `model_deployment_environment`. All carry `workspace_id` and go when the workspace goes.

The existing unique constraint on workspace, kind and name has to widen to include the
parent. Existing rows are people and software systems and need no data change.

Each stage adds its own migration version, once per database.

### REST API

All paths are under `/api/workspaces/{workspace}/model`.

| Path | Purpose |
| --- | --- |
| `GET /` | The whole model in one answer: `elements`, `relationships`, `groups`, `deploymentEnvironments`. Not paged. The app loads a workspace with it. |
| `GET /elements`, `GET /elements/{id}` | Elements of any kind. Read only. Filters: `kind`, `parent`, `environment`, `group`, `external`, `q`, `ids`. |
| `/people`, `/software-systems` | As today, plus `group`. |
| `/containers`, `/components` | List, create, read, update, delete. Filter: `parent`. |
| `/relationships` | List, create, read, update, delete. Filters: `source`, `target`, `element` (either end), `q` on the description. |
| `/groups` | List, create, read, update, delete. Filter: `parent`; `parent=none` gives the workspace's own groups. |
| `/deployment-environments` | List, create, read, update, delete. |
| `/deployment-nodes`, `/infrastructure-nodes`, `/software-system-instances`, `/container-instances` | List, create, read, update, delete. Filters: `environment`, `parent`; instances also `instanceOf`. |

- Every element is returned in one shape with all the fields above; those that do not apply
  to its kind are `null`.
- Lists, paging, sorting, `PUT` with `version`, errors and unknown-field handling follow the
  MVP's conventions.
- New error code: `relationship_exists` (409). Everything else is `validation_failed`,
  `not_found`, `name_taken` or `stale_version`.

### MCP

| Tool | Purpose |
| --- | --- |
| `modeling_guide` | Now explains all eight kinds, groups, environments, relationships and their rules, generated from the constants the code enforces. |
| `workspace_list`, `workspace_create`, `workspace_update`, `workspace_delete` | Unchanged. |
| `model_outline` | The whole model, compact: the tree of elements with groups, then deployment by environment, then relationships. One line per thing, with id and version. |
| `element_list` | Elements by `kind`, `parent`, `environment`, `group`, `q`, paged. For models too large to read whole. |
| `element_get`, `element_create`, `element_update`, `element_delete` | All eight kinds. Create and update take the fields of the kind. |
| `relationship_list`, `relationship_create`, `relationship_update`, `relationship_delete` | Relationships; the list filters by element. |
| `group_create`, `group_update`, `group_delete` | Groups. |
| `environment_create`, `environment_update`, `environment_delete` | Deployment environments. |

That is 21 tools. Updates change only the fields given and must carry `version`. Delete
tools are marked destructive and report what was deleted with the thing. Groups and
environments are read through `model_outline`.

### The workspace screen

The frame, the rail and the three panes stay. The selection stays in the address:
`?element=`, and new `?relationship=`, `?group=` and `?environment=`.

**Explorer, left: a model tree.**

```
┌──────────────────────────────┐
│ Filter elements…             │
│                              │
│ PEOPLE                     + │
│   ☺ Shopper              ext │
│   ☺ Support Agent            │
│ INTERNAL SYSTEMS           + │
│ ▾ ⬡ Online Store      + ⧉ 🗑 │  ← actions appear on hover
│   ▾ ▢ Storefront             │  ← a group
│       ◍ Web Storefront       │
│       ▯ Mobile App           │
│   ▾ ▤ Order Service          │
│       ◇ Checkout Controller  │
│       ◇ Payment Client       │
│     ▤ Orders DB              │
│   ⬡ Back Office              │
│ EXTERNAL SYSTEMS           + │
│   ☁ Payment Provider         │
│ DEPLOYMENT                 + │
│ ▾ Live                       │  ← an environment
│   ▾ ▣ AWS eu-west-1          │
│     ▾ ▣ EKS cluster     × 3  │
│         ↳ Order Service      │  ← a container instance
│       ⇄ Load balancer        │
└──────────────────────────────┘
```

- Four sections: People, Internal systems, External systems, Deployment. External people
  stay under People with the `ext` marker they have today.
- Rows fold with a chevron. Each kind has its own icon. The selected row is highlighted.
- The filter keeps a row if its name or technology matches, and keeps its ancestors.
- On hover a row shows its actions: add (a menu of what may be created inside it), copy a
  reference (the element's id, for pasting to an agent) and delete. An agent chat action is left out.
- A section's `+` adds what belongs there: a person; a software system or a group; an
  external software system; a deployment environment.
- A group is a row that holds its members. A workspace-level group shows in every section
  where it has members: People, Internal systems and External systems. A group with no
  members shows under Internal systems.

**Middle.** Cards for people and software systems, grouped as People, Internal systems and
External systems, the names the tree uses (the product owner asked for the two to match).

**Inspector, right.** It shows what is selected.

- **An element:** name, description, and the fields of its kind: technology; external;
  parent, as a list to move it; group; instances; what it is an instance of (read only).
  Below them a Relationships section lists outgoing and incoming relationships as
  `→ Target · description [technology]`, each a link to that relationship, with a button to
  add one starting from this element.
- **A relationship:** source, target, description, technology.
- **A group:** name, and its members as links.
- **An environment:** name and description.

Every form keeps the explicit Save, the field errors and the "changed elsewhere" notice of
the MVP. Delete asks first and counts what goes with it, for example: "This also deletes 4
containers, 12 components, 2 groups, 3 instances and 20 relationships."

**Search** in the top bar finds elements of every kind by name.

### Stages

1. **Static model.** Parent and technology on elements; containers and components;
   relationships; the whole-model read and `GET /elements`; the MCP tools for them; the
   tree, the inspector's new fields and its Relationships section.
2. **Groups.** The group table and `group` on elements; REST and MCP; group rows in the
   tree; the group field and the group form.
3. **Deployment.** Environments and the four deployment kinds; their relationship rules;
   REST and MCP; the Deployment section of the tree; inspector fields.

After each stage the backend tests pass on SQLite and the frontend's tests and build pass.
After the last, the backend tests also pass on MySQL and PostgreSQL.

### Testing

- **Rules:** a REST test for every rule above, including each row of the relationship
  table, moves and what a delete takes with it.
- **MCP:** every new tool; one test that creates through REST and reads through MCP and the
  reverse for each new kind of thing; rule violations carry the same codes as REST.
- **Migration:** a database with MVP data migrates and keeps its people and software
  systems.
- **Frontend:** component tests for the tree (folding, filter, groups) and for the
  inspector's forms.
- **End to end:** the browser test builds a small model in the app (a software system, a
  container, a component, a relationship, a group, an environment with a node and an
  instance) and confirms it through REST and MCP.

Product code is written test-first.

### Documents

`CLAUDE.md`'s line that only Person and Software System are in scope, the README's
description of the model and the frontend README are brought up to date.

## Calls made for you to check

Claude decided these. Any can change before the plan is written.

1. **Groups are flat** and exist for the static model only. Structurizr allows nesting.
2. **A group has only a name**, as in Structurizr. A deployment environment has a name and
   an optional description.
3. **Delete takes everything inside with it** and needs no extra confirmation in the API.
4. **One instance of a container per deployment node.** Several copies are the node's
   `instances`.
5. **Two relationships between the same pair must differ in description.**
6. **No relationship between an element and its own ancestor**, and none from an element to
   itself.
7. **Elements can be moved to another parent**; a deployment element cannot leave its
   environment.
8. **Containers and components have no `external` of their own.**
9. **Description and technology on a relationship are optional**, with the guide asking for
   both. This follows the MVP's stance on descriptions.
10. **The tree's first section is called People**, C4's word, not Actors.
11. **`element_list` and `relationship_list` are added to MCP**, so an agent can read part
    of a large model. Groups and environments are read through the outline only.
12. **The whole model is returned unpaged** by `GET /model` for the app.
13. **A workspace-level group appears in each tree section where it has members**, so it
    can show up to three times.
14. **A `PUT` on an instance may echo the name it read.** Settled after the builder's
    review, to keep "read, change, send back" working.
15. **The attribute `location` is now `external`, a boolean.** The product owner decided this:
    a person or software system is either outside the organisation the workspace describes or
    not. The word "ownership" was tried and rejected, and `external` is also what C4-PlantUML stores. `internal` and `external` as words stay in the app's labels and in the
    outline. The column, the API field and filter (`?external=true`), the MCP argument and the
    `?external=true` address all change; migrations `V202612061500` and `V202612061600` do it.

## Left to the builder

- Column types, constraint names and how the name constraint is widened on each database.
- How instance rows satisfy the name columns.
- Whether request bodies are one shape per kind or shared, provided a field that does not
  apply is rejected.
- How descendants are found and deleted, provided the result is the same on all three
  databases.
- The exact text of `model_outline`, provided it is one compact line per thing.
- Icons, spacing and the look of the tree's rows, within the existing design tokens.

## Sources

- c4model.com: abstractions, software system, container, component, the abstractions FAQ,
  deployment diagram, system landscape diagram, notation, the diagrams FAQ and the general
  FAQ, read on 2026-12-06.
- Structurizr DSL language reference and the cookbook pages on groups, deployment groups,
  implied relationships and deployment views, read on 2026-12-06.
- `docs/superpowers/specs/2026-12-05-mvp-design.md`.
