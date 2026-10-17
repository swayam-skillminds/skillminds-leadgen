import { useState } from "react";

/**
 * A number whose changed digits roll in (the "new finds" counts). The first render shows
 * the value as it is; after that, only the characters that changed animate. Screen readers
 * get the plain value.
 */
export function Odometer({ value, format = String, className = "" }: { value: number; format?: (n: number) => string; className?: string }) {
  const text = format(value);
  const [shown, setShown] = useState<{ text: string; before: string | null }>({ text, before: null });
  if (shown.text !== text) setShown({ text, before: shown.text });
  const before = shown.text === text ? shown.before : shown.text;
  // Align from the right, so units roll and tens stay put.
  const offset = before === null ? 0 : text.length - before.length;
  return (
    <span className={`inline-flex tabular ${className}`} aria-label={text} role="img">
      {[...text].map((char, i) => {
        const changed = before !== null && before[i - offset] !== char;
        return (
          <span key={`${text.length - i}-${changed ? `${char}-${text}` : "same"}`} aria-hidden="true" className={changed ? "fb-roll" : "inline-block"}>
            {char}
          </span>
        );
      })}
    </span>
  );
}
