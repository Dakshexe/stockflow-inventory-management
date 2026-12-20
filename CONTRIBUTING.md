# Contributing to StockFlow

Follow the setup in [README.md](README.md). Use a branch for each change and ES modules for handwritten JavaScript. Keep stock changes and their movements in the same transaction. Include regression coverage for changed behavior.

Before submitting a pull request, run the backend and frontend coverage suites serially against disposable test storage, then lint, check formatting and build. See [verification](docs/TESTING.md). Describe the behavior changed and checks performed.

To publish a proposed update from a clone, use a topic branch and open a pull request after the checks pass.

```sh
git switch main
git pull --ff-only
git switch -c docs/update-guide
git add docs/MASTER_STUDY_GUIDE.md
git diff --cached
git commit -m "docs: clarify inventory transaction walkthrough"
git push -u origin docs/update-guide
```
