# Contributing to askRuedi

Thank you for helping. Bug reports, ideas and pull requests are all welcome. By taking
part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- For a bug or a small fix, open an issue or go straight to a pull request.
- For a new feature or a change in behaviour, open an issue first so we can agree on the
  direction. The concept lives in [`docs/superpowers/specs/`](docs/superpowers/specs/).
- For a security problem, follow the [security policy](SECURITY.md); do not open an issue.

## Set up

Java 25 is all you need; the build downloads Node itself.

```shell
./gradlew :backend:quarkusDev              # live reload for backend and frontend
./gradlew :backend:build                   # build, with the backend tests on SQLite
(cd frontend && npm ci && npm test)        # frontend unit tests
```

To run the backend tests on MySQL and PostgreSQL too (needs Docker):

```shell
backend/scripts/test-databases.sh up
./gradlew :backend:test -Pdb=mysql
./gradlew :backend:test -Pdb=postgres
backend/scripts/test-databases.sh down
```

The [README](README.md#develop) describes the layout of the code.

## Rules of the project

- **C4 comes first.** Nothing may contradict the C4 model ([c4model.com](https://c4model.com)).
  Where it is silent, askRuedi follows Structurizr.
- **Agents are first-class users.** Everything a person can do in the UI must also be
  possible over MCP. REST and MCP are two doors onto the same services, so rules belong
  in the services.
- **Every object belongs to one workspace.**
- **Schema changes are Flyway migrations**, written once per database (SQLite, MySQL,
  PostgreSQL) with the same file name in all three folders. Module code never branches on
  the database kind.
- **The backend is Kotlin**, not Java.
- **The name** is "askRuedi" or "Ruedi", with an uppercase R. Lowercase `ruedi` is for
  technical names only.

## Pull requests

- Branch from `master` and keep a pull request to one topic.
- Add or update tests for what you change.
- Write commit messages as [Conventional Commits](https://www.conventionalcommits.org):
  `feat(model): ...`, `fix: ...`, `docs: ...`.
- CI must pass: it builds the application, runs the backend and frontend tests and builds
  the Docker image.

## Licence

askRuedi is [MIT-licensed](LICENSE). Your contributions are accepted under the same licence.
