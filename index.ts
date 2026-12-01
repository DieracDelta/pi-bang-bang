import { CustomEditor, type ExtensionAPI, type ExtensionContext } from "@earendil-works/pi-coding-agent";
import { type ExpandableEditor, expandAsYouType, expandBangBang, lastUserPrompt } from "./expand.ts";

export { type ExpandableEditor, expandAsYouType, expandBangBang, lastUserPrompt };

type EditorFactory = NonNullable<ReturnType<ExtensionContext["ui"]["getEditorComponent"]>>;

/** Bash-style `!!` history expansion for Pi prompts. */
export default function (pi: ExtensionAPI) {
	let typedInEditor = false;
	let installed: { factory: EditorFactory; wrapped: EditorFactory | undefined } | undefined;

	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		typedInEditor = false;

		// Wrap whatever editor is installed (Vim, Atuin, ...): load this extension
		// after the ones that replace the editor.
		// A later session_start that finds our own factory must not wrap it again.
		const current = ctx.ui.getEditorComponent();
		const previous = current !== undefined && current === installed?.factory ? installed.wrapped : current;
		const factory: EditorFactory = (tui, theme, keybindings) => {
			const editor = previous?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings);
			const handleInput = editor.handleInput.bind(editor);
			editor.handleInput = (data: string) => {
				typedInEditor = true;
				handleInput(data);
			};
			expandAsYouType(editor as ExpandableEditor, {
				previous: () => lastUserPrompt(ctx.sessionManager.getBranch()),
				onMissing: () => ctx.ui.notify("!!: no previous prompt in this session", "warning"),
			});
			return editor;
		};
		installed = { factory, wrapped: previous };
		ctx.ui.setEditorComponent(factory);
	});

	pi.on("input", (event, ctx) => {
		// Typed prompts were already expanded in the editor: send what was shown.
		// Messages injected by other extensions are not typed by the user.
		if ((event.source === "interactive" && typedInEditor) || event.source === "extension") {
			return { action: "continue" };
		}
		if (!event.text.includes("!!")) return { action: "continue" };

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
