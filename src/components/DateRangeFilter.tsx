import { Button } from "@/components/ui/button";

export type DateRange = { from: string; to: string };

export const inDateRange = (value: string | undefined, range: DateRange) =>
  (!range.from || (!!value && value >= range.from)) &&
  (!range.to || (!!value && value <= range.to));

export function DateRangeFilter<T extends string>({
  range,
  onChange,
  field,
  fields,
  onField,
  label = "Date",
}: {
  range: DateRange;
  onChange: (range: DateRange) => void;
  field?: T | undefined;
  fields?: { value: T; label: string }[] | undefined;
  onField?: ((field: T) => void) | undefined;
  label?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      {fields && field && onField ? (
        <label className="field-label">
          {label}
          <select
            className="field-input"
            value={field}
            onChange={(event) => onField(event.target.value as T)}
          >
            {fields.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <span className="self-center text-sm font-medium">{label}</span>
      )}
      <label className="field-label">
        From
        <input
          type="date"
          className="field-input"
          value={range.from}
          max={range.to || undefined}
          onChange={(event) => onChange({ ...range, from: event.target.value })}
        />
      </label>
      <label className="field-label">
        To
        <input
          type="date"
          className="field-input"
          value={range.to}
          min={range.from || undefined}
          onChange={(event) => onChange({ ...range, to: event.target.value })}
        />
      </label>
      {(range.from || range.to) && (
        <Button variant="outline" onClick={() => onChange({ from: "", to: "" })}>
          Clear dates
        </Button>
      )}
    </div>
  );
}

export const tableHead = "p-3 font-medium whitespace-nowrap";
export const tableCell = "p-3 align-top";
