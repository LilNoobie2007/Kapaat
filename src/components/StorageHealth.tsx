/**
 * The hidden Storage Health meter shown inside the Colophon once the secret tap sequence is
 * completed. Depends on the admin storage module.
 */
import { useEffect, useState } from 'react';
import { fetchStorageReport, formatSize, STORAGE_LIMIT_MB, usageLevel, type StorageReport } from '../lib/adminStorage';

const BAR = { calm: 'bg-forest', watch: 'bg-brass', near: 'bg-terracotta' } as const;

/**
 * Storage meter.
 *
 * @returns `MB used / 1,000 MB` with a bar and a line per member, or nothing at all when the
 * signed-in member is not an admin (the database refuses the report).
 * @remarks Deliberately silent on failure: a non-admin who finds the tap sequence sees no
 * change, so the feature is invisible to them.
 */
export function StorageHealth() {
  const [report, setReport] = useState<StorageReport | null | 'none'>(null);

  useEffect(() => {
    let alive = true;
    void fetchStorageReport().then((r) => alive && setReport(r ?? 'none'));
    return () => {
      alive = false;
    };
  }, []);

  if (report === null || report === 'none') return null;
  const level = usageLevel(report.percent);
  return (
    <section aria-label="Storage health" className="mt-6 rounded-2xl border border-stone bg-canvas p-4 text-left">
      <p className="text-xs font-medium tracking-[0.18em] text-muted uppercase">Storage health</p>
      <p className="mt-2 font-serif text-2xl">
        {report.usedMB.toFixed(1)} MB used / {new Intl.NumberFormat('en-IN').format(STORAGE_LIMIT_MB)} MB
      </p>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(report.percent))} className="mt-3 h-2 overflow-hidden rounded-full bg-stone">
        <div className={`h-full ${BAR[level]}`} style={{ width: `${Math.min(100, report.percent)}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted">
        {report.members.length} {report.members.length === 1 ? 'member' : 'members'} · {report.totalGarments} pieces
      </p>
      <ul className="mt-3 divide-y divide-stone text-sm">
        {report.members.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2">
            <span>{m.name}</span>
            <span className="text-right text-muted">
              {m.garments} pieces · {formatSize(m.bytes)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
