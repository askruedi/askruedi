# The Views module

Status: design, 2026-12-07. Reviewed by a builder; the product owner asked for the plan to
be written and reviews both together.

## Summary

Ruedi gets its second module. A view is a saved C4 diagram of a workspace's model: a system
landscape, a system context, a container diagram or a component diagram. It is drawn on a
React Flow canvas in the middle pane of a new Views area, beside Model in the rail.

The decisions that shape the rest:

- **Model and Views are two places.** Model stays as it is and knows nothing about views.
  Nobody working on the model is ever "in a view". The product owner named the opposite as
  what he dislikes most in other tools.
- **A view is created by smart add.** Picking "Container diagram for Online Store" puts on
  the view what C4 says belongs there, arranged automatically. Agents get the same call.
- **A view is a snapshot that notices.** Its contents are a fixed list. When the model moves
  on, the view says what now fits and is not on it, and offers to add it.
- **Relationships are drawn on the canvas.** Dragging from one card
  to another creates the relationship in the model. So Views may change the model, through
  Model's own services and rules; Model never changes a view.
- **Which lines a view shows is never stored.** They follow from the model. A view stores
  where its cards are and, once set by hand, which side of a card a line attaches to.
- **Colour follows C4-PlantUML.** An element's colour follows from its C4 type and from
  whether it is external, with C4-PlantUML's palette taken over 1:1: the same on the
  canvas, in the tree and on the cards.
- **The work is built in four stages.** Each leaves a working application with passing tests.

## Why

Creating, managing and visualising C4 models is Ruedi's first core feature, and so far
nothing is visualised. The request started as "show the selected element and its siblings on
a canvas in Model's middle pane". Talking it through, the product owner turned it round:
build Views first, as a module of its own, and leave Model alone. The canvas and stored
positions were always meant to live there (both earlier designs say so), and it avoids
the blur where every edit to the model happens inside some diagram.

## Goals

1. A person can create a system landscape, a system context, a container diagram and a
   component diagram, each in one step, and get a readable picture without placing anything.
2. A person can arrange a view by hand, add and remove elements, and the arrangement stays.
3. A view never changes behind anyone's back, and never goes stale silently.
4. A person can draw a relationship between two cards, and edit or delete what is selected,
   without leaving the view.
5. Everything a person can do in Views, an agent can do over MCP, and both over REST.
6. Model's screen is unchanged except for colour and one new section in the inspector.
7. A person can tell at a glance, anywhere in the app, whether something is a person, a
   software system, a container or a component, and whether it is external.
8. The tests run on SQLite, MySQL and PostgreSQL.

## Non-goals

- Deployment views. They need nested nodes and lines between instances, and are the next
  design. Dynamic diagrams are not planned.
- The picture in Model's middle pane that started this (the selected element among its
  siblings). Once the canvas exists it can be shown there unsaved; that is a later round.
- Views that start empty, and views of no C4 kind ("custom").
- Per-line looks: dragging labels, bending lines, colours, line styles, arrowheads.
- Duplicating elements, copy and paste, and deleting an element from the model on the canvas.
- Hiding an element or a line on a view without removing it.
- Model's groups drawn as frames.
- Export (image, Structurizr, Mermaid), undo, live updates.

## Anti-goals

- Anything that contradicts C4: a component on a landscape, a view kind of Ruedi's own.
- Model depending on Views, in the backend or the frontend.
- A view whose contents change without someone asking for it.
- A view that stores which relationships exist. That is the model's to say.
- REST and MCP applying different rules. All rules stay in the services.
- A colour written into a component instead of taken from a token.
- Module code that branches on the database kind.

## What C4 and Structurizr say

| Source | What it says | What Ruedi does |
| --- | --- | --- |
| c4model.com | A system landscape shows people and software systems "within the chosen scope". | `system_landscape` has no scope and takes people and software systems. |
| c4model.com | A system context diagram shows "the software system in scope" with "people and software systems directly connected" to it. | `system_context` is scoped to one software system, which is always on it. |
| c4model.com | A container diagram's scope is "a single software system"; its primary elements are "containers within the software system in scope", its supporting elements "people and software systems directly connected to the containers". | `container` is scoped to one software system. The system is drawn as a frame, not a card. |
| c4model.com | A component diagram's scope is "a single container"; supporting elements are "containers (within the software system in scope) plus people and software systems directly connected to the components". | `component` is scoped to one container, drawn as a frame. |
| c4model.com | "Think about the software architecture model as being a data structure that you can visualise in different ways." | A view references elements. It copies nothing and one element can be on many views. |
| Structurizr | Permitted elements: landscape and context take people and software systems; container views add containers; component views add components. | Ruedi enforces exactly this. |
| Structurizr | An element cannot be added to a view that already shows its parent or child. | An element is never on a view together with one of its ancestors. |
| Structurizr | `include *` adds the default set for the view's kind. | Smart add (below). |
| Structurizr | Implied relationships: a relationship of a child is shown on its parent when the child is not on the diagram. | Lines are derived the same way and never stored (see Lines). |

## Approaches considered

### What a view holds

- **A snapshot.** A fixed list. Simple, but views go stale without anyone noticing.
- **A living rule.** The view re-runs its rule each time. Never stale, but a diagram someone
  arranged changes while they are not looking.
- **A snapshot that notices (chosen by the product owner).** A fixed list, plus the rule it
  was made by. The view reports what the rule would add or drop today and applies it only
  when asked.

### Changing the model from a view

- **Not at all.** The strictest separation, but adding a missing relationship means leaving
  the view.
- **A doorway:** the canvas links into Model's forms and never writes itself. Claude's pick.
- **On the canvas (chosen by the product owner):** drag from one card to another and
  the relationship exists. "I want it exactly the same." The separation that matters to him
  is the other direction: working on the model must not require a view.

### Where arranging happens

- **On the server (chosen).** "Arrange this view" is something a person can do, so by
  Ruedi's ground rules an agent must be able to do it over MCP, and a view an agent creates
  must look right the first time it is opened. That needs the layout in a service.
- **In the browser,** with a browser layout library such as dagre. Views made over MCP would
  have no positions until a person opens them, and agents could not arrange.

The product owner left this to Claude. The engine is the Eclipse Layout Kernel (ELK), a
Java library. See "Calls made" for its licence.

### Where lines come from

- **Derived on the server (chosen).** The view's answer lists its lines. One implementation
  serves the app and agents.
- **Derived in the browser.** The app already has the whole model, but agents would get a
  view without lines, or a second implementation.
- **Stored per view.** Ruled out: the model says which relationships exist.

### Order of work

One design, four stages: the server, the canvas to look at and arrange, working on the model
from the canvas, then the bridges back to Model and colour everywhere.

## Design

### Views

A view has `id`, `workspace`, `kind`, `scope`, `name`, `description`, `createdAt`,
`updatedAt` and `version`.

| Kind | Scope | May show |
| --- | --- | --- |
| `system_landscape` | none | people, software systems |
| `system_context` | a software system | people, software systems |
| `container` | a software system | people, software systems, containers |
| `component` | a container | people, software systems, containers, components |

Rules. Each is an error when broken, through REST and MCP alike.

1. `kind` and `scope` are fixed at creation. The scope is of the kind the table names and
   belongs to the workspace.
2. `name` is required, at most 255 characters and unique among the workspace's views, by the
   normalised form used for all names. `description` is optional, at most 2,000 characters.
3. A view shows only elements of the kinds its row allows, from its own workspace.
   Deployment elements are never on a view.
4. An element is never on a view together with one of its ancestors.
5. The scope of a container or component view is never a card on that view, and neither is
   an ancestor of the scope. It is the frame.
6. The scope of a system context view is always on the view. It cannot be removed.
7. A workspace may have any number of views of the same kind and scope.
8. Updating name or description needs `version`, as everywhere. Changes to what is on a
   view, where it is and where lines attach do not check or raise the version: dragging a
   card must not collide with someone renaming the view.

### Smart add: what fits a view

Each kind has a rule that says which elements fit. Creating a view puts exactly those on it.

| Kind | Fits |
| --- | --- |
| `system_landscape` | Every person and every software system. |
| `system_context` | The scope. Every person and every other software system connected to it. |
| `container` | Every container of the scope. Every person and every other software system connected to one of those containers. |
| `component` | Every component of the scope. Every other container of the same software system, every person and every other software system connected to one of those components. |

"Connected" is read from the model's relationships, with implied relationships counted:

- The **primary elements** are the scope itself (system context), the scope's containers
  (container) or the scope's components (component).
- A relationship counts when one end is a primary element or inside one, and the other end
  is neither.
- The other end is shown as the nearest thing the view may show. On a system context or
  container view that is the person or the software system it is or belongs to. On a
  component view, an end inside the same software system is shown as the container it is or
  belongs to; any other end as its person or software system.

So if Checkout Controller (a component of Order Service, in Online Store) calls Payment
Provider, then Payment Provider fits Online Store's system context, its container diagram
and Order Service's component diagram.

### The notice

A view remembers how each element got onto it: by the rule or by hand. It also remembers
what was taken off it by hand.

Whenever a view is read, the server compares it with what fits today and reports:

- **to add:** elements that fit, are not on the view and were not taken off by hand;
- **to remove:** elements the rule put there that no longer fit, for example a container
  that moved to another system.

Nothing changes until someone acts.

| Action | Effect |
| --- | --- |
| Accept the additions | They go onto the view, placed where they overlap nothing. Nothing else moves. |
| Dismiss the additions | They count as taken off by hand and are not offered again. |
| Accept the removals | They leave the view. |
| Dismiss the removals | They stay and count as added by hand. |
| Remove an element by hand | It leaves the view and is not offered again. |
| Add an element by hand | It goes on, and is never reported as "to remove". Adding something that was taken off by hand forgets that. |

An element deleted from the model disappears from every view.

**When the model moves under a view.** Rules 3 to 6 are checked when something is put on a
view. A later move in the model can still leave a view in a state they forbid: a container
on a view is moved into a software system that is also a card there, or the scope of a
component view is moved into a system that is a card on it. The view does not change by
itself, and Model neither knows nor refuses. Instead:

- A card that sits on a view beside one of its own ancestors is reported as "to remove",
  however it got there. So is a card that is an ancestor of the view's scope.
- These removals can be accepted but not dismissed. The notice says why: "Billing is now
  part of Payment Provider, which is on this view."
- Until someone accepts, the view stays usable. Lines go to the nearest card as always, the
  card is drawn without a frame, and moving or adding other cards works.
- An element is not offered as "to add" while one of its ancestors or something inside it
  is a card on the view.

### Lines

A view's lines are worked out from the model each time the view is read.

1. For each relationship, each end is represented by the nearest of itself and its ancestors
   that is on the view. If either end has none, or both ends come out as the same card,
   there is no line.
2. A relationship whose two ends are themselves on the view is a **direct** line. Each
   direct relationship is its own line.
3. All other relationships between the same two cards in the same direction form one
   **derived** line. It carries the description if it stands for one relationship, and
   "3 relationships" if it stands for several.
4. A derived line is not shown when a direct line runs between the same two cards in the
   same direction.

Per view and relationship, a view may store `sourceSide` and `targetSide`: `top`, `right`,
`bottom` or `left`. They apply to the line that stands for exactly that relationship. Unset,
the line attaches automatically. They go when the relationship goes.

### Frames

Cards that share a parent that is not itself on the view are drawn inside a frame named
after that parent: a software system around its containers, a container around its
components. On a component view the container's frame sits inside its software system's
frame, together with the system's other containers. Frames are computed in the browser from
where the cards are and are never stored.

### Arranging

A service in the backend places cards. All cards have one size, known to the server and the
app.

- It runs on **every card** when a view is created and when someone asks to arrange it.
- It runs on **new cards only** when elements are added without a position; cards already
  there do not move.
- The flow is top to bottom along the relationships, so people end up above the software
  they use. Cards that share a frame stay together and frames do not overlap.
- The same view and model always give the same arrangement.

Positions are whole numbers, the top-left corner of the card.

### Deleting

- Deleting a view deletes its contents. The model is untouched.
- Moving an element in the model changes no view (see "When the model moves under a view").
- Deleting an element from the model takes it off every view, and deletes every view scoped
  to it or to something inside it. Model's confirmation and the report of `element_delete`
  count those views ("This also deletes 2 views"). Model learns the number through an
  extension point it offers itself, in the manner of `WorkspaceCleanup`; it does not import
  Views.
- Deleting a relationship removes its stored sides on every view.
- Deleting a workspace deletes its views.

### Storage

Three tables, owned by `views`, all prefixed `views_`: the view; its elements (position, how
each got there, and what was taken off by hand); the stored sides of relationships. They
reference `workspace`, `model_element` and `model_relationship` and go when those go.

One migration version per stage that needs one, once per database.

### Backend layout

`com.askruedi.views` sits beside `model`, with the same four packages: `domain`,
`persistence`, `rest`, `mcp`. `views` may use `model` and `core`. `model` never uses `views`.
Relationships created from a view go through Model's `RelationshipService`; Views adds no
second way to write the model.

### REST API

All paths are under `/api/workspaces/{workspace}/views`.

| Path | Purpose |
| --- | --- |
| `GET /` | The workspace's views, without their contents. Paged and sorted by the usual conventions. Filters: `kind`, `scope`, `element` (views that show this element or are scoped to it), `q`. |
| `POST /` | Creates a view from `kind`, `scope`, `name`, `description`, puts on it what fits and arranges it. Returns it in full. |
| `GET /{id}` | The view in full: its fields; `elements`, each with `element`, `x`, `y`; `lines`, each with `id`, `source`, `target`, `relationships` (ids), `derived`, `sourceSide`, `targetSide`; and `pending` with `add`, `remove` and `conflicts` (element ids; `conflicts` are the removals that cannot be dismissed). |
| `PUT /{id}` | Changes name and description. Carries `version`. |
| `DELETE /{id}` | Deletes the view. |
| `PUT /{id}/elements` | Adds elements, or moves ones already there: a list of `element` with optional `x`, `y`. Without a position the server places it. With `move: true` it only moves: an element that is no longer on the view is skipped, so a drag that crosses someone's removal does not put the card back. |
| `DELETE /{id}/elements` | Removes the elements named by `ids`. |
| `POST /{id}/arrange` | Arranges every card anew. |
| `POST /{id}/catch-up` | Accepts or dismisses the pending additions, and likewise the pending removals; accepts the conflicts. |
| `PUT /{id}/relationships/{relationship}` | Sets `sourceSide` and `targetSide`; `null` puts a side back to automatic. |

Every call that changes a view returns it in full, so the app needs no second read. Errors
use the existing codes: `validation_failed`, `not_found`, `name_taken`, `stale_version`.
Unknown fields are rejected.

### MCP

| Tool | Purpose |
| --- | --- |
| `view_list` | The views of a workspace, with id, kind, scope and version. |
| `view_get` | One view, compact: its fields; one line per card with id, kind, name and position; one line per line as `Source → Target · description`; what is pending. |
| `view_create` | Kind, scope, name, description. Smart add and arranging happen here. |
| `view_update`, `view_delete` | Name and description; delete is marked destructive. |
| `view_add_elements`, `view_remove_elements` | By hand, with the rules above. |
| `view_move_elements` | Sets positions. |
| `view_arrange` | Arranges every card anew. |
| `view_catch_up` | Accepts or dismisses what is pending. |
| `view_set_attachment` | The sides a relationship's line attaches to. |

That is 11 tools. Relationships themselves are created with Model's existing tools. Views
adds its section to `modeling_guide`: the four kinds, what each may show, what fits, and how
lines are derived, generated from the constants the code enforces.

### The Views screen

Views is the second entry in the rail, at `/w/{workspace}/views`. The address carries what
is open: `?view=<id>`, and with it `&element=<id>` or `&relationship=<id>` for what is
selected on the canvas. `?new=<kind>&scope=<id>` starts a new view.

**Left: the list of views.**

```
┌──────────────────────────────┐
│ Filter views…              + │
│ SYSTEM LANDSCAPE             │
│   Acme landscape             │
│ SYSTEM CONTEXT               │
│   Online Store in context    │
│ CONTAINERS                   │
│   Online Store        ⧉ 🗑   │  ← actions appear on hover
│ COMPONENTS                   │
│   Order Service              │
└──────────────────────────────┘
```

- Four sections, one per kind, each listing its views by name. The filter matches names.
- `+` opens a menu: System landscape; System context for…; Container diagram for…;
  Component diagram for…. Choosing one opens the new-view form on the right.
- On hover a row offers to copy a reference for an agent and to delete the view. Delete asks
  first.

**Middle: the canvas.**

```
┌────────────────────────────────────────────────────────────────────┐
│ ■ Person ■ Container ■ External Software System  [ Add element ] [ Arrange ] │
│ 1 container fits this view and is not on it: Audit Log  [Add] [Dismiss] │
│                                                                    │
│              ┌──────────────┐                                      │
│              │ ☺ Shopper    │                                      │
│              └──────┬───────┘                                      │
│                     │ places orders                                │
│   ┌─ Online Store [Software System] ─────────┐                     │
│   │  ┌────────────┐        ┌────────────┐    │    ┌─────────────┐  │
│   │  │ Web App    │───────▶│ Orders DB  │    │    │ Payment     │  │
│   │  └─────┬──────┘        └────────────┘    │    │ Provider    │  │
│   └────────┼─────────────────────────────────┘    └─────────────┘  │
│            └──────────── takes payments via ───────────▲           │
│ [+] [−] [fit]                                          [ minimap ] │
└────────────────────────────────────────────────────────────────────┘
```

Looking and arranging:

- Pan, zoom and fit; a dotted background, zoom buttons and a minimap.
- A card shows the element's icon, name, technology, the start of its description and its
  kind, with "external" after the kind for something external. It is filled in its
  element's colours. All cards are the same size.
- The legend above the canvas lists only the kinds of element that are on the view, each
  with a swatch in its colours (see Colour).
- Dragging a card moves it; the new place is saved when it is dropped. Several cards can be
  selected and moved together. Dragging a frame by its header moves everything in it.
- **Add element** opens a picker of the elements that may be on this view and are not.
- **Arrange** places every card anew, after asking, since it discards a hand-made layout.
- Delete or Backspace on selected cards removes them from the view, without asking: the
  model is untouched and they can be added back.
- The notice bar appears when something is pending: one bar for additions, one for
  removals, and one for conflicts, which offers only Remove.
- With no view open, the middle pane offers the four kinds to create.

Connecting:

- Every card has a connection point on each of its four sides. Any point connects to any
  point on another card.
- Dragging from a point on one card to a point on another creates a relationship in the
  model from the first element to the second, with an empty description, and stores the two
  sides on this view. The new line is selected, so the right pane shows it ready for its
  description and technology.
- The same from the card's menu: right-click, "Connect", then click the target card.
- A drop is only possible where Model allows a relationship between the two kinds. Any
  other refusal by Model (for example a second undescribed relationship between the same
  two elements) is shown as its message.
- A selected line shows a grip at each end. Dragging a grip to another side of the same card
  changes where the line attaches on this view. It cannot be moved to another card.
- A derived line that stands for several relationships can be selected but not reattached
  or deleted.
- Delete or Backspace on a selected line deletes the relationship from the model, after the
  same confirmation Model shows.
- Right-click on a card: Open in Model, Connect, Copy reference, Remove from view. On a
  line: Copy reference, Delete relationship.

**Right: details.**

| What is selected | What the pane shows |
| --- | --- |
| Nothing, a view is open | The view: name and description with Save; kind and scope, read only, the scope as a link into Model; Delete view. |
| A card, or a frame's header | A strip "In this view" with Remove from view and Open in Model. Below it Model's own form for the element, editable, with its Relationships section and the sections other modules add. |
| A line for one relationship | Model's own form for the relationship. |
| A derived line for several | The relationships it stands for, each a link that opens its form. |
| A new view | Scope (a picker, except for a landscape), name filled in from kind and scope, description, Create. |

Model's forms behave as they do in Model: explicit Save, field errors, the "changed
elsewhere" notice. Their links to other elements and relationships keep the open view.
Deleting an element is not offered here.

### Bridges to Model

- **A Views section in Model's inspector.** Through the existing `detailSections` hook,
  Views adds a section to every element: the views that show it and the views scoped to it,
  each a link that opens the view with the element selected.
- **Zooming in.** A card for a software system offers "Containers", a card for a container
  "Components". It opens that view if there is one, a choice if there are several, and the
  new-view form already filled in if there is none.
- **Search.** The top bar's search finds views by name, with kind and scope as the hint.

Model's middle pane keeps its cards.

### Colour

Ruedi takes over C4-PlantUML's colours 1:1, from `C4_Context.puml`, `C4_Container.puml`,
`C4_Component.puml` and `C4.puml`. Coarser elements are darker.

| Element | Fill | Border | Text |
| --- | --- | --- | --- |
| Person | `#08427B` | `#073B6F` | white |
| Software System | `#1168BD` | `#3C7FC0` | white |
| Container | `#438DD5` | `#3C7FC0` | white |
| Component | `#85BBF0` | `#78A8D8` | black |
| External Person | `#686868` | `#8A8A8A` | white |
| External Software System | `#999999` | `#8A8A8A` | white |
| External Container | `#B3B3B3` | `#A6A6A6` | white |
| External Component | `#CCCCCC` | `#BFBFBF` | black |

A boundary has a dashed `#444444` border, no background and a `#444444` label. A line and
its label are `#666666`.

The rule:

- An element's colour follows from its type and from whether it is external: one of the
  eight rows.
- A person or a software system is external by its own `external`. A container or a
  component is external when its software system is.
- Wherever an element is shown in colour, it is a shape filled with its fill colour, with
  its border and text colour. Nothing else marks it as external: no dashed border, no
  second colour. The card says "external" in words, next to its kind.
- Deployment elements stay in the UI's neutral colours until deployment views are designed.
- The colours are the same in light and dark mode. Only the boundary and the line take the
  UI's light neutral on the dark canvas, so that they can be seen.
- One function in the Model module gives an element's palette row. Everything that colours
  an element asks it.

The colours are tokens in `frontend/src/index.css`. There is one base colour, `--c4-base`,
the Software System blue; the other three blues are CSS functions of it, and the external
greys, the boundary and the line are fixed. Changing the base gives a diagram in another
colour. `design/DESIGN.md` has the functions and how they were measured.

Where the colours show:

- **Canvas cards:** the whole card is filled, with its border and text colour.
- **Frames:** C4's boundary, dashed, with nothing behind the cards.
- **The legend** at the top of the canvas: one entry for each kind of element on the open
  view, in the order Person, Software System, Container, Component, External Person,
  External Software System, External Container, External Component. Each is a filled
  swatch in its colours.
- **The minimap:** each card in its fill and border colour.
- **Model:** a small filled tile under the icon in the tree, on the cards in the middle
  pane and at the head of the element form.

Selection is a neutral outline in the foreground colour. A selected card, frame or line is
marked with it; lines connected to the selected card are drawn stronger. Green is the
brand's colour only: buttons and the focus ring.

`design/DESIGN.md` has the palette, the rule and how the palette is built.

### Frontend layout

`frontend/src/modules/views/` and one line in `frontend/src/shell/modules.ts`. Views imports
from the Model module what it shows (forms, icons, kinds, the colour function, the model
query); Model imports nothing from Views. The canvas uses `@xyflow/react`. Its card, frame and line components are written for Ruedi, because other canvas code
is built around views that own their relationships.

### Stages

1. **Views on the server.** Tables and migrations; the rules; smart add; lines; the notice;
   arranging; stored sides; what a model delete takes with it; REST; MCP; the guide.
2. **The canvas, to look at and arrange.** The Views module in the app: list, new-view form,
   canvas with cards, frames and lines, the colours on the canvas, dragging, Add element,
   Remove, Arrange, the notice, the view's own form.
3. **Working on the model from a view.** Connecting, reattaching, deleting a line, Model's
   forms in the right pane, the menus.
4. **Bridges and colour everywhere.** The Views section in Model, zooming in, search, the
   colours in Model, `DESIGN.md`, the documents, the end-to-end test.

After each stage the backend tests pass on SQLite and the frontend's tests and build pass.
After the last, the backend tests also pass on MySQL and PostgreSQL.

### Testing

- **Rules:** a REST test for every rule: each kind's scope, each row of what a view may
  show, ancestors, the fixed scope card, names and versions.
- **Smart add and lines:** one model with relationships at every level, and for each kind
  the exact set that fits and the exact lines, including derived lines and the one hidden
  behind a direct line.
- **The notice:** each row of its table, that a model change alone never alters a view, and
  each case of a move that leaves a card beside its ancestor.
- **Arranging:** no two cards overlap, new cards leave old ones where they were, and the
  result is the same twice.
- **Deleting:** elements, scopes, relationships and workspaces, on all three databases.
- **MCP:** every tool; create through REST and read through MCP and the reverse; the same
  error codes as REST.
- **Frontend:** component tests for the list, the forms, the notice and the colour function;
  tests for turning a view's answer into cards, frames and lines.
- **End to end:** in the browser, create a container diagram, move a card, reload and find
  it where it was put, draw a relationship and confirm it through REST and MCP.

Product code is written test-first.

### Documents

`CLAUDE.md`'s line that only Model is in scope, the README and the frontend README are
brought up to date. `design/DESIGN.md` gains the palette and the rule.

## Calls made for you to check

Claude decided these. Any can change before the plan is written.

1. **The first version has four kinds.** Deployment views are the next design.
2. **Every view is made by smart add.** There is no empty start; you remove what you do not
   want, and the view remembers.
3. **The notice works both ways:** what to add, and what the rule put there that no longer
   fits. Things added by hand are never questioned.
4. **Removing something by hand is remembered,** so the notice does not nag.
5. **Arranging happens on the server, with ELK** (`org.eclipse.elk`, 0.12.2). ELK is under
   the Eclipse Public License 2.0; Ruedi is MIT since 2026-12-07 and its other dependencies
   are Apache-2.0 or MIT. An MIT project may use and ship an EPL-2.0 library unchanged. What
   it owes: ELK keeps its own licence, Ruedi's distribution says so and says where ELK's
   source is, and changes to ELK itself would have to be published. Ruedi makes none. All of
   ELK stays behind one class, so it can be swapped. If the product owner does not want an
   EPL dependency, or ELK cannot be made to work inside Quarkus, a layered layout of
   Ruedi's own takes its place and has to pass the same tests; that is more work in stage 1.
6. **A derived line hides behind a direct one** between the same two cards.
7. **Changes to a view's contents and layout do not use the version;** name and description
   do.
8. **Deleting a system or container deletes the views scoped to it,** and Model's
   confirmation says how many.
9. **The right pane in Views edits the model** with Model's own forms. Deleting an element
   stays in Model.
10. **Delete on a line asks first.** Ruedi has no undo.
11. **Arrange asks first,** for the same reason.
12. **Elements are added by hand through a picker,** not by dragging from a tree: the left
    pane of Views lists views, not the model.
13. **The colours are C4-PlantUML's, 1:1,** with one base colour and the other blues as
    functions of it. External elements are grey at every level.
14. **A container or component is external when its software system is,** and takes the
    external row of its own kind.
15. **Selection is a neutral outline,** so that it is never mistaken for an element's
    colour.
16. **Zooming in** from a card to its container or component view is included.
17. **Frames nest on a component view:** the container's frame inside its software system's.
18. **All cards are one size.**
19. **View names are unique in a workspace.**
20. **A move in the model never changes a view and is never refused because of one.** A card
    left beside its own ancestor is reported as "to remove" and that cannot be dismissed.
    Settled after the builder's review. The alternatives were to have Model refuse such a
    move, which makes Model depend on views, or to take the card off silently.
21. **React Flow is `@xyflow/react` 13,** the current release.
22. **The work is on the branch `views`,** cut from `master` on 2026-12-07.
23. **The first colour scheme was replaced** by the product owner's decision of 2026-12-07.
    It used colour for two things at once: green meant "a person", while blue and amber
    meant internal and external, for software only. So a colour never meant one thing, an
    external person had no place, and a dashed border and a legend with terms of Ruedi's
    own were added on top. Colour now follows C4's type and "external" together, as
    C4-PlantUML draws them.

## Left to the builder

- Table and column names beyond the `views_` prefix, column types and constraint names, and
  how "by the rule", "by hand" and "taken off by hand" are stored.
- The shape of the extension point through which Model learns what else a delete takes.
- The exact request body of `catch-up`, provided additions and removals can each be accepted
  or dismissed on their own.
- The card's size and the spacing ELK uses.
- Where a single added card is placed, provided it overlaps nothing and nothing else moves.
- The exact text of `view_get`, provided it is one compact line per thing.
- How Model's forms are told to keep the open view in their links.
- How frames are computed and nested from card positions.
- The canvas's own neutral tokens (background, dots), and the light neutral the boundary
  and the line take in dark mode.
- Default names for new views, for example "Online Store: containers".
- When positions are sent while dragging several cards, provided nothing is lost on a quick
  second drag.

## Sources

- c4model.com: system landscape, system context, container and component diagrams, notation.
- Structurizr DSL language reference: views, `include`, permitted elements, implied
  relationships.
- `docs/superpowers/specs/2026-12-05-mvp-design.md` and
  `docs/superpowers/specs/2026-12-06-full-c4-model-design.md`.
