import { ToggleButton, ToggleButtonGroup, type Key } from "react-aria-components";
import { useTheme, type ThemeChoice } from "./theme";

const CHOICES: { id: ThemeChoice; label: string }[] = [
  { id: "system", label: "System" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
];

export function ThemeSwitch() {
  const { choice, setChoice } = useTheme();
  return (
    <ToggleButtonGroup
      aria-label="Theme"
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[choice]}
      onSelectionChange={(keys: Set<Key>) => {
        const [key] = [...keys];
        if (key) setChoice(key as ThemeChoice);
      }}
      className="flex rounded-fb border border-rule-strong"
    >
      {CHOICES.map(({ id, label }) => (
        <ToggleButton
          key={id}
          id={id}
          className="min-h-8 px-2.5 text-[0.8125rem] outline-none first:rounded-l-fb last:rounded-r-fb data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-navy data-[hovered]:bg-paper-2 data-[selected]:bg-navy data-[selected]:text-on-navy"
        >
          {label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
