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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      blog_posts: {
        Row: {
          author_id: string | null
          category: string | null
          content_markdown: string
          created_at: string
          excerpt: string | null
          featured_image_url: string | null
          id: string
          published_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: string
          tags: string[] | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          category?: string | null
          content_markdown?: string
          created_at?: string
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          category?: string | null
          content_markdown?: string
          created_at?: string
          excerpt?: string | null
          featured_image_url?: string | null
          id?: string
          published_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      briefs: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          admin_notes: string | null
          brief_data: NonNullable<Json>
          client_email: string
          client_id: string
          client_name: string
          client_payment_reference: string | null
          created_at: string
          currency: string
          delivery_time: string | null
          id: string
          number_of_revisions: number | null
          order_number: string | null
          payment_instructions: string | null
          payment_link: string | null
          payment_status: string
          payment_verified_at: string | null
          payment_verified_by: string | null
          quote_amount: number | null
          revision_note: string | null
          revisions_used: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          admin_notes?: string | null
          brief_data?: NonNullable<Json>
          client_email: string
          client_id: string
          client_name?: string
          client_payment_reference?: string | null
          created_at?: string
          currency?: string
          delivery_time?: string | null
          id?: string
          number_of_revisions?: number | null
          order_number?: string | null
          payment_instructions?: string | null
          payment_link?: string | null
          payment_status?: string
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          quote_amount?: number | null
          revision_note?: string | null
          revisions_used?: number
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          admin_notes?: string | null
          brief_data?: NonNullable<Json>
          client_email?: string
          client_id?: string
          client_name?: string
          client_payment_reference?: string | null
          created_at?: string
          currency?: string
          delivery_time?: string | null
          id?: string
          number_of_revisions?: number | null
          order_number?: string | null
          payment_instructions?: string | null
          payment_link?: string | null
          payment_status?: string
          payment_verified_at?: string | null
          payment_verified_by?: string | null
          quote_amount?: number | null
          revision_note?: string | null
          revisions_used?: number
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      deliverables: {
        Row: {
          brief_id: string
          content_type: string
          created_at: string
          id: string
          is_preview: boolean
          name: string
          notes: string
          size_bytes: number | null
          storage_path: string
          uploaded_by: string
          version: number
        }
        ComputedFields: never
        Insert: {
          brief_id: string
          content_type?: string
          created_at?: string
          id?: string
          is_preview?: boolean
          name: string
          notes?: string
          size_bytes?: number | null
          storage_path: string
          uploaded_by: string
          version?: number
        }
        Update: {
          brief_id?: string
          content_type?: string
          created_at?: string
          id?: string
          is_preview?: boolean
          name?: string
          notes?: string
          size_bytes?: number | null
          storage_path?: string
          uploaded_by?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "deliverables_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "briefs"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          admin_read_at: string | null
          attachments: NonNullable<Json>
          brief_id: string
          client_read_at: string | null
          content: string
          created_at: string
          id: string
          kind: string
          sender_id: string
          sender_name: string
          sender_role: string
        }
        ComputedFields: never
        Insert: {
          admin_read_at?: string | null
          attachments?: NonNullable<Json>
          brief_id: string
          client_read_at?: string | null
          content?: string
          created_at?: string
          id?: string
          kind?: string
          sender_id: string
          sender_name?: string
          sender_role: string
        }
        Update: {
          admin_read_at?: string | null
          attachments?: NonNullable<Json>
          brief_id?: string
          client_read_at?: string | null
          content?: string
          created_at?: string
          id?: string
          kind?: string
          sender_id?: string
          sender_name?: string
          sender_role?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "briefs"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          brief_id: string | null
          created_at: string
          id: string
          read_at: string | null
          recipient_id: string
          title: string
          type: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          brief_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id: string
          title: string
          type: string
        }
        Update: {
          body?: string
          brief_id?: string | null
          created_at?: string
          id?: string
          read_at?: string | null
          recipient_id?: string
          title?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "briefs"
            referencedColumns: ["id"]
          },
        ]
      }
      order_events: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: string
          brief_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          visible_to_client: boolean
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role: string
          brief_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          visible_to_client?: boolean
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: string
          brief_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          visible_to_client?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "order_events_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "briefs"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_proofs: {
        Row: {
          brief_id: string
          created_at: string
          id: string
          reference: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          storage_path: string
          submitted_by: string
        }
        ComputedFields: never
        Insert: {
          brief_id: string
          created_at?: string
          id?: string
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          storage_path: string
          submitted_by: string
        }
        Update: {
          brief_id?: string
          created_at?: string
          id?: string
          reference?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          storage_path?: string
          submitted_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_proofs_brief_id_fkey"
            columns: ["brief_id"]
            isOneToOne: false
            referencedRelation: "briefs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      client_request_revision: { Args: { p_brief_id: string; p_note: string }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_accept_delivery: { Args: { p_brief_id: string }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_add_reference_files: { Args: { p_brief_id: string; p_files: Json }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_update_brief_details: { Args: { p_brief_id: string; p_title: string; p_description: string; p_service_category: string; p_number_of_items: number; p_artwork_complexity: string; p_print_method: string; p_specs: string }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_archive_brief: { Args: { p_brief_id: string }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_submit_review: { Args: { p_brief_id: string; p_rating: number; p_headline: string; p_comment: string }; Returns: Database['public']['Tables']['briefs']['Row'] }
      client_log_order_event: { Args: { p_brief_id: string; p_action: string; p_details: Json }; Returns: Database['public']['Tables']['order_events']['Row'] }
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
