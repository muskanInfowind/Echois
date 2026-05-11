export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      comments: {
        Row: {
          audio_path: string | null
          author_id: string
          body: string | null
          created_at: string | null
          entry_id: string
          id: string
          transcript: string | null
        }
        Insert: {
          audio_path?: string | null
          author_id: string
          body?: string | null
          created_at?: string | null
          entry_id: string
          id?: string
          transcript?: string | null
        }
        Update: {
          audio_path?: string | null
          author_id?: string
          body?: string | null
          created_at?: string | null
          entry_id?: string
          id?: string
          transcript?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
        ]
      }
      entries: {
        Row: {
          author_id: string
          body: string | null
          created_at: string | null
          id: string
          is_draft: boolean
          is_shared: boolean | null
          journal_id: string
          location_lat: number | null
          location_lng: number | null
          location_name: string | null
          prompt_id: string | null
          recorded_at: string | null
          selected_for_print: boolean | null
          sharing_scope: string | null
          title: string | null
          updated_at: string | null
        }
        Insert: {
          author_id: string
          body?: string | null
          created_at?: string | null
          id?: string
          is_draft?: boolean
          is_shared?: boolean | null
          journal_id: string
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          prompt_id?: string | null
          recorded_at?: string | null
          selected_for_print?: boolean | null
          sharing_scope?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Update: {
          author_id?: string
          body?: string | null
          created_at?: string | null
          id?: string
          is_draft?: boolean
          is_shared?: boolean | null
          journal_id?: string
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          prompt_id?: string | null
          recorded_at?: string | null
          selected_for_print?: boolean | null
          sharing_scope?: string | null
          title?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entries_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entries_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_media: {
        Row: {
          ai_description: string | null
          aspect_ratio: number | null
          created_at: string | null
          duration_s: number | null
          entry_id: string
          id: string
          sort_order: number | null
          storage_path: string
          thumbnail_path: string | null
          transcript: string | null
          type: string
        }
        Insert: {
          ai_description?: string | null
          aspect_ratio?: number | null
          created_at?: string | null
          duration_s?: number | null
          entry_id: string
          id?: string
          sort_order?: number | null
          storage_path: string
          thumbnail_path?: string | null
          transcript?: string | null
          type: string
        }
        Update: {
          ai_description?: string | null
          aspect_ratio?: number | null
          created_at?: string | null
          duration_s?: number | null
          entry_id?: string
          id?: string
          sort_order?: number | null
          storage_path?: string
          thumbnail_path?: string | null
          transcript?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_media_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
        ]
      }
      entry_tags: {
        Row: {
          entry_id: string
          id: string
          tag: string
        }
        Insert: {
          entry_id: string
          id?: string
          tag: string
        }
        Update: {
          entry_id?: string
          id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_tags_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          email: string | null
          expires_at: string | null
          id: string
          invited_by: string
          journal_id: string
          role: string
          token: string | null
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          invited_by: string
          journal_id: string
          role: string
          token?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          email?: string | null
          expires_at?: string | null
          id?: string
          invited_by?: string
          journal_id?: string
          role?: string
          token?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitations_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_entries: {
        Row: {
          added_at: string | null
          entry_id: string
          id: string
          journal_id: string
        }
        Insert: {
          added_at?: string | null
          entry_id: string
          id?: string
          journal_id: string
        }
        Update: {
          added_at?: string | null
          entry_id?: string
          id?: string
          journal_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_entries_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_entries_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      journal_members: {
        Row: {
          accepted_at: string | null
          created_at: string | null
          id: string
          invited_by: string | null
          journal_id: string
          role: string
          user_id: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string | null
          id?: string
          invited_by?: string | null
          journal_id: string
          role: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string | null
          id?: string
          invited_by?: string | null
          journal_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "journal_members_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_members_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "journal_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      journals: {
        Row: {
          created_at: string | null
          id: string
          name: string
          owner_id: string
          type: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name?: string
          owner_id: string
          type?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          owner_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "journals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          comment_id: string | null
          created_at: string
          entry_id: string | null
          id: string
          invitation_id: string | null
          is_read: boolean
          journal_type: string
          type: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          comment_id?: string | null
          created_at?: string
          entry_id?: string | null
          id?: string
          invitation_id?: string | null
          is_read?: boolean
          journal_type?: string
          type?: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          comment_id?: string | null
          created_at?: string
          entry_id?: string | null
          id?: string
          invitation_id?: string | null
          is_read?: boolean
          journal_type?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          birthday: string | null
          capture_style: string | null
          created_at: string | null
          display_name: string
          expo_push_token: string | null
          id: string
          journal_seed: string | null
          location: string | null
          motivation: string | null
          is_beta_tester: boolean
          notify_comments: boolean
          notify_on_this_day: boolean | null
          notify_sharing_updates: boolean | null
          onboarding_complete: boolean | null
          photo_analysis_enabled: boolean
          referred_by: string | null
          reminder_freq: string | null
          subjects: string[] | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          birthday?: string | null
          capture_style?: string | null
          created_at?: string | null
          display_name: string
          expo_push_token?: string | null
          id: string
          is_beta_tester?: boolean
          journal_seed?: string | null
          location?: string | null
          motivation?: string | null
          notify_comments?: boolean
          notify_on_this_day?: boolean | null
          notify_sharing_updates?: boolean | null
          onboarding_complete?: boolean | null
          photo_analysis_enabled?: boolean
          referred_by?: string | null
          reminder_freq?: string | null
          subjects?: string[] | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          birthday?: string | null
          capture_style?: string | null
          created_at?: string | null
          display_name?: string
          expo_push_token?: string | null
          id?: string
          is_beta_tester?: boolean
          journal_seed?: string | null
          location?: string | null
          motivation?: string | null
          notify_comments?: boolean
          notify_on_this_day?: boolean | null
          notify_sharing_updates?: boolean | null
          onboarding_complete?: boolean | null
          photo_analysis_enabled?: boolean
          referred_by?: string | null
          reminder_freq?: string | null
          subjects?: string[] | null
          updated_at?: string | null
        }
        Relationships: []
      }
      prompts: {
        Row: {
          body: string
          category: string | null
          id: string
          tier: string | null
        }
        Insert: {
          body: string
          category?: string | null
          id?: string
          tier?: string | null
        }
        Update: {
          body?: string
          category?: string | null
          id?: string
          tier?: string | null
        }
        Relationships: []
      }
      quarters: {
        Row: {
          id: string
          journal_id: string
          name: string | null
          quarter: number
          year: number
        }
        Insert: {
          id?: string
          journal_id: string
          name?: string | null
          quarter: number
          year: number
        }
        Update: {
          id?: string
          journal_id?: string
          name?: string | null
          quarter?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "quarters_journal_id_fkey"
            columns: ["journal_id"]
            isOneToOne: false
            referencedRelation: "journals"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_prompts: {
        Row: {
          created_at: string | null
          id: string
          prompt_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          prompt_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          prompt_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_prompts_prompt_id_fkey"
            columns: ["prompt_id"]
            isOneToOne: false
            referencedRelation: "prompts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          created_at: string | null
          current_period_end: string | null
          id: string
          promo_ends_at: string | null
          rc_app_user_id: string | null
          status: string | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tier: string | null
          trial_ends_at: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_period_end?: string | null
          id?: string
          promo_ends_at?: string | null
          rc_app_user_id?: string | null
          status?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_period_end?: string | null
          id?: string
          promo_ends_at?: string | null
          rc_app_user_id?: string | null
          status?: string | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_prompts: {
        Row: {
          body: string
          category: string | null
          created_at: string | null
          id: string
          notification_id: string | null
          reminder_active: boolean | null
          reminder_date: string | null
          reminder_freq: string | null
          reminder_type: string | null
          user_id: string
        }
        Insert: {
          body: string
          category?: string | null
          created_at?: string | null
          id?: string
          notification_id?: string | null
          reminder_active?: boolean | null
          reminder_date?: string | null
          reminder_freq?: string | null
          reminder_type?: string | null
          user_id: string
        }
        Update: {
          body?: string
          category?: string | null
          created_at?: string | null
          id?: string
          notification_id?: string | null
          reminder_active?: boolean | null
          reminder_date?: string | null
          reminder_freq?: string | null
          reminder_type?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_prompts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_shared_journal: { Args: { journal_name: string }; Returns: string }
      is_journal_owner_or_coauthor: {
        Args: { p_journal_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

// Convenience row type aliases
export type Profile = Database['public']['Tables']['profiles']['Row']
export type Entry = Database['public']['Tables']['entries']['Row']
export type EntryMedia = Database['public']['Tables']['entry_media']['Row']
export type Prompt = Database['public']['Tables']['prompts']['Row']
export type UserPrompt = Database['public']['Tables']['user_prompts']['Row']
export type Journal = Database['public']['Tables']['journals']['Row']
export type JournalMember = Database['public']['Tables']['journal_members']['Row']
export type Subscription = Database['public']['Tables']['subscriptions']['Row']
export type SavedPrompt = Database['public']['Tables']['saved_prompts']['Row']

// Composite types used across the app
export type EntryTag = Database['public']['Tables']['entry_tags']['Row']

export type EntryWithMedia = Entry & {
  entry_media: EntryMedia[]
  entry_tags: EntryTag[]
  profiles: { display_name: string; avatar_url: string | null } | null
  comments?: CommentWithAuthor[]
}

export type CommentWithAuthor = Database['public']['Tables']['comments']['Row'] & {
  profiles: { display_name: string; avatar_url: string | null } | null
}
