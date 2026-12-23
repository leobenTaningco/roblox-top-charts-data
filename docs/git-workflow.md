# Git and Pull Request Workflow

This document describes the Git and GitHub workflow used for contributions to this repository.

## Branch strategy

All work happens on feature or fix branches and is merged into `main` through pull requests.
Changes are never committed directly to `main`.

- Create a descriptive branch name, such as `docs/update-readme` or `feat/game-history-chart`.
- Keep the scope of a branch limited to one logical change.

```bash
git switch main
git pull
git switch -c docs/my-documentation-change
```

## Committing

- Write commit messages in the imperative mood that describe what the change does,
  for example `docs: document local setup steps`.
- Stage only the files that belong to the current change so unrelated work in the
  working tree is not included in the commit:

```bash
git add path/to/changed-file
git commit -m "docs: document local setup steps"
```

- Commit messages for pull requests should end with the co-author trailer required by
  the repository's conventions.
- Never amend or rewrite shared branch history without explicit approval.
- Never force-push.

## Opening a pull request

1. Push the branch to the remote:

```bash
git push -u origin docs/my-documentation-change
```

2. Open a pull request targeting `main`.
3. In the pull request description include:
   - a summary of the changes
   - the tests and checks that were run, and their results
   - any known issues or incomplete work
4. Do not merge your own pull requests. A reviewer approves and merges the change.

## Verification before requesting a pull request

Run the checks relevant to the change and record the results in the pull request:

```bash
git status
npm run lint
npm test
npm run build
```

If a check cannot be run, say so explicitly rather than reporting the work as verified.

## Working with an existing branch

When the working tree already contains uncommitted changes, preserve them.
Check `git status` before starting, create the feature branch without committing the
in-progress work, and keep each commit scoped to the change being made.