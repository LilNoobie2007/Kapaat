/**
 * Thumb-friendly five-tab dock fixed to the bottom of the screen.
 * Depends on the navigation types, haptics helper and TabIcon.
 */
import { haptic } from '../lib/haptics';
import { TABS, type TabId } from '../types/navigation';
import { TabIcon } from './TabIcon';

/**
 * Primary navigation.
 *
 * @param props - Component props.
 * @param props.active - Tab currently on screen.
 * @returns A nav landmark of hash links.
 * @remarks Targets are 64px tall, and the safe-area inset keeps them clear of the
 * iOS home indicator in installed PWA mode.
 */
export function BottomDock({ active }: { active: TabId }) {
  return (
    <nav
      aria-label="Atelier"
      data-tour="bottom-dock"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone bg-card/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const current = tab.id === active;
          return (
            <li key={tab.id}>
              <a
                href={`#${tab.id}`}
                onClick={() => haptic(6)}
                aria-current={current ? 'page' : undefined}
                className={`flex h-16 flex-col items-center justify-center gap-1 transition-colors ${current ? 'text-ink' : 'text-muted'}`}
              >
                <TabIcon tab={tab.id} className="size-6" />
                <span className="text-[0.6875rem] font-medium tracking-wide">{tab.label}</span>
                <span className={`h-px w-4 ${current ? 'bg-terracotta' : 'bg-transparent'}`} />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}