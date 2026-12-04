import { useRef, useState } from "react";
import { Button } from "react-aria-components";
import { Mark, Wordmark } from "../brand/Mark";
import { NotebookMark, RouteMark } from "../brand/MarkStudies";
import { burst } from "../motion/burst";
import { DrawnTick } from "../motion/Tick";
import { TypedText } from "../motion/Typed";
import { buttonClass } from "../ui/buttons";
import { SegmentButtons, TextInput, Toggle } from "../ui/kit";

// UI-8 on /specimen: the logo (the shipped mark, its motion, and the directions explored)
// and the interaction feedback, each one replayable. Invented content only.

const DIRECTIONS = [
  {
    id: "A",
    name: "Route tiles",
    Draw: RouteMark,
    verdict: "The R-1 grid redrawn with a dotted route to a flag. At 16 px the route and flag melt into noise, and it reads as a board game more than a map.",
  },
  {
    id: "B",
    name: "Compass tile (shipped)",
    Draw: ({ size }: { size: number }) => <Mark size={size} />,
    verdict:
      "A compass needle on one tile of the survey grid, pointing at the one explored square. Reads at 16 px (a tile and a diagonal), says where to next, and its needle can draw in, nudge on hover and hunt while a search runs.",
  },
  {
    id: "C",
    name: "Field notebook",
    Draw: NotebookMark,
    verdict: "A notebook with a ribbon and a route. The most literal (it says book, not field), a plain rectangle at 16 px, and it competes with the workbook drawing on the tour.",
  },
];

export function LogoStudies() {
  const [round, setRound] = useState(0);
  const [working, setWorking] = useState(false);
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-end gap-6">
        <span key={`intro-${round}`} className="inline-flex items-end gap-6">
          <Mark size={96} motion={round ? "intro" : "none"} title="The mark at 96 px" />
          <Wordmark size={48} motion={working ? "working" : round ? "intro" : "none"} />
        </span>
        <div className="flex flex-wrap gap-3">
          <Button onPress={() => setRound((n) => n + 1)} className={buttonClass("secondary")}>
            Replay the entrance
          </Button>
          <Toggle isSelected={working} onChange={setWorking}>
            A search is running
          </Toggle>
        </div>
      </div>
      <ol className="grid gap-5 lg:grid-cols-3">
        {DIRECTIONS.map(({ id, name, Draw, verdict }) => (
          <li key={id} className={`grid content-start gap-3 rounded-lg border-2 bg-surface p-5 ${id === "B" ? "border-navy" : "border-rule"}`}>
            <p className="font-display text-lg font-bold">
              {id}. {name}
            </p>
            <div className="flex items-end gap-4">
              <Draw size={16} />
              <Draw size={32} />
              <Draw size={64} />
            </div>
            <p className="text-sm text-ink-2">{verdict}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function FeedbackDemos() {
  const [typed, setTyped] = useState(0);
  const [ticks, setTicks] = useState(0);
  const [invalid, setInvalid] = useState(false);
  const [segment, setSegment] = useState<"all" | "new" | "updated">("all");
  const [on, setOn] = useState(true);
  const burstFrom = useRef<HTMLSpanElement>(null);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-3 rounded-lg border-2 border-rule bg-surface p-5">
        <p className="font-display text-3xl font-bold" key={typed}>
          {typed ? <TypedText text="where to next?" /> : "where to next?"}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button onPress={() => setTyped((n) => n + 1)} className={buttonClass("secondary", "md", "min-h-9 px-4 text-sm")}>
            Type it again
          </Button>
          <span className="text-sm text-ink-2">Typing: 45 ms a character, a caret while it waits.</span>
        </div>
      </div>
      <div className="grid content-start gap-3 rounded-lg border-2 border-rule bg-surface p-5">
        <p className="flex items-center gap-2 font-semibold" key={ticks}>
          <span className="text-mint-deep">{ticks ? <DrawnTick size={22} /> : <DrawnTick size={22} />}</span> Saved
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            onPress={() => {
              setTicks((n) => n + 1);
              burst(burstFrom.current);
            }}
            className={buttonClass("primary", "md", "relative")}
          >
            <span ref={burstFrom} className="absolute inset-0" aria-hidden="true" />
            Save with a burst
          </Button>
          <a href="#motion" className="link-draw inline-flex min-h-6 items-center font-semibold">
            A link that draws its underline
          </a>
        </div>
      </div>
      <div className="grid content-start gap-3 rounded-lg border-2 border-rule bg-surface p-5">
        <TextInput
          label="A field that shakes once when it turns invalid"
          value={invalid ? "" : "Pune"}
          onChange={() => {}}
          isInvalid={invalid}
          errorMessage="Type a place first."
        />
        <Button onPress={() => setInvalid((v) => !v)} className={buttonClass("secondary", "md", "min-h-9 w-fit px-4 text-sm")}>
          {invalid ? "Make it valid" : "Make it invalid"}
        </Button>
      </div>
      <div className="grid content-start gap-4 rounded-lg border-2 border-rule bg-surface p-5">
        <SegmentButtons
          label="Example filter"
          selected={segment}
          onSelect={setSegment}
          items={[
            { id: "all", label: "All" },
            { id: "new", label: "New" },
            { id: "updated", label: "Updated" },
          ]}
        />
        <Toggle isSelected={on} onChange={setOn} description="The knob springs across.">
          An example switch
        </Toggle>
        <div className="lift w-fit rounded-lg border-2 border-rule bg-paper p-4 shadow-sm">
          <p className="font-semibold">A card that lifts and tilts</p>
          <p className="text-sm text-ink-2">Under a mouse only; touch never sees it.</p>
        </div>
      </div>
    </div>
  );
}
