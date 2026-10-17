import { GridBlock, type GridBlockProps } from "./GridBlock";
import { Legend } from "./Legend";
import type { GridBlockData, PostProgress } from "./types";

export interface TerritoryGridProps extends Omit<GridBlockProps, "block" | "post" | "source" | "onSourceChange"> {
  /** One block per enabled lead type, in the order to stack them. */
  blocks: GridBlockData[];
  post?: Map<string, PostProgress> | Record<string, PostProgress>;
  label?: string;
}

/**
 * The signature element (UI-BUILD-PROMPT A.5): one block per lead type, laid out by the
 * catalog's grid descriptor. Used for the plan forming, the estimate, the live run and
 * the run as a record.
 */
export function TerritoryGrid({ blocks, post, label = "Territory", ...rest }: TerritoryGridProps) {
  const postOf = (leadType: string) =>
    post instanceof Map ? post.get(leadType) : post ? post[leadType] : undefined;
  if (blocks.length === 0) {
    return <p className="text-ink-2">No lead types are enabled, so there is no work to lay out.</p>;
  }
  return (
    <div className="flex min-w-0 flex-col gap-6" role="region" aria-label={label}>
      {blocks.map((block) => (
        <GridBlock key={block.leadType} block={block} post={postOf(block.leadType)} {...rest} />
      ))}
      <Legend />
    </div>
  );
}
