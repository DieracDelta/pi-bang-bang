# Changelog

## [0.2.1] - 2026-12-02

- Package metadata links to the source on GitHub. No code changes.

## [0.2.0] - 2026-12-01

- `!!` expands in the editor as it is typed, at the cursor, so the editor
  shows exactly what will be sent. Undo brings the `!!` back.
- A typed `\!!` becomes a literal `!!`; type `\!!command` for Pi's own
  `!!command`.
- Pasted text, history recall and Vim normal-mode keys are left alone.
- Without an in-place editor (RPC, or another extension replaced the editor
  afterwards), `!!` is expanded when the prompt is sent, as in 0.1.0.

## [0.1.0] - 2026-12-01

- `!!` in a prompt is replaced by the previous prompt when it is sent;
  `\!!` is a literal `!!`.
