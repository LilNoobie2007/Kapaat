/**
 * React state for the member's Supabase notification inbox.
 * Syncs contextual atelier notes once per day and updates read state optimistically.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { findForgottenGems } from '../lib/forgottenGems';
import { mumbaiDay } from '../lib/mumbaiDate';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeWebPush,
  syncContextualNotifications,
  type AtelierNotification,
} from '../lib/notifications';
import { conditionsNow } from '../lib/weather';
import type { Garment } from '../types/garment';
import type { Profile } from '../types/profile';
import { categoryLabel } from '../types/taxonomy';
import type { WearRow } from '../lib/wearLog';
import type { WeatherState } from './useWeather';

/** Notification inbox state and actions exposed to the shell. */
export interface NotificationsApi {
  /** Recent notifications, newest first. */
  items: readonly AtelierNotification[];
  /** Number of unread notifications. */
  unreadCount: number;
  /** True while loading the initial inbox. */
  loading: boolean;
  /** Marks one notification as read. */
  markRead: (id: string) => void;
  /** Marks every unread notification as read. */
  markAllRead: () => void;
  /** Re-fetches the inbox from Supabase. */
  refresh: () => void;
}

/**
 * Manages the member's Supabase notifications and keeps Web Push subscribed.
 *
 * @param profile - Signed-in member profile.
 * @param garments - Current wardrobe pieces.
 * @param closetReady - True once the closet has finished initial loading.
 * @param weather - Current live weather state.
 * @param wearRows - Member wear history.
 * @returns Notification state and read actions.
 */
export function useNotifications(
  profile: Profile,
  garments: readonly Garment[],
  closetReady: boolean,
  weather: WeatherState,
  wearRows: readonly WearRow[],
): NotificationsApi {
  const [items, setItems] = useState<AtelierNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const syncedKey = useRef('');

  const refresh = useCallback((): void => {
    void fetchNotifications(profile.id).then((rows) => {
      setItems(rows);
      setLoading(false);
    });
  }, [profile.id]);

  useEffect(() => {
    refresh();
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      void subscribeWebPush(profile.id);
    }
  }, [profile.id, refresh]);

  useEffect(() => {
    if (!closetReady) return;
    const day = mumbaiDay();
    const conditions = weather.forecast ? conditionsNow(weather.forecast) : null;
    const inWashCount = garments.filter((g) => g.in_wash).length;
    const gem = findForgottenGems(garments, wearRows, day)[0] ?? null;
    const forgottenPieceLabel = gem ? categoryLabel(gem.garment.category).toLowerCase() : null;
    const key = `${day}|${profile.tone}|${garments.length}|${inWashCount}|${conditions?.rainChance ?? -1}|${forgottenPieceLabel ?? ''}`;
    if (syncedKey.current === key) return;
    syncedKey.current = key;

    void syncContextualNotifications({
      userId: profile.id,
      tone: profile.tone,
      day,
      conditions,
      inWashCount,
      forgottenPieceLabel,
      garmentCount: garments.length,
    }).then((rows) => {
      setItems(rows);
      setLoading(false);
    });
  }, [profile.id, profile.tone, garments, closetReady, weather.forecast, wearRows]);

  const markRead = useCallback((id: string): void => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, read_at: item.read_at ?? now } : item)));
    void markNotificationRead(id);
  }, []);

  const markAllRead = useCallback((): void => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((item) => (item.read_at ? item : { ...item, read_at: now })));
    void markAllNotificationsRead(profile.id);
  }, [profile.id]);

  const unreadCount = items.filter((i) => i.read_at === null).length;
  return { items, unreadCount, loading, markRead, markAllRead, refresh };
}