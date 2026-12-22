import { Input, Select } from "@/components/ui/input";
import type { TaigaCustomAttrDef } from "@/lib/taiga-client";

interface CustomAttrFieldsProps {
  defs: TaigaCustomAttrDef[];
  values: Record<string, string | number | boolean>;
  prefix: string;
  onChange: (attrId: string, value: string | number | boolean) => void;
}

export function CustomAttrFields({ defs, values, prefix, onChange }: CustomAttrFieldsProps) {
  const sorted = [...defs].sort((a, b) => (a.order || 0) - (b.order || 0));

  if (!sorted.length) {
    return null;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {sorted.map((def) => {
        const idStr = String(def.id);
        const inputId = `${prefix}-attr-${idStr}`;
        const rawVal = values[idStr];

        if (def.type === "checkbox") {
          return (
            <div key={idStr} className="flex items-end">
              <label
                htmlFor={inputId}
                className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-[var(--ink)]"
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={Boolean(rawVal)}
                  onChange={(e) => onChange(idStr, e.target.checked)}
                  className="h-5 w-5 accent-[var(--accent)]"
                />
                <span>{def.name}</span>
              </label>
            </div>
          );
        }

        return (
          <div key={idStr} className="space-y-1.5 min-w-0">
            <label htmlFor={inputId} className="block text-sm font-semibold text-[var(--ink)]">
              {def.name}
            </label>
            {def.type === "dropdown" && Array.isArray(def.extra) ? (
              <Select
                id={inputId}
                value={rawVal !== undefined && rawVal !== null ? String(rawVal) : ""}
                onChange={(e) => onChange(idStr, e.target.value)}
              >
                <option value="">Pilih...</option>
                {def.extra.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id={inputId}
                type={def.type === "date" ? "date" : def.type === "number" ? "number" : "text"}
                value={rawVal !== undefined && rawVal !== null ? String(rawVal) : ""}
                onChange={(e) => {
                  const val = e.target.value;
                  if (def.type === "number") {
                    onChange(idStr, val === "" ? "" : Number(val));
                  } else {
                    onChange(idStr, val);
                  }
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
