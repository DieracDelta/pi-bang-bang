// Type into Pi's real TUI editor and check what `!!` turns into on screen.
// PI_PACKAGE_DIR must name a pi-monorepo directory; skipped without it.
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { expandAsYouType, type ExpandableEditor } from "../expand.ts";

const packageDir = process.env.PI_PACKAGE_DIR;
const skip = packageDir ? false : "set PI_PACKAGE_DIR to a pi-monorepo directory";

const identity = (text: string) => text;
const theme = {
	borderColor: identity,
	selectList: { selectedPrefix: identity, selectedText: identity, description: identity, scrollInfo: identity, noMatch: identity },
};

async function setup(previous: string | null = "list the files") {
	const tuiPath = resolve(packageDir!, "node_modules/@earendil-works/pi-tui/dist/index.js");
	const { Editor } = await import(pathToFileURL(tuiPath).href);
	const editor = new Editor({ requestRender() {}, terminal: { rows: 40, columns: 120 } }, theme);
	const missing: string[] = [];
	expandAsYouType(editor as ExpandableEditor, { previous: () => previous ?? undefined, onMissing: () => missing.push("missing") });
	const type = (keys: string) => {
		for (const key of keys) editor.handleInput(key);
	};
	return { editor, type, missing };
}

test("!! becomes the previous prompt as soon as it is typed", { skip }, async () => {
	const { editor, type } = await setup();
	type("redo !!");
	assert.equal(editor.getText(), "redo list the files");
	type(" sorted");
	assert.equal(editor.getText(), "redo list the files sorted");
});

test("!! at the start of the prompt expands too", { skip }, async () => {
	const { editor, type } = await setup();
	type("!! again");
	assert.equal(editor.getText(), "list the files again");
});

test("\\!! becomes a literal !! and stays that way", { skip }, async () => {
	const { editor, type } = await setup();
	type("\\!!ls");
	assert.equal(editor.getText(), "!!ls");
	type("!");
	assert.equal(editor.getText(), "!!ls!");
});

test("a third ! after an expansion does not expand again", { skip }, async () => {
	const { editor, type } = await setup("wow!");
	type("!!!");
	assert.equal(editor.getText(), "wow!!");
});

test("expands in the middle of the text, at the cursor", { skip }, async () => {
	const { editor, type } = await setup("X");
	type("a b");
	editor.handleInput("\x1b[D"); // left arrow: cursor between "a " and "b"
	type("!!");
	assert.equal(editor.getText(), "a Xb");
	assert.deepEqual(editor.getCursor(), { line: 0, col: 3 });
});

test("! separated by other keys does not expand", { skip }, async () => {
	const { editor, type } = await setup();
	type("!");
	editor.handleInput("\x1b[D"); // left
	editor.handleInput("\x1b[C"); // right
	type("!");
	assert.equal(editor.getText(), "!!");
	type("a!x!");
	assert.equal(editor.getText(), "!!a!x!");
});

test("pasted !! is left alone", { skip }, async () => {
	const { editor } = await setup();
	editor.handleInput("\x1b[200~if (!!value) {}\x1b[201~");
	assert.equal(editor.getText(), "if (!!value) {}");
});

test("a multi-line previous prompt is inserted whole", { skip }, async () => {
	const { editor, type } = await setup("one\ntwo");
	type("!!");
	assert.equal(editor.getText(), "one\ntwo");
});

test("with no previous prompt, !! stays and the user is told", { skip }, async () => {
	const { editor, type, missing } = await setup(null);
	type("!!");
	assert.equal(editor.getText(), "!!");
	assert.deepEqual(missing, ["missing"]);
});

test("undo restores the typed !!", { skip }, async () => {
	const { editor, type } = await setup();
	type("x !!");
	assert.equal(editor.getText(), "x list the files");
	editor.handleInput("\x1f"); // ctrl+- (undo)
	assert.equal(editor.getText(), "x ");
});
