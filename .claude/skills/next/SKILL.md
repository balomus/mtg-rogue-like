---
name: next
description: Wrap up the current task and hand off to a new session - record what was agreed, ship the work, and write a prompt for the next one.
argument-hint: "What is the next task? (optional)"
disable-model-invocation: true
---

# Next

The user is ending this session, so the next task starts with a clean context. Do the steps in order, and do not start the next task.

If arguments were given, they name the next task. If not, use the one this conversation agreed on, and ask only if there is none.

## 1. Record

Write anything agreed here but not yet in the repo into the docs: decisions and the next plan go in `docs/discovery.md`. Mark what is proposed and what is agreed. A fresh session knows only what is in the repo and the prompt.

Also under "Next task", keep the line `Sessions since the last retro: N`. Add one, or set it to 0 if a retro ran in this conversation.

## 2. Publish

Read [the publish skill](../publish/SKILL.md) and follow it, including the edits from step 1. Typing this command is the user's request to commit, push and, for features, open a pull request, and to merge it under the publish skill's merging rule. Do not watch it.

If the work cannot be committed (a check fails, or it is unfinished), follow the publish skill's rule for that and say so in the prompt.

## 3. Hand off

Write a prompt of at most 1500 characters for a session that has not seen this one:

- the task and what counts as done
- which files or doc sections to read, by path, rather than repeating what they say
- the branch and pull request, if one is still open
- what was learned here that the repo does not show
- whether to build straight away or give a short plan and wait. For a task with design choices the user has not made (a new feature or system, not a fix or an agreed build), ask instead for the `grilling` skill before the plan.

Leave out secrets and personal details, and any instruction to save tokens or avoid subagents: `CLAUDE.md` says how to work.

Show the prompt in a code block. If `mcp__claude-vscode__suggestSession` is available, also offer it with that tool, so one button starts the new session.

End with what was shipped (with the link) and anything left for the user to do. If the retro count is 5 or more, suggest typing `/mattpocock-skills:retro` here before closing this session. Only the user can start it.
