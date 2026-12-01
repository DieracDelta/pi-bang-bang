import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

type BranchEntry = ReturnType<ExtensionContext["sessionManager"]["getBranch"]>[number];

const BANG_BANG = /\\!!|!!/g;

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

/** Bash-style `!!` history expansion for Pi prompts. */
export default function (pi: ExtensionAPI) {
	pi.on("input", (event, ctx) => {
		// Messages injected by other extensions are not typed by the user.
		if (event.source === "extension" || !event.text.includes("!!")) {
			return { action: "continue" };
		}

		const expanded = expandBangBang(event.text, lastUserPrompt(ctx.sessionManager.getBranch()));
		if (expanded === undefined) {
			// Like bash: report it and send nothing, but keep what was typed.
			if (ctx.hasUI) {
				ctx.ui.notify("!!: event not found (no previous prompt in this session)", "error");
				ctx.ui.setEditorText(event.text);
			}
			return { action: "handled" };
		}

		return expanded === event.text
			? { action: "continue" }
			: { action: "transform", text: expanded, images: event.images };
	});
}
