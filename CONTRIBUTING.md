# Contributing

Thanks for contributing to `@huh-david/bmp-js`.

## Requirements

- Node.js 22+
- pnpm, in the version `package.json` names under `packageManager` (pnpm 10+ switches to it by itself)

## Setup

```bash
pnpm install
```

## Local quality gate

```bash
pnpm check
```

This is what CI runs. `pnpm test:coverage` shows lines no test reaches.

## Changesets

We use Changesets for release management.

```bash
pnpm changeset
```

Add a changeset for user-visible changes.

## Pull requests

- Keep PRs focused and small when possible.
- Include tests for behavior changes.
- Update docs if API behavior changes.
