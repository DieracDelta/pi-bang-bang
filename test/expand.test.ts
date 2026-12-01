import assert from "node:assert/strict";
import { test } from "node:test";
import { expandBangBang, lastUserPrompt } from "../expand.ts";

const previous = "list the files";

for (const [name, input, expected] of [
	["whole prompt", "!!", previous],
	["inside a sentence", "again: !! but sorted", `again: ${previous} but sorted`],
	["twice", "!! then !!", `${previous} then ${previous}`],
	["adjacent text", "x!!y", `x${previous}y`],
	["escaped", "\\!!", "!!"],
	["escaped next to expanded", "\\!! means !!", `!! means ${previous}`],
	["three bangs", "!!!", `${previous}!`],
	["escaped then bang", "\\!!!", "!!!"],
	["single bang untouched", "wow! nice!", "wow! nice!"],
	["lone backslash untouched", "a \\ b", "a \\ b"],
] as const) {
	test(name, () => assert.equal(expandBangBang(input, previous), expected));
}

test("replacement text is literal, not a pattern", () => {
	assert.equal(expandBangBang("!!", "cost $& and $1"), "cost $& and $1");
});

test("no previous prompt is an error only when !! is unescaped", () => {
	assert.equal(expandBangBang("!!", undefined), undefined);
	assert.equal(expandBangBang("\\!! and !!", undefined), undefined);
	assert.equal(expandBangBang("\\!!", undefined), "!!");
});

const user = (content: unknown) => ({ type: "message", message: { role: "user", content } });
const assistant = { type: "message", message: { role: "assistant", content: [{ type: "text", text: "hi" }] } };

test("lastUserPrompt picks the latest user message on the branch", () => {
	const branch = [user("first"), assistant, user([{ type: "text", text: "second" }]), assistant, { type: "label" }];
	assert.equal(lastUserPrompt(branch as never), "second");
});

test("lastUserPrompt ignores images and handles empty branches", () => {
	assert.equal(lastUserPrompt([] as never), undefined);
	assert.equal(lastUserPrompt([user([{ type: "image", data: "", mimeType: "image/png" }])] as never), undefined);
	assert.equal(
		lastUserPrompt([user([{ type: "text", text: "look" }, { type: "image", data: "", mimeType: "image/png" }])] as never),
		"look",
	);
});
