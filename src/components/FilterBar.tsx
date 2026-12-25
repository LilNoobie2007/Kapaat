/**
 * Instant filter chips for the closet. Depends on the filter types, colour families and
 * taxonomy labels.
 */
import { FAMILY_LABELS, FAMILY_SWATCH, type ColorFamily } from '../lib/colorFamily';
import type { ClosetFilters } from '../lib/closetFilters';
import { FABRIC_WEIGHTS, GROUP_LABELS, WEIGHT_LABELS } from '../types/taxonomy';

/** One selectable chip. */
function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm tracking-wide whitespace-nowrap ${
        active ? 'border-ink bg-ink text-canvas' : 'border-stone bg-card text-ink'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Filter rows.
 *
 * @param props - Component props.
 * @param props.filters - Current selection.
 * @param props.onChange - Called with the next selection.
 * @param props.families - Colour families present in the closet, with counts.
 * @param props.washCount - How many pieces are in the wash.
 * @returns Three horizontally scrolling chip rows (style, laundry and weight, colour).
 * @remarks Tapping an active chip clears it. Colour swatches only appear for families the
 * closet actually contains, so no swatch ever leads to an empty result by itself.
 */
export function FilterBar({
  filters,
  onChange,
  families,
  washCount,
}: {
  filters: ClosetFilters;
  onChange: (next: ClosetFilters) => void;
  families: readonly { family: ColorFamily; count: number }[];
  washCount: number;
}) {
  const row = '-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]';
  return (
    <section aria-label="Filter your closet" className="mb-5 space-y-2">
      <div className={row}>
        <Chip active={filters.group === 'all'} onClick={() => onChange({ ...filters, group: 'all' })}>
          All
        </Chip>
        {(['indian', 'western', 'footwear'] as const).map((group) => (
          <Chip
            key={group}
            active={filters.group === group}
            onClick={() => onChange({ ...filters, group: filters.group === group ? 'all' : group })}
          >
            {GROUP_LABELS[group]}
          </Chip>
        ))}
      </div>
      <div className={row}>
        <Chip active={filters.wash === 'clean'} onClick={() => onChange({ ...filters, wash: filters.wash === 'clean' ? 'all' : 'clean' })}>
          Clean
        </Chip>
        <Chip
          active={filters.wash === 'in_wash'}
          onClick={() => onChange({ ...filters, wash: filters.wash === 'in_wash' ? 'all' : 'in_wash' })}
        >
          In wash{washCount > 0 ? ` · ${washCount}` : ''}
        </Chip>
        {FABRIC_WEIGHTS.map((weight) => (
          <Chip
            key={weight}
            active={filters.weight === weight}
            onClick={() => onChange({ ...filters, weight: filters.weight === weight ? null : weight })}
          >
            {WEIGHT_LABELS[weight]}
          </Chip>
        ))}
      </div>
      {families.length > 1 && (
        <div className={row}>
          {families.map(({ family }) => (
            <Chip
              key={family}
              active={filters.color === family}
              onClick={() => onChange({ ...filters, color: filters.color === family ? null : family })}
            >
              <span
                aria-hidden="true"
                className="size-3.5 rounded-full border border-ink/20"
                style={{ backgroundColor: FAMILY_SWATCH[family] }}
              />
              {FAMILY_LABELS[family]}
            </Chip>
          ))}
        </div>
      )}
    </section>
  );
}
