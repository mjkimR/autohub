# Updating dependencies and agent assets

Use pushed immutable source refs and review manifest/lock/artifact changes
together. Consumer environments use published packages rather than sibling
checkout paths or edited installed copies.

## Selected agent assets

`ADR-sdd-development` records the development approach and catalog selection.

The root development group declares `devkit-spec` and the opt-in
`devkit-catalog` package at the reviewed immutable devkit commit. `devkit-spec`
brings the document system and harness; keep it as the single direct base
requirement. The explicit advisory dependency supports repository scripts.

`.devkit/config.toml` selects SDD and the following assets:

| Bundle/preset | Purpose |
| --- | --- |
| `spec:core`, `docs:core` | Development routing, workflow stages, support roles, document authoring and validation |
| `devkit:core`, `harness:core` | Asset consumption, rules, gates, worktrees and command execution |
| `advisory:core`, `advisory:python` | Agent-facing diagnostics and the Python advisory library |
| `app-common:all` | Existing backend/UI package guidance and architecture checks |
| `command-design:core` | Conditional guidance for justfile recipes, CLI commands and MCP tools |
| `essential:subagents` | Automatically selected generic delegation roles for SDD and catalog skills |
| `app-uiux-improve:core` | UI/UX improvement skill and the impeccable context link script |

Catalog installation exposes optional bundles; only selected presets deploy.
The catalog choices are limited to `command-design:core` and `app-uiux-improve:core`.
Keep `adaptive-dev` unselected while using SDD. `cli-tool` imposes a CLI-specific
structure that does not fit the FastAPI application and independent SDK.
Research, UI/design exploration and response-style entries remain unselected
until requested. Devkit 0.2.0 retired the `maintenance:upkeep` preset recorded in
`ADR-sdd-development`. For consistency and cleanup reviews, invoke `/code-sweep`
when available in your global skills.

Inspect deployment with `uv run devkit status --bundles` and `uv run devkit status`.
Selecting a playbook installs its procedure; run it only when the user invokes
or confirms it. Use `uv run devkit add <bundle>:<preset>` for approved additions
and review `.devkit/config.toml`, `.devkit/installation.json` and generated
guidance together.

These packages support changes to Auto Hub itself. Connected repositories and
their working agents own their setup and internal workflow. Hub neither installs
an evaluator runtime nor restores their managed assets. Contributor catalog
selection does not change that product boundary.

## app-common assets

The Python dependencies ship app-common's development bundle. Use
`uv run devkit sync` to synchronize the bundles selected in `.devkit/config.toml`.
The frontend ESLint package keeps its own source pin.

```sh
uv run devkit app update --ref <pushed-commit>
uv run devkit sync --check
```

Review the resulting manifests and `uv.lock`. Fresh environments use
`uv sync --no-active --locked --all-packages` followed by
`uv run --no-active --no-sync devkit sync --locked` to restore committed assets.
New worktrees use the configured `just init` setup: locked Python synchronization,
locked asset restoration and frontend dependency installation. Devkit then
restores worktree assets again without changing an already synchronized checkout.
The frontend step activates the repository's pinned Node version through the
existing recipe. Run `just init hub-ui` to restore frontend dependencies in an
older task checkout that predates this setup.
Never edit `.devkit/managed/` or projected agent files directly.

## Contributor devkit updates

Review the root contributor sources, override-dependencies and lock against one
devkit commit. Retain the backend's separate app-common pin when reviewing a
toolchain update. There are no evaluator seed/build manifests to update.

`just check-devkit` checks contributor source/override/lock consistency, release
versions offline. The repository viewer is Hub-owned source and has no devkit artifact receipt.
It accepts either devkit workspace layout, the pre-0.2.0 `packages/` paths or the 0.2.0
`libs/`, `packages/` and `bundles/` paths, but every pinned subdirectory must use the same layout.
A mismatch fails with `DEVKIT_PINS_INVALID`. Backend lint runs this check.

1. Set the intended pushed refs explicitly in the manifests.
2. Refresh environments and locks from those refs.
3. Synchronize agent assets using matching installed packages and review generated receipts.
4. Run `just check-devkit`, `just lint`, `just check`, `just check-ui-api`, and the
   affected backend, SDK, frontend and activity contracts.

The contributor's devkit changes do not provision connected repositories.
[Activity operations](../runbooks/sdd-runtime.md#rollout-and-rollback) separately
cover schema cleanup and uncertain activity publication.

## UI API generator and generated declarations

- The API declaration generator is Hub-owned source in
  `modules/hub-ui/scripts/api-codegen/`, copied once from app-common and customized
  here; app-common updates are not adopted automatically.
- [UI contributor guide](../../modules/hub-ui/README.md) owns tag-based generated
  declarations. Use `just gen-ui-api` after a backend wire change and
  `just check-ui-api` to verify freshness.

The read-only viewer component's role is described by `ARCH-05-1-containers`;
repository browsing behavior belongs in `CAP-DOC-repository-viewer`.
