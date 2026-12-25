/**
 * Hand-written TypeScript mirror of supabase/migrations/001_init.sql and 002_admin_storage.sql.
 * Depends on the taxonomy types. Shaped like `supabase gen types` output so it can
 * be swapped for generated types later without touching any caller.
 */
import type { Fabric, FabricWeight, GarmentCategory, SocialGroup } from './taxonomy';

/** Any value a Postgres `jsonb` column can hold. */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

/** Builds the Row/Insert/Update triple for one table; Update is every Insert field, optional. */
type Table<Row, Insert> = { Row: Row; Insert: Insert; Update: Partial<Insert>; Relationships: [] };

/**
 * Typed shape of the Kapaat Postgres schema, consumed by the Supabase client.
 *
 * @remarks Keep in step with the migration. Row-level security still applies to
 * every query regardless of these types.
 */
export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          display_name: string | null;
          nickname: string | null;
          tone: 'editorial_en' | 'mumbai_hinglish' | 'clean_hindi';
          is_admin: boolean;
          onboarded_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          display_name?: string | null;
          nickname?: string | null;
          tone?: 'editorial_en' | 'mumbai_hinglish' | 'clean_hindi';
          is_admin?: boolean;
          onboarded_at?: string | null;
        }
      >;
      garments: Table<
        {
          id: string;
          user_id: string;
          category: GarmentCategory;
          fabric: Fabric | null;
          fabric_weight: FabricWeight | null;
          dominant_hex: string;
          accent_hex: string | null;
          occasion_tags: string[];
          purchase_price_inr: number | null;
          in_wash: boolean;
          cutout_path: string;
          thumb_path: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          category: GarmentCategory;
          fabric?: Fabric | null;
          fabric_weight?: FabricWeight | null;
          dominant_hex: string;
          accent_hex?: string | null;
          occasion_tags?: string[];
          purchase_price_inr?: number | null;
          in_wash?: boolean;
          cutout_path: string;
          thumb_path: string;
        }
      >;
      outfits: Table<
        {
          id: string;
          user_id: string;
          name: string | null;
          occasion: string | null;
          weather: Json | null;
          is_saved: boolean;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          name?: string | null;
          occasion?: string | null;
          weather?: Json | null;
          is_saved?: boolean;
        }
      >;
      outfit_items: Table<
        { outfit_id: string; garment_id: string; user_id: string; position: number },
        { outfit_id: string; garment_id: string; user_id: string; position?: number }
      >;
      wear_logs: Table<
        {
          id: string;
          user_id: string;
          garment_id: string;
          outfit_id: string | null;
          worn_on: string;
          social_group: SocialGroup | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          garment_id: string;
          outfit_id?: string | null;
          worn_on?: string;
          social_group?: SocialGroup | null;
        }
      >;
      trips: Table<
        {
          id: string;
          user_id: string;
          city: string;
          latitude: number | null;
          longitude: number | null;
          start_date: string;
          end_date: string;
          forecast: Json | null;
          capsule: Json | null;
          checklist: Json;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          city: string;
          latitude?: number | null;
          longitude?: number | null;
          start_date: string;
          end_date: string;
          forecast?: Json | null;
          capsule?: Json | null;
          checklist?: Json;
        }
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      check_invite: { Args: { p_code: string; p_email: string }; Returns: boolean };
      admin_storage_report: {
        Args: Record<string, never>;
        Returns: Array<{
          member_id: string;
          member_name: string | null;
          garment_count: number;
          outfit_count: number;
          wear_count: number;
          trip_count: number;
          bytes_used: number;
        }>;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
