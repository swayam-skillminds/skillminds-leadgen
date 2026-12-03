// Between YAML text and config paths, for the Config editor: where a validation error's `loc`
// sits in the text, and which path (and which hint) the cursor is on. Pure functions over the
// `yaml` parser's syntax tree and the text's indentation.
import { isMap, isPair, isScalar, isSeq, parseDocument, type Node as YamlNode } from "yaml";
import type { Path } from "./draft";

export interface Span {
  from: number;
  to: number;
  /** The path was found whole; false = the nearest part of it that exists. */
  exact: boolean;
}

/** The text span of `path` (its key where it has one), or of the deepest part that exists. */
export function spanOfPath(text: string, path: Path): Span | null {
  const doc = parseDocument(text);
  let node: unknown = doc.contents;
  let span: Span | null = null;
  for (const part of path) {
    if (isMap(node)) {
      const pair = node.items.find((item) => isPair(item) && isScalar(item.key) && String(item.key.value) === String(part));
      if (!pair) return span ? { ...span, exact: false } : null;
      const key = pair.key as YamlNode;
      if (key.range) span = { from: key.range[0], to: key.range[1], exact: true };
      node = pair.value;
    } else if (isSeq(node) && typeof part === "number") {
      const item = node.items[part] as YamlNode | undefined;
      if (!item?.range) return span ? { ...span, exact: false } : null;
      // An item's span is its first line: a whole mapping would light up a block.
      const end = text.indexOf("\n", item.range[0]);
      span = { from: item.range[0], to: end === -1 ? item.range[1] : Math.min(end, item.range[1]), exact: true };
      node = item;
    } else {
      return span ? { ...span, exact: false } : null;
    }
  }
  return span;
}

/** YAML syntax problems, with their text positions. */
export function yamlProblems(text: string): { from: number; to: number; message: string }[] {
  const doc = parseDocument(text);
  return doc.errors.map((error) => ({
    from: error.pos[0],
    to: Math.max(error.pos[1], error.pos[0] + 1),
    message: error.message.split("\n")[0],
  }));
}

const KEY_LINE = /^(\s*)(-\s+)?([A-Za-z_][\w-]*)\s*:(.*)$/;

const keyIndent = (match: RegExpExecArray) => match[1].length + (match[2]?.length ?? 0);

/** The mapping path at `pos`, from indentation: the block keys above the line with less
 * indentation (list items are stepped through: help and completion are per field name).
 * `key` is the line's own key; `inValue` = the cursor is after its colon. */
export function pathAt(text: string, pos: number): { parents: string[]; key: string | null; inValue: boolean } {
  const before = text.slice(0, pos);
  const lines = before.split("\n");
  const current = lines[lines.length - 1];
  const match = KEY_LINE.exec(current);
  const leading = /^(\s*)(-\s+)?/.exec(current)!;
  let level = match ? keyIndent(match) : leading[0].length;
  const parents: string[] = [];
  for (let i = lines.length - 2; i >= 0 && level > 0; i -= 1) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const m = KEY_LINE.exec(line);
    if (!m) continue;
    const indent = keyIndent(m);
    // A block parent: less indented, and nothing after its colon.
    if (indent < level && !m[4].trim()) {
      parents.unshift(m[3]);
      level = m[1].length;
    } else if (m[1].length < level && m[2]) {
      // The first line of the list item we're inside: step out to the list's level.
      level = m[1].length + 1;
    }
  }
  const colon = match ? current.indexOf(":", match[1].length) : -1;
  return { parents, key: match ? match[3] : null, inValue: colon !== -1 && current.length > colon };
}
