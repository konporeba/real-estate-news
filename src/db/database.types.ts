// GENERATED FILE — DO NOT EDIT BY HAND (with one recorded exception, below).
// Regenerate after any migration with:
//   npx supabase gen types typescript --project-id <ref> > src/db/database.types.ts
// This goes over HTTPS. The `--local` and `--db-url` forms need a direct Postgres
// connection on 5432, which does not survive the path from the current dev machine.
// Re-add this header after regenerating; the generator does not emit it.
//
// EXCEPTION (F-03, 2026-07-25): the gen-types management endpoint now returns
// "account does not have the necessary privileges" for this project on the current
// CLI session, so the following were added BY HAND to match the migrations; when
// gen-types access is restored, a clean regenerate should reproduce them — verify
// rather than assuming:
//   - `increment_digest_cost` under public.Functions
//     (20260724170000_digest_cost_increment.sql)
//   - `cluster.scoring_detail: Json | null` in Row/Insert/Update
//     (20260725175328_cluster_scoring_detail.sql)
//   - `assign_articles_to_clusters`, `persist_cluster_rankings` under public.Functions
//     (20260727150000_bulk_ranking_writes.sql)
//   - `pin_lockout_state` under public.Tables, `record_pin_attempt` under public.Functions
//     (20260727160000_pin_lockout_state.sql)
//   - `scheduled_job` under public.Tables, `scheduled_job_status` under public.Enums,
//     `claim_scheduled_job` under public.Functions (SETOF return; a scalar composite
//     would misrepresent "no row claimed" as an all-null-fields object)
//     (20260729180000_scheduled_job_state.sql)
//   - `selection`, `selection_item` under public.Tables, `selection_format` and
//     `selection_platform` under public.Enums, `confirm_selection` under public.Functions
//     (20260829120000_selection_gate.sql)
//   - `article.language: string | null` in Row/Insert/Update
//     (20260829130000_article_language.sql)
//   - `generated_copy` under public.Tables, `digest.generation_completed_at: string | null`
//     in Row/Insert/Update (20260906150000_generated_copy.sql)
//   - `"rendering"` in the `digest_status` enum and in Constants.public.Enums.digest_status
//     (20260908130000_rendering_status_enum.sql)
//   - `generated_asset` under public.Tables, `digest.rendering_completed_at: string | null`
//     in Row/Insert/Update (20260908140000_visual_assets.sql)
//   - `"rejected"` in the `digest_status` enum and in Constants.public.Enums.digest_status
//     (20260912090000_rejected_status_enum.sql)
//   - `approval` under public.Tables, `approval_decision` under public.Enums and in
//     Constants.public.Enums, `record_approval` under public.Functions
//     (20260912100000_approval_record.sql)
//   - `publication` under public.Tables, `publication_status` under public.Enums and in
//     Constants.public.Enums, `record_publication` under public.Functions
//     (20260913120000_publication.sql)
//   - `"closed"` in the `digest_status` enum (after "skipped") and in
//     Constants.public.Enums.digest_status (20261101120000_closed_status_enum.sql)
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
    PostgrestVersion: "14.5"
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
      approval: {
        Row: {
          created_at: string
          decided_at: string
          decision: Database["public"]["Enums"]["approval_decision"]
          digest_id: string
          id: string
          note: string | null
        }
        Insert: {
          created_at?: string
          decided_at?: string
          decision: Database["public"]["Enums"]["approval_decision"]
          digest_id: string
          id?: string
          note?: string | null
        }
        Update: {
          created_at?: string
          decided_at?: string
          decision?: Database["public"]["Enums"]["approval_decision"]
          digest_id?: string
          id?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "approval_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: true
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
        ]
      }
      article: {
        Row: {
          cluster_id: string | null
          created_at: string
          digest_id: string
          id: string
          language: string | null
          original_lede: string | null
          original_title: string
          polish_summary: string | null
          polish_title: string | null
          published_at: string | null
          source_name: string
          source_url: string
        }
        Insert: {
          cluster_id?: string | null
          created_at?: string
          digest_id: string
          id?: string
          language?: string | null
          original_lede?: string | null
          original_title: string
          polish_summary?: string | null
          polish_title?: string | null
          published_at?: string | null
          source_name: string
          source_url: string
        }
        Update: {
          cluster_id?: string | null
          created_at?: string
          digest_id?: string
          id?: string
          language?: string | null
          original_lede?: string | null
          original_title?: string
          polish_summary?: string | null
          polish_title?: string | null
          published_at?: string | null
          source_name?: string
          source_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "article_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
        ]
      }
      cluster: {
        Row: {
          coverage_count: number
          created_at: string
          digest_id: string
          id: string
          rank: number | null
          relevance_score: number | null
          scoring_detail: Json | null
        }
        Insert: {
          coverage_count?: number
          created_at?: string
          digest_id: string
          id?: string
          rank?: number | null
          relevance_score?: number | null
          scoring_detail?: Json | null
        }
        Update: {
          coverage_count?: number
          created_at?: string
          digest_id?: string
          id?: string
          rank?: number | null
          relevance_score?: number | null
          scoring_detail?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "cluster_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
        ]
      }
      digest: {
        Row: {
          collection_completed_at: string | null
          collection_report: Json | null
          cost_usd: number
          created_at: string
          generation_completed_at: string | null
          id: string
          last_error: string | null
          ranking_completed_at: string | null
          rendering_completed_at: string | null
          status: Database["public"]["Enums"]["digest_status"]
          translation_completed_at: string | null
          updated_at: string
          window_end: string
          window_start: string
        }
        Insert: {
          collection_completed_at?: string | null
          collection_report?: Json | null
          cost_usd?: number
          created_at?: string
          generation_completed_at?: string | null
          id?: string
          last_error?: string | null
          ranking_completed_at?: string | null
          rendering_completed_at?: string | null
          status?: Database["public"]["Enums"]["digest_status"]
          translation_completed_at?: string | null
          updated_at?: string
          window_end: string
          window_start: string
        }
        Update: {
          collection_completed_at?: string | null
          collection_report?: Json | null
          cost_usd?: number
          created_at?: string
          generation_completed_at?: string | null
          id?: string
          last_error?: string | null
          ranking_completed_at?: string | null
          rendering_completed_at?: string | null
          status?: Database["public"]["Enums"]["digest_status"]
          translation_completed_at?: string | null
          updated_at?: string
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      generated_asset: {
        Row: {
          cluster_id: string | null
          created_at: string
          digest_id: string
          format: Database["public"]["Enums"]["selection_format"]
          height: number | null
          id: string
          slide_index: number
          storage_path: string
          width: number | null
        }
        Insert: {
          cluster_id?: string | null
          created_at?: string
          digest_id: string
          format: Database["public"]["Enums"]["selection_format"]
          height?: number | null
          id?: string
          slide_index: number
          storage_path: string
          width?: number | null
        }
        Update: {
          cluster_id?: string | null
          created_at?: string
          digest_id?: string
          format?: Database["public"]["Enums"]["selection_format"]
          height?: number | null
          id?: string
          slide_index?: number
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "generated_asset_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_asset_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
        ]
      }
      generated_copy: {
        Row: {
          body_copy: string
          caption_summary: string
          cluster_id: string
          created_at: string
          digest_id: string
          id: string
          key_statistics: Json
          polish_title: string
          source_char_count: number | null
          source_text_origin: string
        }
        Insert: {
          body_copy: string
          caption_summary: string
          cluster_id: string
          created_at?: string
          digest_id: string
          id?: string
          key_statistics: Json
          polish_title: string
          source_char_count?: number | null
          source_text_origin: string
        }
        Update: {
          body_copy?: string
          caption_summary?: string
          cluster_id?: string
          created_at?: string
          digest_id?: string
          id?: string
          key_statistics?: Json
          polish_title?: string
          source_char_count?: number | null
          source_text_origin?: string
        }
        Relationships: [
          {
            foreignKeyName: "generated_copy_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "generated_copy_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
        ]
      }
      pin_lockout_state: {
        Row: {
          failed_attempts: number
          id: boolean
          locked_until: string | null
          updated_at: string
        }
        Insert: {
          failed_attempts?: number
          id?: boolean
          locked_until?: string | null
          updated_at?: string
        }
        Update: {
          failed_attempts?: number
          id?: boolean
          locked_until?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      publication: {
        Row: {
          created_at: string
          digest_id: string
          error: string | null
          id: string
          platform: Database["public"]["Enums"]["selection_platform"]
          post_id: string | null
          published_at: string
          status: Database["public"]["Enums"]["publication_status"]
        }
        Insert: {
          created_at?: string
          digest_id: string
          error?: string | null
          id?: string
          platform: Database["public"]["Enums"]["selection_platform"]
          post_id?: string | null
          published_at?: string
          status: Database["public"]["Enums"]["publication_status"]
        }
        Update: {
          created_at?: string
          digest_id?: string
          error?: string | null
          id?: string
          platform?: Database["public"]["Enums"]["selection_platform"]
          post_id?: string | null
          published_at?: string
          status?: Database["public"]["Enums"]["publication_status"]
        }
        Relationships: [
          {
            foreignKeyName: "publication_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduled_job: {
        Row: {
          last_completed_at: string | null
          last_error: string | null
          last_fired_at: string | null
          name: string
          started_at: string | null
          status: Database["public"]["Enums"]["scheduled_job_status"]
          updated_at: string
        }
        Insert: {
          last_completed_at?: string | null
          last_error?: string | null
          last_fired_at?: string | null
          name: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["scheduled_job_status"]
          updated_at?: string
        }
        Update: {
          last_completed_at?: string | null
          last_error?: string | null
          last_fired_at?: string | null
          name?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["scheduled_job_status"]
          updated_at?: string
        }
        Relationships: []
      }
      selection: {
        Row: {
          confirmed_at: string
          created_at: string
          digest_id: string
          format: Database["public"]["Enums"]["selection_format"]
          id: string
          platforms: Database["public"]["Enums"]["selection_platform"][]
        }
        Insert: {
          confirmed_at?: string
          created_at?: string
          digest_id: string
          format: Database["public"]["Enums"]["selection_format"]
          id?: string
          platforms: Database["public"]["Enums"]["selection_platform"][]
        }
        Update: {
          confirmed_at?: string
          created_at?: string
          digest_id?: string
          format?: Database["public"]["Enums"]["selection_format"]
          id?: string
          platforms?: Database["public"]["Enums"]["selection_platform"][]
        }
        Relationships: [
          {
            foreignKeyName: "selection_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: true
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
        ]
      }
      selection_item: {
        Row: {
          cluster_id: string
          created_at: string
          id: string
          picked: boolean
          selection_id: string
        }
        Insert: {
          cluster_id: string
          created_at?: string
          id?: string
          picked: boolean
          selection_id: string
        }
        Update: {
          cluster_id?: string
          created_at?: string
          id?: string
          picked?: boolean
          selection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "selection_item_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "selection_item_selection_id_fkey"
            columns: ["selection_id"]
            isOneToOne: false
            referencedRelation: "selection"
            referencedColumns: ["id"]
          },
        ]
      }
      website_article: {
        Row: {
          body: string
          claimed_at: string | null
          cluster_id: string
          created_at: string
          digest_id: string
          error: string | null
          id: string
          key_statistics: Json
          language: string
          post_id: string | null
          post_url: string | null
          publish_status: string
          published_at: string | null
          slug: string
          source_name: string
          source_url: string
          summary: string
          title: string
        }
        Insert: {
          body: string
          claimed_at?: string | null
          cluster_id: string
          created_at?: string
          digest_id: string
          error?: string | null
          id?: string
          key_statistics?: Json
          language: string
          post_id?: string | null
          post_url?: string | null
          publish_status?: string
          published_at?: string | null
          slug: string
          source_name: string
          source_url: string
          summary: string
          title: string
        }
        Update: {
          body?: string
          claimed_at?: string | null
          cluster_id?: string
          created_at?: string
          digest_id?: string
          error?: string | null
          id?: string
          key_statistics?: Json
          language?: string
          post_id?: string | null
          post_url?: string | null
          publish_status?: string
          published_at?: string | null
          slug?: string
          source_name?: string
          source_url?: string
          summary?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "website_article_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "website_article_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
        ]
      }
      website_photo: {
        Row: {
          chosen_path: string
          cluster_id: string
          created_at: string
          digest_id: string
          id: string
          options: string[]
        }
        Insert: {
          chosen_path: string
          cluster_id: string
          created_at?: string
          digest_id: string
          id?: string
          options: string[]
        }
        Update: {
          chosen_path?: string
          cluster_id?: string
          created_at?: string
          digest_id?: string
          id?: string
          options?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "website_photo_digest_id_fkey"
            columns: ["digest_id"]
            isOneToOne: false
            referencedRelation: "digest"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "website_photo_cluster_id_fkey"
            columns: ["cluster_id"]
            isOneToOne: false
            referencedRelation: "cluster"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      increment_digest_cost: {
        Args: {
          p_digest_id: string
          p_delta: number
        }
        // Nullable: the UPDATE ... RETURNING yields no row (null) when the digest id does not
        // exist. Supabase's typegen would emit `number`; corrected by hand to match runtime.
        Returns: number | null
      }
      assign_articles_to_clusters: {
        Args: {
          p_article_ids: string[]
          p_cluster_ids: string[]
        }
        Returns: undefined
      }
      claim_scheduled_job: {
        Args: {
          p_name: string
          p_now: string
          p_stale_after_seconds: number
        }
        // SETOF, not a nullable single row: the INSERT ... ON CONFLICT DO UPDATE ... WHERE
        // RETURNING yields zero rows when the row exists, is not idle, and is not stale
        // (another invocation genuinely holds it). A scalar-composite return would
        // serialize that as an all-null-fields object, indistinguishable from a real row.
        Returns: {
          last_completed_at: string | null
          last_error: string | null
          last_fired_at: string | null
          name: string
          started_at: string | null
          status: Database["public"]["Enums"]["scheduled_job_status"]
          updated_at: string
        }[]
      }
      persist_cluster_rankings: {
        Args: {
          p_cluster_ids: string[]
          p_scores: number[]
          p_details: Json[]
          p_ranks: (number | null)[]
        }
        Returns: undefined
      }
      record_pin_attempt: {
        Args: {
          p_matched: boolean
          p_max_attempts: number
          p_lockout_seconds: number
        }
        Returns: {
          authenticated: boolean
          locked_until: string | null
        }[]
      }
      confirm_selection: {
        Args: {
          p_digest_id: string
          p_shortlist_cluster_ids: string[]
          p_picked_cluster_ids: string[]
          p_format: Database["public"]["Enums"]["selection_format"]
          p_platforms: Database["public"]["Enums"]["selection_platform"][]
        }
        // The new selection's id. Never null on success: every failure path inside the
        // function raises (SG001..SG005, or 23505 on a second confirm), so PostgREST
        // surfaces an error rather than a null return.
        Returns: string
      }
      record_approval: {
        Args: {
          p_digest_id: string
          p_decision: Database["public"]["Enums"]["approval_decision"]
          p_note: string | null
        }
        // The new approval row's id. Never null on success: every failure path inside the
        // function raises (AG001..AG003, or 23505 on a second decision), so PostgREST surfaces
        // an error rather than a null return.
        Returns: string
      }
      record_publication: {
        Args: {
          p_digest_id: string
          p_platform: Database["public"]["Enums"]["selection_platform"]
          p_status: Database["public"]["Enums"]["publication_status"]
          p_post_id: string | null
          p_error: string | null
        }
        // The upserted publication row's id. Never null on success: the only failure path
        // raises (PB001, PB002), so PostgREST surfaces an error rather than a null return.
        Returns: string
      }
    }
    Enums: {
      approval_decision: "approved" | "rejected"
      digest_status:
        | "collecting"
        | "ranking"
        | "ready_for_selection"
        | "generating"
        | "rendering"
        | "ready_for_approval"
        | "approved"
        | "rejected"
        | "published"
        | "skipped"
        | "closed"
        | "failed"
      publication_status: "success" | "failure"
      scheduled_job_status: "idle" | "running"
      selection_format: "single_post" | "carousel"
      selection_platform: "instagram" | "linkedin" | "facebook"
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
    Enums: {
      approval_decision: ["approved", "rejected"],
      digest_status: [
        "collecting",
        "ranking",
        "ready_for_selection",
        "generating",
        "rendering",
        "ready_for_approval",
        "approved",
        "rejected",
        "published",
        "skipped",
        "closed",
        "failed",
      ],
      publication_status: ["success", "failure"],
    },
  },
} as const
