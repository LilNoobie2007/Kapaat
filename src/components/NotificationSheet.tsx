/**
 * Bottom sheet displaying the member's Supabase atelier notifications with
 * swipe-down dismissal and one-tap navigation to the relevant tab.
 */
import { useEffect, useRef } from 'react';
import type { NotificationsApi } from '../hooks/useNotifications';
import { useSheetSwipe } from '../hooks/useSwipe';
import type { AtelierNotification } from '../lib/notifications';

const KIND_LABELS: Record<AtelierNotification['kind'], string> = {
  daily_look: 'Curated Look',
  monsoon: 'Monsoon Guard',
  laundry: 'Laundry Basket',
  dust_off: 'Forgotten Gem',
};

function shortCalendarDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(date);
}

/**
 * In-app Supabase notifications drawer.
 *
 * @param props - Component props.
 * @param props.open - Whether the sheet is currently open.
 * @param props.notifications - Notification inbox state and read actions.
 * @param props.onClose - Called when the sheet closes.
 * @returns A swipe-dismissible modal dialog listing recent atelier notes.
 */
export function NotificationSheet({
  open,
  notifications,
  onClose,
}: {
  open: boolean;
  notifications: NotificationsApi;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useSheetSwipe(() => ref.current?.close());

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.scrollTop = 0;
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const handleSelect = (item: AtelierNotification): void => {
    notifications.markRead(item.id);
    ref.current?.close();
    window.location.hash = `#${item.target_tab}`;
  };

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby="atelier-notes-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      style={swipe.dragY > 0 ? { transform: `translateY(${swipe.dragY}px)` } : undefined}
      {...swipe.handlers}
    >
      <div className="px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.75rem)]">
        <div className="mx-auto h-1 w-10 rounded-full bg-stone" />

        <div className="mt-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-[0.65rem] font-medium tracking-[0.2em] text-muted uppercase">Updates</p>
            <h2 id="atelier-notes-title" className="mt-0.5 font-serif text-3xl font-medium">
              Atelier Notes
            </h2>
          </div>
          {notifications.unreadCount > 0 && (
            <button
              type="button"
              onClick={notifications.markAllRead}
              className="min-h-10 rounded-full border border-stone px-4 text-xs font-medium tracking-wide text-muted"
            >
              Mark all read
            </button>
          )}
        </div>

        {notifications.loading && notifications.items.length === 0 ? (
          <p role="status" className="py-12 text-center font-serif text-lg text-muted">
            Gathering your notes…
          </p>
        ) : notifications.items.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-stone bg-canvas px-6 py-10 text-center">
            <p className="font-serif text-2xl">All quiet for now</p>
            <p className="mt-2 text-sm text-muted">
              Curated look notes, rain protection alerts, and laundry reminders will appear here.
            </p>
          </div>
        ) : (
          <ul className="mt-5 space-y-3">
            {notifications.items.map((item) => {
              const unread = item.read_at === null;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(item)}
                    className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                      unread ? 'border-brass/60 bg-canvas' : 'border-stone bg-card/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[0.65rem] font-medium tracking-[0.16em] text-muted uppercase">
                        {unread && <span aria-label="Unread" className="size-2 rounded-full bg-terracotta" />}
                        {KIND_LABELS[item.kind]}
                      </span>
                      <span className="text-[0.7rem] text-muted">{shortCalendarDay(item.created_at)}</span>
                    </div>
                    <p className="mt-1.5 font-serif text-xl font-medium leading-snug">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{item.body}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          onClick={() => ref.current?.close()}
          className="mt-6 min-h-12 w-full rounded-full bg-ink text-sm font-medium tracking-wide text-canvas"
        >
          Close
        </button>
      </div>
    </dialog>
  );
}