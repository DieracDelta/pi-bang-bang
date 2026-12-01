# pi-bang-bang

A [Pi](https://github.com/earendil-works/pi) extension that expands `!!` in a
prompt to the previous prompt, as bash history expansion does.

| You type | Pi sends |
| --- | --- |
| `!!` | the previous prompt |
| `same as !! but for tests` | `same as <previous prompt> but for tests` |
| `\!!` | `!!` (escaped, not expanded) |

"Previous prompt" is the text of the last user message on the current session
branch, so it follows `/tree` navigation and resumed sessions. It is not taken
from cross-session history. Images in that message are not repeated.

If there is no previous prompt, Pi shows `!!: event not found`, sends nothing,
and puts what you typed back in the editor.

## Limitations

- Pi handles prompts that start with `!` before extensions see them:
  `!!command` runs `command` in the shell without adding it to the context. So
  `!!` on its own expands, but `!! and again` at the start of a prompt runs
  `and again` as a shell command. Put something before it (`redo: !!`).
- There is no quoting: `!!` inside code (for example JavaScript's `!!value`
  or Kotlin's `x!!`) is expanded too. Write `\!!` there.
- Messages injected by other extensions (`pi.sendUserMessage`) are left alone.
  Interactive and RPC prompts are expanded.

## Install

```sh
pi install git:forgejo.desktop.restivo.me/jrestivo/pi-bang-bang
```

or point Pi at `index.ts` from `~/.pi/agent/extensions/`, then `/reload`.

## Tests

```sh
PI_PACKAGE_DIR=/path/to/lib/node_modules/pi-monorepo npm test
```

`test/expand.test.ts` needs only Node 22.18 or later. `test/pi.test.ts` loads
the extension with Pi's own loader and runs it against an in-memory session;
it is skipped unless `PI_PACKAGE_DIR` names a `pi-monorepo` directory.
