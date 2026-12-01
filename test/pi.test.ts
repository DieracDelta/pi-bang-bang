// Load the extension through Pi's real loader and run its input handler
// against a real in-memory session. PI_PACKAGE_DIR must name a pi-monorepo
// directory (…/lib/node_modules/pi-monorepo); the test is skipped without it.
import assert from "node:assert/strict";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const packageDir = process.env.PI_PACKAGE_DIR;
const skip = packageDir ? false : "set PI_PACKAGE_DIR to a pi-monorepo directory";
const extensionPath = fileURLToPath(new URL("../index.ts", import.meta.url));

async function setup(prompts: string[]) {
	const { loadExtensions } = await import(pathToFileURL(resolve(packageDir!, "dist/core/extensions/loader.js")).href);
	const { SessionManager } = await import(pathToFileURL(resolve(packageDir!, "dist/index.js")).href);
	const { extensions, errors } = await loadExtensions([extensionPath], dirname(extensionPath));
	assert.deepEqual(errors, []);
	const [handler] = extensions[0].handlers.get("input");

	const session = SessionManager.inMemory("/tmp");
	for (const text of prompts) {
		session.appendMessage({ role: "user", content: [{ type: "text", text }], timestamp: Date.now() });
		session.appendMessage({
			role: "assistant",
			content: [{ type: "text", text: "ok" }],
			api: "test",
			provider: "test",
			model: "test",
			usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
			stopReason: "stop",
			timestamp: Date.now(),
		});
	}

	const ui = { notes: [] as string[], editor: undefined as string | undefined };
	const ctx = {
		hasUI: true,
		sessionManager: session,
		ui: { notify: (message: string) => ui.notes.push(message), setEditorText: (text: string) => (ui.editor = text) },
	};
	const run = (text: string, source = "interactive") => handler({ type: "input", text, source }, ctx);
	return { run, ui, session };
}

test("expands !! to the last user prompt on the branch", { skip }, async () => {
	const { run } = await setup(["first", "second"]);
	assert.deepEqual(await run("!! please"), { action: "transform", text: "second please", images: undefined });
	assert.deepEqual(await run("\\!! literally"), { action: "transform", text: "!! literally", images: undefined });
	assert.deepEqual(await run("nothing here"), { action: "continue" });
});

test("follows the branch after navigating the tree", { skip }, async () => {
	const { run, session } = await setup(["first", "second"]);
	const firstUser = session.getEntries().find((e: any) => e.type === "message" && e.message.role === "user");
	session.branch(firstUser.id);
	assert.equal((await run("!!")).text, "first");
});

test("leaves extension-injected messages alone", { skip }, async () => {
	const { run } = await setup(["first"]);
	assert.deepEqual(await run("!!", "extension"), { action: "continue" });
});

test("reports a missing previous prompt and keeps the editor text", { skip }, async () => {
	const { run, ui } = await setup([]);
	assert.deepEqual(await run("redo !!"), { action: "handled" });
	assert.equal(ui.editor, "redo !!");
	assert.match(ui.notes[0], /event not found/);
});

async function tuiSession(prompts: string[]) {
	const { run, session } = await setup(prompts);
	const imp = (path: string) => import(pathToFileURL(resolve(packageDir!, path)).href);
	const { loadExtensions } = await imp("dist/core/extensions/loader.js");
	const { KeybindingsManager } = await imp("dist/core/keybindings.js");
	const themes = await imp("dist/modes/interactive/theme/theme.js");
	themes.initTheme("dark", false);
	const { extensions } = await loadExtensions([extensionPath], dirname(extensionPath));
	const [sessionStart] = extensions[0].handlers.get("session_start");
	const [input] = extensions[0].handlers.get("input");

	let factory: any;
	let installs = 0;
	const ctx = {
		mode: "tui",
		hasUI: true,
		sessionManager: session,
		ui: {
			getEditorComponent: () => factory,
			setEditorComponent: (next: unknown) => {
				factory = next;
				installs++;
			},
			notify() {},
		},
	};
	const start = (sessionManager = session) =>
		sessionStart({ type: "session_start", reason: "startup" }, { ...ctx, sessionManager });
	const tui = new Proxy({ terminal: { rows: 40, columns: 120 } }, { get: (t: any, k) => (k in t ? t[k] : () => false) });
	const editor = () => factory(tui, themes.getEditorTheme(), new KeybindingsManager());
	const submit = (text: string) => input({ type: "input", text, source: "interactive" }, ctx);
	return { start, editor, submit, installs: () => installs, run, session };
}

test("in the TUI, !! expands in Pi's editor and typed text is sent as shown", { skip }, async () => {
	const { start, editor, submit } = await tuiSession(["first"]);
	await start();
	const ed = editor();
	for (const key of "redo !!") ed.handleInput(key);
	assert.equal(ed.getText(), "redo first");
	// Pasted !! that is still in the editor at submit is not expanded.
	assert.deepEqual(await submit("if (!!x)"), { action: "continue" });
});

test("after a new session, !! uses the new session, not a stale wrapper", { skip }, async () => {
	const { start, editor, installs, session } = await tuiSession(["old prompt"]);
	await start(session);
	const { SessionManager } = await import(pathToFileURL(resolve(packageDir!, "dist/index.js")).href);
	const next = SessionManager.inMemory("/tmp");
	next.appendMessage({ role: "user", content: [{ type: "text", text: "new prompt" }], timestamp: Date.now() });
	await start(next);
	assert.equal(installs(), 2);
	const ed = editor();
	for (const key of "!!") ed.handleInput(key);
	assert.equal(ed.getText(), "new prompt");
});
