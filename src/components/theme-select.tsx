import { useTheme, type Theme } from "./providers";
import { Select } from "./ui/input";

export function ThemeSelect({ id = "theme-select" }: { id?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className="inline-flex items-center gap-2">
      <label htmlFor={id} className="text-xs font-bold text-[var(--muted)] whitespace-nowrap">
        Tema
      </label>
      <Select
        id={id}
        value={theme}
        onChange={(e) => setTheme(e.target.value as Theme)}
        className="w-auto min-w-32 py-1.5 text-sm font-semibold"
      >
        <option value="light">Terang</option>
        <option value="dark">Gelap</option>
        <option value="pixel">Pixel</option>
        <option value="vice">Vice City</option>
      </Select>
    </div>
  );
}
