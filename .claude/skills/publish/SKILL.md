---
name: publish
description: Commit and publish work in this repo to GitHub. Use when a piece of work is finished and checked, or when the user asks to commit, push, publish, save to GitHub, or open a pull request.
---

# Publish

The user has asked Claude to handle commits and publishing for this repo. They may be new to this, so say what you did in plain words.

## Before every commit

1. Run `git status` and `git diff`, and read what will be committed.
2. Run the project's checks (types, tests, lint) if they exist. If one fails, do not commit; report it. Work the user asks to save unfinished goes on a branch, with the failure named in the commit message.
3. Stage files by name. Never commit secrets, `.env` files, card images, or downloaded engine files.

## Where the work goes

- **Docs, settings and small fixes:** commit to `main` and push.
- **Features and anything risky:** work on a branch named for the change, push it, and open a pull request with `gh pr create`. Use the `pr` skill for the body if it is installed. Merge it as below.

## Merging

For now, while the project is young, merge a pull request once its feature or session is wrapped up, without asking: `gh pr merge <number> --merge`, then switch to `main` and pull.

A push to `main`, a merge included, starts the Deploy workflow. Wait for that run to succeed (`gh run watch <id> --exit-status`, in the background) before calling the change live or checking the live site.

Leave it open, and say why, if:

- a check fails
- the work is unfinished
- a major problem with the feature is still unsolved. Improvements planned for later do not count.

## Commits

- One logical change per commit.
- Subject line under 72 characters, written as an instruction: "Add booster generator".
- Add a short body only when the reason is not obvious.

## Ask first

Ask before force-pushing, rewriting pushed history, deleting a remote branch, making a release, or changing repo visibility or settings.

If a push is rejected, fetch and look at what changed. Do not force it.

If the Deploy workflow fails at its publishing step, start a fresh run with `gh workflow run Deploy`. Re-running the failed one leaves two builds in it, and publishing then refuses both.

## First-time setup

Skip this if `git remote -v` shows a GitHub remote.

1. Run `gh auth status`. If signed out, ask the user to run `gh auth login` in their own terminal and wait. Never ask for a token or password in chat.
2. Commits show the author's email publicly. Set GitHub's private address for this repo only, using the values from `gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"'`, with `git config user.email <address>`.
3. Make the first commit.
4. Confirm the repo name and that it will be public, unless the user already said so. Then run `gh repo create <name> --public --source . --remote origin --push`.
5. Run `gh repo view` and give the user the link.
