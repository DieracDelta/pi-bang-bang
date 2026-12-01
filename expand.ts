import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

type BranchEntry = ReturnType<ExtensionContext["sessionManager"]["getBranch"]>[number];

/** The parts of Pi's editor that in-place expansion uses. */
export interface ExpandableEditor {
	getText(): string;
	getLines(): string[];
	getCursor(): { line: number; col: number };
	handleInput(data: string): void;
	insertTextAtCursor(text: string): void;
}

const BANG_BANG = /\\!!|!!/g;
const BACKSPACE = "\x7f";

/**
 * Replace every `!!` in `text` with `previous`, and every `\!!` with a literal
 * `!!`. Returns `undefined` when an unescaped `!!` needs a previous prompt and
 * there is none (bash's "event not found").
 */
export function expandBangBang(text: string, previous: string | undefined): string | undefined {
	let missing = false;
	const expanded = text.replace(BANG_BANG, (match) => {
		if (match !== "!!") return "!!";
		if (previous === undefined) missing = true;
		return previous ?? match;
	});
	return missing ? undefined : expanded;
}

/** Text of the most recent user message on the current session branch. */
export function lastUserPrompt(branch: readonly BranchEntry[]): string | undefined {
	for (let i = branch.length - 1; i >= 0; i--) {
		const entry = branch[i];
		if (entry.type !== "message" || entry.message.role !== "user") continue;
		const { content } = entry.message;
		const text =
			typeof content === "string"
				? content
				: content.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");
		// An image-only message has nothing to repeat; treat it like no event.
		return text === "" ? undefined : text;
	}
	return undefined;
}

/**
 * Expand `!!` in the editor as it is typed: the second of two consecutively
 * typed `!` is replaced by the previous prompt, and a typed `\!!` becomes a
 * literal `!!`. Only keystrokes that insert a `!` count, so pasted text, Vim
 * normal-mode commands and text recalled from history are left alone.
 */
export function expandAsYouType(
	editor: ExpandableEditor,
	options: { previous: () => string | undefined; onMissing: () => void },
): void {
	const handleInput = editor.handleInput.bind(editor);
	let afterTypedBang = false;

	editor.handleInput = (data: string) => {
		const before = editor.getText();
		const cursorBefore = editor.getCursor();
		handleInput(data);

		const { line, col } = editor.getCursor();
		const current = editor.getLines()[line] ?? "";
		const typedBang =
			editor.getText().length === before.length + 1 &&
			line === cursorBefore.line &&
			col === cursorBefore.col + 1 &&
			current[col - 1] === "!";
		if (!typedBang || !afterTypedBang || current[col - 2] !== "!") {
			afterTypedBang = typedBang;
			return;
		}
		afterTypedBang = false;

		const escaped = current[col - 3] === "\\";
		const replacement = escaped ? "!!" : options.previous();
		if (replacement === undefined) {
			options.onMissing();
			return;
		}
		for (let i = escaped ? 3 : 2; i > 0; i--) handleInput(BACKSPACE);
		editor.insertTextAtCursor(replacement);
	};
}
