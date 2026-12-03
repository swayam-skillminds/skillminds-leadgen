// The Config editor (UI-2): CodeMirror 6 over the search's YAML. The API validates it live
// (POST /configs/validate, through the rail's debounce) and each error sits on its line; YAML
// syntax problems are marked at once. Hover a key for its help; Ctrl-Space completes field
// names and allowed values from the schema's UI hints. Tab leaves the editor (no focus trap):
// indent with spaces.
import { autocompletion, completionKeymap, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { yaml } from "@codemirror/lang-yaml";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { lintGutter, lintKeymap, setDiagnostics, type Diagnostic } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { EditorView, hoverTooltip, keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { useEffect, useRef } from "react";
import type { ConfigError } from "./draft";
import { childPaths, type Hints } from "./fields";
import { pathAt, spanOfPath, yamlProblems } from "./yamlPaths";

const highlight = HighlightStyle.define([
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: "var(--fb-navy)", fontWeight: "700" },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--fb-mint-deep)" },
  { tag: [tags.number, tags.bool, tags.null], color: "var(--fb-tangerine-deep)" },
  { tag: [tags.comment], color: "var(--fb-ink-2)", fontStyle: "italic" },
  { tag: [tags.punctuation, tags.separator, tags.squareBracket, tags.brace], color: "var(--fb-ink-2)" },
]);

const theme = EditorView.theme({
  "&": { backgroundColor: "var(--fb-paper)", color: "var(--fb-ink)", fontSize: "0.9375rem" },
  ".cm-content": { fontFamily: "var(--font-mono)", caretColor: "var(--fb-ink)", padding: "12px 0" },
  ".cm-gutters": { backgroundColor: "var(--fb-paper-2)", color: "var(--fb-ink-2)", border: "none", borderRight: "2px solid var(--fb-rule)" },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklab, var(--fb-sky-soft) 45%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "var(--fb-sky-soft)", color: "var(--fb-ink)" },
  "&.cm-focused": { outline: "3px solid var(--fb-navy)", outlineOffset: "-3px" },
  "&.cm-focused .cm-cursor": { borderLeftColor: "var(--fb-ink)", borderLeftWidth: "2px" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection": {
    backgroundColor: "color-mix(in oklab, var(--fb-navy) 25%, transparent)",
  },
  ".cm-tooltip": { backgroundColor: "var(--fb-surface)", color: "var(--fb-ink)", border: "2px solid var(--fb-ink)", borderRadius: "10px" },
  ".cm-tooltip-hover": { padding: "8px 12px", maxWidth: "26rem" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "var(--fb-navy)", color: "var(--fb-on-navy)" },
  ".cm-diagnostic-error": { borderLeft: "4px solid var(--fb-tangerine-deep)" },
  ".cm-lintRange-error": { backgroundImage: "none", textDecoration: "underline wavy var(--fb-tangerine-deep)", textUnderlineOffset: "3px" },
  ".cm-completionDetail": { color: "var(--fb-ink-2)", fontStyle: "normal", marginLeft: "0.75em" },
});

/** Diagnostics for the text: YAML syntax first; then the API's errors at their paths. */
export function diagnosticsFor(text: string, errors: ConfigError[]): Diagnostic[] {
  const syntax = yamlProblems(text);
  if (syntax.length) return syntax.map((p) => ({ from: Math.min(p.from, text.length), to: Math.min(p.to, text.length), severity: "error", message: p.message }));
  const firstLine = text.indexOf("\n") === -1 ? text.length : text.indexOf("\n");
  return errors.map((error) => {
    const span = spanOfPath(text, error.loc);
    const message = error.msg.replace(/^Value error, /, "");
    const where = error.loc.length ? `${error.loc.join(".")}: ` : "";
    if (!span) return { from: 0, to: Math.min(Math.max(firstLine, 1), text.length), severity: "error", message: `${where}${message}` };
    return { from: span.from, to: Math.min(Math.max(span.to, span.from + 1), text.length), severity: "error", message: span.exact ? message : `${where}${message}` };
  });
}

function completions(hints: () => Hints) {
  return (context: CompletionContext): CompletionResult | null => {
    const text = context.state.doc.toString();
    const at = pathAt(text, context.pos);
    const word = context.matchBefore(/[\w-]*/);
    if (!word || (word.from === word.to && !context.explicit)) return null;
    const all = hints();
    if (at.inValue && at.key) {
      const hint = all[[...at.parents, at.key].join(".")];
      const values = hint?.widget === "checkbox" ? ["true", "false"] : hint?.enum ?? [];
      if (!values.length) return null;
      return { from: word.from, options: values.map((value) => ({ label: value, type: "enum" })) };
    }
    const options = childPaths(all, at.parents.join("."))
      .filter((path) => !all[path].hidden)
      .map((path) => {
        const name = path.split(".").pop()!;
        const hint = all[path];
        return { label: name, type: "property", detail: hint.label, info: hint.help || undefined, apply: `${name}: ` };
      });
    return options.length ? { from: word.from, options } : null;
  };
}

function help(hints: () => Hints) {
  return hoverTooltip((view, pos) => {
    const line = view.state.doc.lineAt(pos);
    const at = pathAt(view.state.doc.toString(), line.to);
    if (!at.key) return null;
    const keyStart = line.from + line.text.indexOf(at.key);
    if (pos < keyStart || pos > keyStart + at.key.length) return null;
    const path = [...at.parents, at.key].join(".");
    const hint = hints()[path];
    if (!hint) return null;
    return {
      pos: keyStart,
      end: keyStart + at.key.length,
      above: true,
      create: () => {
        const dom = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = hint.label;
        dom.append(title);
        if (hint.help) {
          const text = document.createElement("p");
          text.textContent = hint.help;
          text.style.marginTop = "4px";
          dom.append(text);
        }
        const meta = document.createElement("p");
        meta.style.marginTop = "4px";
        meta.style.fontFamily = "var(--font-mono)";
        meta.style.fontSize = "0.8125rem";
        meta.textContent = [path, hint.enum ? `one of: ${hint.enum.join(", ")}` : null, hint.default != null && hint.default !== "" ? `default: ${JSON.stringify(hint.default)}` : null]
          .filter(Boolean)
          .join(" · ");
        dom.append(meta);
        return { dom };
      },
    };
  });
}

export function ConfigEditor({
  initialText,
  onText,
  errors,
  hints,
  labelledBy,
  describedBy,
  revision,
}: {
  initialText: string;
  /** The current text (the parent's copy): syntax problems are re-marked as it changes. */
  revision?: string;
  onText: (text: string) => void;
  errors: ConfigError[];
  hints: Hints;
  labelledBy: string;
  describedBy?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const hintsRef = useRef(hints);
  const onTextRef = useRef(onText);
  useEffect(() => {
    hintsRef.current = hints;
    onTextRef.current = onText;
  });

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initialText,
        extensions: [
          lineNumbers(),
          history(),
          indentUnit.of("  "),
          EditorState.tabSize.of(2),
          yaml(),
          syntaxHighlighting(highlight),
          lintGutter(),
          autocompletion({ override: [completions(() => hintsRef.current)], icons: false }),
          help(() => hintsRef.current),
          keymap.of([...defaultKeymap, ...historyKeymap, ...completionKeymap, ...lintKeymap]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            "aria-labelledby": labelledBy,
            ...(describedBy ? { "aria-describedby": describedBy } : {}),
            spellcheck: "false",
            autocapitalize: "off",
            translate: "no",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onTextRef.current(update.state.doc.toString());
          }),
          theme,
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
    // The editor is created once per mount: its text is its own from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Validation arrives (debounced) for whatever the text says now: mark it where it applies.
  // YAML syntax is checked on every change (`revision`).
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    editor.dispatch(setDiagnostics(editor.state, diagnosticsFor(editor.state.doc.toString(), errors)));
  }, [errors, revision]);

  return <div ref={host} className="min-h-[24rem] overflow-hidden rounded-md border-2 border-rule-strong" data-testid="config-editor" />;
}
