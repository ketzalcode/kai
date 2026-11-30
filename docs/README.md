[kai](../README.md) / Docs

# Kai documentation

The active documentation describes only the current system.

| Page | Use it for |
| --- | --- |
| [Architecture](architecture.md) | Five-package topology, authority map, build boundary, consumer runtime, assets, and host capabilities |
| [Workspaces](workspaces.md) | Current schema 6, onboarding, re-onboarding, private paths, split runtimes, publication, and coordination |
| [Development process](development-process.md) | Fast-ship profile, validation levels, nightly checks, version/build workflow, and Monday releases |
| [Session observation](session-observation.md) | Local read-only page showing the Kai skills and agents a Copilot session used |
| [Plugin structure](reference/plugin-structure.md) | Repository layout, contributor authoring rules, build mechanics, and semantic versioning |
| [Agents & skills](reference/agents-and-skills.md) | Generated catalog of the active five-package surface |

Kai ships `kai-core`, optional `kai-contributor`, optional
`kai-project-management`, `kai-engineering`, and `kai-creative`. Five other
capability packages remain inactive under [`incubator/`](../incubator/README.md).

`docs/kai/` demonstrates canonical project knowledge from creation. Private
working material, evidence, scratch files, and coordination state belong under
an ignored `.kai/` workspace and are never part of the documentation tree.

Release history remains in [`CHANGELOG.md`](../CHANGELOG.md).
Implemented plans and superseded designs are intentionally absent. Git history
is their archive; active agents should not treat retired architecture as
current evidence.
