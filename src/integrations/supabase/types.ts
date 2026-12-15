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
  public: {
    Tables: {
      acquisition_leads: {
        Row: {
          active_listings: number
          agent_count: number
          broker_type: string
          brokerage_name: string
          categories: string[]
          channels: string
          consent_at: string | null
          country: string
          created_at: string
          current_platforms: string
          first_interaction: string
          id: string
          joining_reason: string
          landing_page: string | null
          last_interaction: string
          marketing_consent: boolean
          markets: string[]
          new_listings_monthly: number
          referring_url: string | null
          source: string
          status: string
          user_id: string
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          active_listings?: number
          agent_count?: number
          broker_type?: string
          brokerage_name?: string
          categories?: string[]
          channels?: string
          consent_at?: string | null
          country?: string
          created_at?: string
          current_platforms?: string
          first_interaction?: string
          id?: string
          joining_reason?: string
          landing_page?: string | null
          last_interaction?: string
          marketing_consent?: boolean
          markets?: string[]
          new_listings_monthly?: number
          referring_url?: string | null
          source?: string
          status?: string
          user_id: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          active_listings?: number
          agent_count?: number
          broker_type?: string
          brokerage_name?: string
          categories?: string[]
          channels?: string
          consent_at?: string | null
          country?: string
          created_at?: string
          current_platforms?: string
          first_interaction?: string
          id?: string
          joining_reason?: string
          landing_page?: string | null
          last_interaction?: string
          marketing_consent?: boolean
          markets?: string[]
          new_listings_monthly?: number
          referring_url?: string | null
          source?: string
          status?: string
          user_id?: string
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: []
      }
      ad_credits: {
        Row: {
          boosted_remaining: number
          legacy_unlimited: boolean
          private_remaining: number
          standard_remaining: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boosted_remaining?: number
          legacy_unlimited?: boolean
          private_remaining?: number
          standard_remaining?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          boosted_remaining?: number
          legacy_unlimited?: boolean
          private_remaining?: number
          standard_remaining?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_proposals: {
        Row: {
          amount_minor: number
          boosted_allowance: number
          country: string
          created_at: string
          currency: string
          id: string
          lead_id: string
          plan_code: string
          price_basis: string
          standard_allowance: number
          tax_inclusive_minor: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          boosted_allowance: number
          country: string
          created_at?: string
          currency: string
          id?: string
          lead_id: string
          plan_code: string
          price_basis?: string
          standard_allowance: number
          tax_inclusive_minor: number
          user_id: string
        }
        Update: {
          amount_minor?: number
          boosted_allowance?: number
          country?: string
          created_at?: string
          currency?: string
          id?: string
          lead_id?: string
          plan_code?: string
          price_basis?: string
          standard_allowance?: number
          tax_inclusive_minor?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_proposals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "acquisition_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          id?: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      broker_addons: {
        Row: {
          code: string
          created_at: string
          current_period_end: string | null
          id: string
          pending_provider_cancel: boolean
          status: string
          stripe_subscription_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          current_period_end?: string | null
          id?: string
          pending_provider_cancel?: boolean
          status: string
          stripe_subscription_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          current_period_end?: string | null
          id?: string
          pending_provider_cancel?: boolean
          status?: string
          stripe_subscription_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      brokerage_verifications: {
        Row: {
          created_at: string
          firm_name: string
          id: string
          linkedin_company_url: string
          linkedin_profile_url: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          firm_name: string
          id?: string
          linkedin_company_url: string
          linkedin_profile_url?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          created_at?: string
          firm_name?: string
          id?: string
          linkedin_company_url?: string
          linkedin_profile_url?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: []
      }
      buyer_criteria: {
        Row: {
          active: boolean
          buyer_type: string
          contact_email: string | null
          countries: string[]
          created_at: string
          id: string
          industries: string[]
          label: string
          locations: string[]
          max_price_cents: number | null
          min_ebitda_cents: number | null
          min_price_cents: number | null
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          buyer_type?: string
          contact_email?: string | null
          countries?: string[]
          created_at?: string
          id?: string
          industries?: string[]
          label?: string
          locations?: string[]
          max_price_cents?: number | null
          min_ebitda_cents?: number | null
          min_price_cents?: number | null
          notes?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          buyer_type?: string
          contact_email?: string | null
          countries?: string[]
          created_at?: string
          id?: string
          industries?: string[]
          label?: string
          locations?: string[]
          max_price_cents?: number | null
          min_ebitda_cents?: number | null
          min_price_cents?: number | null
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      data_room_documents: {
        Row: {
          created_at: string
          file_name: string
          id: string
          listing_id: string
          owner_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          id?: string
          listing_id: string
          owner_id: string
          storage_path: string
        }
        Update: {
          created_at?: string
          file_name?: string
          id?: string
          listing_id?: string
          owner_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_room_documents_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      data_room_nda_acceptances: {
        Row: {
          accepted_at: string
          id: string
          listing_id: string
          signer_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          id?: string
          listing_id: string
          signer_name: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          id?: string
          listing_id?: string
          signer_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_room_nda_acceptances_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      data_room_views: {
        Row: {
          document_id: string
          id: string
          viewed_at: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          id?: string
          viewed_at?: string
          viewer_id: string
        }
        Update: {
          document_id?: string
          id?: string
          viewed_at?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_room_views_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "data_room_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_assets: {
        Row: {
          content: string
          created_at: string
          id: string
          kind: string
          listing_id: string
          meta: NonNullable<Json>
          owner_id: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          kind: string
          listing_id: string
          meta?: NonNullable<Json>
          owner_id: string
          title?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          kind?: string
          listing_id?: string
          meta?: NonNullable<Json>
          owner_id?: string
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_assets_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_docs: {
        Row: {
          created_at: string
          enquiry_id: string
          id: string
          label: string
          path: string
          uploader_id: string
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          enquiry_id: string
          id?: string
          label: string
          path: string
          uploader_id: string
          viewed_at?: string | null
        }
        Update: {
          created_at?: string
          enquiry_id?: string
          id?: string
          label?: string
          path?: string
          uploader_id?: string
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_docs_enquiry_id_fkey"
            columns: ["enquiry_id"]
            isOneToOne: false
            referencedRelation: "enquiries"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_outreach: {
        Row: {
          body: string
          buyer_criteria_id: string | null
          buyer_user_id: string | null
          created_at: string
          id: string
          listing_id: string
          match_score: number
          owner_id: string
          status: string
          subject: string
        }
        ComputedFields: never
        Insert: {
          body: string
          buyer_criteria_id?: string | null
          buyer_user_id?: string | null
          created_at?: string
          id?: string
          listing_id: string
          match_score?: number
          owner_id: string
          status?: string
          subject: string
        }
        Update: {
          body?: string
          buyer_criteria_id?: string | null
          buyer_user_id?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          match_score?: number
          owner_id?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_outreach_buyer_criteria_id_fkey"
            columns: ["buyer_criteria_id"]
            isOneToOne: false
            referencedRelation: "buyer_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_outreach_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_pack_credits: {
        Row: {
          granted_at: string
          listing_id: string | null
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          listing_id?: string | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          granted_at?: string
          listing_id?: string | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_pack_credits_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_pack_entitlements: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          stripe_session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          stripe_session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          stripe_session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_pack_entitlements_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      deal_pack_generation_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: []
      }
      enquiries: {
        Row: {
          buyer_id: string | null
          created_at: string
          email: string
          id: string
          listing_id: string
          message: string
          name: string
          phone: string | null
          status: Database["public"]["Enums"]["enquiry_status"]
        }
        ComputedFields: never
        Insert: {
          buyer_id?: string | null
          created_at?: string
          email: string
          id?: string
          listing_id: string
          message: string
          name: string
          phone?: string | null
          status?: Database["public"]["Enums"]["enquiry_status"]
        }
        Update: {
          buyer_id?: string | null
          created_at?: string
          email?: string
          id?: string
          listing_id?: string
          message?: string
          name?: string
          phone?: string | null
          status?: Database["public"]["Enums"]["enquiry_status"]
        }
        Relationships: [
          {
            foreignKeyName: "enquiries_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      explee_funnel_events: {
        Row: {
          country: string | null
          created_at: string
          customer_type: string | null
          event_name: string
          id: string
          properties: NonNullable<Json>
          session_id: string
          source: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string | null
          created_at?: string
          customer_type?: string | null
          event_name: string
          id?: string
          properties?: NonNullable<Json>
          session_id: string
          source?: string
          user_id?: string | null
        }
        Update: {
          country?: string | null
          created_at?: string
          customer_type?: string | null
          event_name?: string
          id?: string
          properties?: NonNullable<Json>
          session_id?: string
          source?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "explee_funnel_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "explee_onboarding_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      explee_onboarding_sessions: {
        Row: {
          completed_at: string | null
          country: string
          created_at: string
          customer_type: string | null
          expires_at: string
          fulfilled_listing_id: string | null
          id: string
          last_seen_at: string
          payload: NonNullable<Json>
          revoked_at: string | null
          source: string
          status: string
          token_hash: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          country?: string
          created_at?: string
          customer_type?: string | null
          expires_at: string
          fulfilled_listing_id?: string | null
          id?: string
          last_seen_at?: string
          payload?: NonNullable<Json>
          revoked_at?: string | null
          source?: string
          status?: string
          token_hash: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          completed_at?: string | null
          country?: string
          created_at?: string
          customer_type?: string | null
          expires_at?: string
          fulfilled_listing_id?: string | null
          id?: string
          last_seen_at?: string
          payload?: NonNullable<Json>
          revoked_at?: string | null
          source?: string
          status?: string
          token_hash?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      firm_branding: {
        Row: {
          about: string | null
          accent_color: string | null
          address: string | null
          contact_email: string | null
          created_at: string
          disclaimer: string | null
          firm_name: string
          logo_url: string | null
          phone: string | null
          primary_color: string
          published: boolean
          slug: string
          tagline: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          accent_color?: string | null
          address?: string | null
          contact_email?: string | null
          created_at?: string
          disclaimer?: string | null
          firm_name: string
          logo_url?: string | null
          phone?: string | null
          primary_color?: string
          published?: boolean
          slug: string
          tagline?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          about?: string | null
          accent_color?: string | null
          address?: string | null
          contact_email?: string | null
          created_at?: string
          disclaimer?: string | null
          firm_name?: string
          logo_url?: string | null
          phone?: string | null
          primary_color?: string
          published?: boolean
          slug?: string
          tagline?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      firm_invites: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string
          id: string
          organisation_id: string
          token: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          expires_at: string
          id?: string
          organisation_id: string
          token: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string
          id?: string
          organisation_id?: string
          token?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "firm_invites_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      funnel_events: {
        Row: {
          anonymous_id: string | null
          country: string | null
          created_at: string
          event_name: string
          id: string
          path: string | null
          props: NonNullable<Json>
          referrer: string | null
          stripe_event_id: string | null
          user_id: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous_id?: string | null
          country?: string | null
          created_at?: string
          event_name: string
          id?: string
          path?: string | null
          props?: NonNullable<Json>
          referrer?: string | null
          stripe_event_id?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          anonymous_id?: string | null
          country?: string | null
          created_at?: string
          event_name?: string
          id?: string
          path?: string | null
          props?: NonNullable<Json>
          referrer?: string | null
          stripe_event_id?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: []
      }
      lead_events: {
        Row: {
          created_at: string
          details: NonNullable<Json>
          event_type: string
          id: string
          lead_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: NonNullable<Json>
          event_type: string
          id?: string
          lead_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          details?: NonNullable<Json>
          event_type?: string
          id?: string
          lead_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_events_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "acquisition_leads"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_confidential: {
        Row: {
          business_name: string | null
          details: string | null
          listing_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_name?: string | null
          details?: string | null
          listing_id: string
          updated_at?: string
        }
        Update: {
          business_name?: string | null
          details?: string | null
          listing_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_confidential_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: true
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_import_batches: {
        Row: {
          committed_at: string | null
          created_at: string
          file_name: string
          id: string
          listing_ids: string[]
          rows: NonNullable<Json>
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          committed_at?: string | null
          created_at?: string
          file_name: string
          id?: string
          listing_ids?: string[]
          rows: NonNullable<Json>
          status?: string
          user_id: string
        }
        Update: {
          committed_at?: string | null
          created_at?: string
          file_name?: string
          id?: string
          listing_ids?: string[]
          rows?: NonNullable<Json>
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      listing_url_import_attempts: {
        Row: {
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      listings: {
        Row: {
          boost_credit_consumed_at: string | null
          boosted: boolean
          country: string
          created_at: string
          description: string | null
          ebitda_cents: number | null
          employees: number | null
          entitlement_model: string
          established_year: number | null
          expires_at: string | null
          id: string
          image_url: string | null
          images: string[]
          industry: string
          is_confidential: boolean
          is_franchise: boolean
          location_city: string | null
          location_postcode: string | null
          location_state: string | null
          owner_id: string
          price_cents: number | null
          price_label: string | null
          revenue_cents: number | null
          slug: string
          source_url: string | null
          standard_credit_consumed_at: string | null
          status: Database["public"]["Enums"]["listing_status"]
          summary: string | null
          title: string
          updated_at: string
          vendor_report_token: string
          views: number
        }
        ComputedFields: never
        Insert: {
          boost_credit_consumed_at?: string | null
          boosted?: boolean
          country?: string
          created_at?: string
          description?: string | null
          ebitda_cents?: number | null
          employees?: number | null
          entitlement_model?: string
          established_year?: number | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          images?: string[]
          industry: string
          is_confidential?: boolean
          is_franchise?: boolean
          location_city?: string | null
          location_postcode?: string | null
          location_state?: string | null
          owner_id: string
          price_cents?: number | null
          price_label?: string | null
          revenue_cents?: number | null
          slug: string
          source_url?: string | null
          standard_credit_consumed_at?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          summary?: string | null
          title: string
          updated_at?: string
          vendor_report_token?: string
          views?: number
        }
        Update: {
          boost_credit_consumed_at?: string | null
          boosted?: boolean
          country?: string
          created_at?: string
          description?: string | null
          ebitda_cents?: number | null
          employees?: number | null
          entitlement_model?: string
          established_year?: number | null
          expires_at?: string | null
          id?: string
          image_url?: string | null
          images?: string[]
          industry?: string
          is_confidential?: boolean
          is_franchise?: boolean
          location_city?: string | null
          location_postcode?: string | null
          location_state?: string | null
          owner_id?: string
          price_cents?: number | null
          price_label?: string | null
          revenue_cents?: number | null
          slug?: string
          source_url?: string | null
          standard_credit_consumed_at?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          summary?: string | null
          title?: string
          updated_at?: string
          vendor_report_token?: string
          views?: number
        }
        Relationships: []
      }
      nda_requests: {
        Row: {
          buyer_id: string
          decided_at: string | null
          email: string
          funds_doc_path: string | null
          id: string
          listing_id: string
          message: string | null
          name: string
          signed_at: string
          status: Database["public"]["Enums"]["nda_status"]
        }
        ComputedFields: never
        Insert: {
          buyer_id: string
          decided_at?: string | null
          email: string
          funds_doc_path?: string | null
          id?: string
          listing_id: string
          message?: string | null
          name: string
          signed_at?: string
          status?: Database["public"]["Enums"]["nda_status"]
        }
        Update: {
          buyer_id?: string
          decided_at?: string | null
          email?: string
          funds_doc_path?: string | null
          id?: string
          listing_id?: string
          message?: string | null
          name?: string
          signed_at?: string
          status?: Database["public"]["Enums"]["nda_status"]
        }
        Relationships: [
          {
            foreignKeyName: "nda_requests_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          href: string | null
          id: string
          listing_id: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          listing_id?: string | null
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          href?: string | null
          id?: string
          listing_id?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_alerts_sent: {
        Row: {
          created_at: string
          entity_key: string
          event_type: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_key: string
          event_type: string
          id?: string
        }
        Update: {
          created_at?: string
          entity_key?: string
          event_type?: string
          id?: string
        }
        Relationships: []
      }
      organisation_members: {
        Row: {
          created_at: string
          organisation_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          organisation_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          organisation_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organisation_members_organisation_id_fkey"
            columns: ["organisation_id"]
            isOneToOne: false
            referencedRelation: "organisations"
            referencedColumns: ["id"]
          },
        ]
      }
      organisations: {
        Row: {
          country: string
          created_at: string
          id: string
          name: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          id?: string
          name: string
          owner_id: string
        }
        Update: {
          country?: string
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      payment_events: {
        Row: {
          amount_minor: number
          created_at: string
          currency: string
          event_id: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          currency: string
          event_id: string
          session_id: string
          user_id: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          currency?: string
          event_id?: string
          session_id?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          bio: string | null
          company_name: string | null
          country: string
          created_at: string
          full_name: string | null
          id: string
          logo_url: string | null
          phone: string | null
          updated_at: string
          user_id: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"]
          bio?: string | null
          company_name?: string | null
          country?: string
          created_at?: string
          full_name?: string | null
          id?: string
          logo_url?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          bio?: string | null
          company_name?: string | null
          country?: string
          created_at?: string
          full_name?: string | null
          id?: string
          logo_url?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      purchases: {
        Row: {
          amount_cents: number
          created_at: string
          currency: string | null
          fulfilled_listing_id: string | null
          id: string
          payment_intent_id: string | null
          plan_code: string
          status: string
          stripe_session_id: string | null
          type: Database["public"]["Enums"]["purchase_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          currency?: string | null
          fulfilled_listing_id?: string | null
          id?: string
          payment_intent_id?: string | null
          plan_code: string
          status?: string
          stripe_session_id?: string | null
          type: Database["public"]["Enums"]["purchase_type"]
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          currency?: string | null
          fulfilled_listing_id?: string | null
          id?: string
          payment_intent_id?: string | null
          plan_code?: string
          status?: string
          stripe_session_id?: string | null
          type?: Database["public"]["Enums"]["purchase_type"]
          user_id?: string
        }
        Relationships: []
      }
      saved_listings: {
        Row: {
          created_at: string
          listing_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_searches: {
        Row: {
          created_at: string
          email_alerts: boolean
          franchise: boolean | null
          id: string
          industry: string | null
          name: string
          price_max: number | null
          price_min: number | null
          q: string | null
          state: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_alerts?: boolean
          franchise?: boolean | null
          id?: string
          industry?: string | null
          name: string
          price_max?: number | null
          price_min?: number | null
          q?: string | null
          state?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          email_alerts?: boolean
          franchise?: boolean | null
          id?: string
          industry?: string | null
          name?: string
          price_max?: number | null
          price_min?: number | null
          q?: string | null
          state?: string | null
          user_id?: string
        }
        Relationships: []
      }
      seller_leads: {
        Row: {
          broker_id: string
          created_at: string
          email: string
          id: string
          industry: string
          name: string
          profit_minor: number
          range_high: number
          range_low: number
        }
        ComputedFields: never
        Insert: {
          broker_id: string
          created_at?: string
          email: string
          id?: string
          industry: string
          name: string
          profit_minor: number
          range_high: number
          range_low: number
        }
        Update: {
          broker_id?: string
          created_at?: string
          email?: string
          id?: string
          industry?: string
          name?: string
          profit_minor?: number
          range_high?: number
          range_low?: number
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          boosted_quota: number
          cancel_at_period_end: boolean
          created_at: string
          current_period_end: string | null
          entitlement_model: string
          id: string
          plan_code: string
          provider_event_created: number
          seat_limit: number
          standard_quota: number
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          used_boosted: number
          used_standard: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          boosted_quota?: number
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          entitlement_model?: string
          id?: string
          plan_code: string
          provider_event_created?: number
          seat_limit?: number
          standard_quota?: number
          status: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          used_boosted?: number
          used_standard?: number
          user_id: string
        }
        Update: {
          boosted_quota?: number
          cancel_at_period_end?: boolean
          created_at?: string
          current_period_end?: string | null
          entitlement_model?: string
          id?: string
          plan_code?: string
          provider_event_created?: number
          seat_limit?: number
          standard_quota?: number
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          used_boosted?: number
          used_standard?: number
          user_id?: string
        }
        Relationships: []
      }
      support_tickets: {
        Row: {
          context: string
          created_at: string
          id: string
          status: string
          subject: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          context: string
          created_at?: string
          id?: string
          status?: string
          subject: string
          user_id: string
        }
        Update: {
          context?: string
          created_at?: string
          id?: string
          status?: string
          subject?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      valuation_leads: {
        Row: {
          consent_at: string
          created_at: string
          email: string
          email_normalized: string
          id: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          consent_at?: string
          created_at?: string
          email: string
          email_normalized: string
          id?: string
          role: string
          updated_at?: string
        }
        Update: {
          consent_at?: string
          created_at?: string
          email?: string
          email_normalized?: string
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      valuation_rate_events: {
        Row: {
          created_at: string
          email_normalized: string
          id: number
          ip_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_normalized: string
          id?: never
          ip_hash: string
        }
        Update: {
          created_at?: string
          email_normalized?: string
          id?: never
          ip_hash?: string
        }
        Relationships: []
      }
      valuation_results: {
        Row: {
          country: string
          created_at: string
          currency: string
          earnings: number
          earnings_basis: string
          factors: NonNullable<Json>
          id: string
          industry: string
          lead_id: string
          multiple_high: number
          multiple_low: number
          reasoning: string
          revenue: number
          value_high: number
          value_low: number
          years_trading: number
        }
        ComputedFields: never
        Insert: {
          country: string
          created_at?: string
          currency: string
          earnings: number
          earnings_basis: string
          factors: NonNullable<Json>
          id?: string
          industry: string
          lead_id: string
          multiple_high: number
          multiple_low: number
          reasoning: string
          revenue: number
          value_high: number
          value_low: number
          years_trading: number
        }
        Update: {
          country?: string
          created_at?: string
          currency?: string
          earnings?: number
          earnings_basis?: string
          factors?: NonNullable<Json>
          id?: string
          industry?: string
          lead_id?: string
          multiple_high?: number
          multiple_low?: number
          reasoning?: string
          revenue?: number
          value_high?: number
          value_low?: number
          years_trading?: number
        }
        Relationships: [
          {
            foreignKeyName: "valuation_results_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "valuation_leads"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      funnel_daily_counts: {
        Row: {
          day: string | null
          event_name: string | null
          events: number | null
          people: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      funnel_step_conversion: {
        Row: {
          from_previous: number | null
          from_visit: number | null
          people: number | null
          step: string | null
          step_order: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      public_profiles: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"] | null
          bio: string | null
          company_name: string | null
          country: string | null
          created_at: string | null
          full_name: string | null
          logo_url: string | null
          updated_at: string | null
          user_id: string | null
          verified: boolean | null
          website: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          bio?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string | null
          full_name?: string | null
          logo_url?: string | null
          updated_at?: string | null
          user_id?: string | null
          verified?: never
          website?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"] | null
          bio?: string | null
          company_name?: string | null
          country?: string | null
          created_at?: string | null
          full_name?: string | null
          logo_url?: string | null
          updated_at?: string | null
          user_id?: string | null
          verified?: never
          website?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      apply_broker_product: { Args: { p_data: Json }; Returns: boolean }
      apply_commerce_event: { Args: { p_data: Json }; Returns: boolean }
      apply_listing_refund: {
        Args: { p_event_id: string; p_payment_intent: string }
        Returns: boolean
      }
      apply_subscription_snapshot: {
        Args: {
          p_cancel: boolean
          p_created: number
          p_event_id: string
          p_period_end: string
          p_plan_code: string
          p_status: string
          p_subscription_id: string
        }
        Returns: boolean
      }
      apply_verified_checkout:
        | {
            Args: {
              p_amount: number
              p_boosted: number
              p_currency: string
              p_customer_id?: string
              p_event_id: string
              p_kind: string
              p_period_end?: string
              p_plan_code: string
              p_session_id: string
              p_standard: number
              p_subscription_id?: string
              p_user_id: string
            }
            Returns: boolean
          }
        | {
            Args: {
              p_amount: number
              p_boosted: number
              p_currency: string
              p_customer_id: string
              p_event_id: string
              p_explee_session_id: string
              p_kind: string
              p_period_end: string
              p_plan_code: string
              p_session_id: string
              p_standard: number
              p_subscription_id: string
              p_user_id: string
            }
            Returns: boolean
          }
      broker_addon_is_active: {
        Args: { p_code: string; p_user_id: string }
        Returns: boolean
      }
      broker_entitlements: { Args: Record<PropertyKey, never>; Returns: Json }
      broker_plan_is_active: { Args: { p_user_id: string }; Returns: boolean }
      confirm_listing_import: {
        Args: { p_batch_id: string }
        Returns: string[]
      }
      consume_free_deal_pack_credit: {
        Args: { p_listing_id: string }
        Returns: Json
      }
      consume_listing_url_import: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      create_firm_invite: { Args: Record<PropertyKey, never>; Returns: string }
      create_listing_draft: { Args: { p_listing: Json }; Returns: string }
      create_listing_with_credit:
        | {
            Args: {
              p_boosted: boolean
              p_description: string
              p_image_url: string
              p_industry: string
              p_is_franchise: boolean
              p_location_city: string
              p_location_state: string
              p_price_cents: number
              p_price_label: string
              p_slug: string
              p_summary: string
              p_title: string
            }
            Returns: string
          }
        | {
            Args: {
              p_boosted: boolean
              p_description: string
              p_image_url: string
              p_images?: string[]
              p_industry: string
              p_is_franchise: boolean
              p_location_city: string
              p_location_state: string
              p_price_cents: number
              p_price_label: string
              p_slug: string
              p_summary: string
              p_title: string
            }
            Returns: string
          }
        | {
            Args: {
              p_boosted: boolean
              p_confidential_business_name: string
              p_confidential_details: string
              p_country: string
              p_description: string
              p_ebitda_cents: number
              p_employees: number
              p_established_year: number
              p_image_url: string
              p_images: string[]
              p_industry: string
              p_is_confidential: boolean
              p_is_franchise: boolean
              p_location_city: string
              p_location_state: string
              p_price_cents: number
              p_price_label: string
              p_revenue_cents: number
              p_slug: string
              p_summary: string
              p_title: string
            }
            Returns: string
          }
      create_own_brokerage: {
        Args: { p_country: string; p_name: string }
        Returns: string
      }
      end_broker_addons: { Args: { p_user_id: string }; Returns: Json }
      firm_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_name: string
          full_name: string
          member_role: string
          member_user_id: string
        }[]
      }
      fulfil_paid_explee_listing: {
        Args: { p_session_id: string }
        Returns: string
      }
      get_admin_revenue: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount_minor: number
          currency: string
          purchase_count: number
        }[]
      }
      get_buyer_demand: {
        Args: { p_industry?: string; p_state?: string }
        Returns: Json
      }
      get_commerce_capacity: { Args: Record<PropertyKey, never>; Returns: Json }
      get_market_comps: { Args: Record<PropertyKey, never>; Returns: Json }
      get_vendor_report: { Args: { p_token: string }; Returns: Json }
      has_deal_pack: { Args: { p_listing_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_listing_views: { Args: { p_slug: string }; Returns: undefined }
      join_firm: { Args: { p_token: string }; Returns: string }
      link_explee_session: {
        Args: {
          p_expected_customer_type: string
          p_token_hash: string
          p_user_id: string
        }
        Returns: string
      }
      mark_addon_provider_cancelled: {
        Args: { p_subscription_id: string }
        Returns: boolean
      }
      mark_deal_doc_viewed: { Args: { p_doc: string }; Returns: undefined }
      match_buyers_for_listing: {
        Args: { _listing_id: string }
        Returns: {
          buyer_type: string
          buyer_user_id: string
          countries: string[]
          criteria_id: string
          industries: string[]
          label: string
          max_price_cents: number
          min_price_cents: number
          notes: string
          score: number
        }[]
      }
      mutate_explee_session: {
        Args: {
          p_event_name: string
          p_expected_customer_type: string
          p_payload: Json
          p_properties?: Json
          p_token_hash: string
        }
        Returns: string
      }
      my_deal_pack_credit: { Args: Record<PropertyKey, never>; Returns: Json }
      publish_explee_private_listing: {
        Args: { p_slug: string; p_token_hash: string }
        Returns: string
      }
      remove_firm_member: { Args: { p_user_id: string }; Returns: boolean }
      reserve_deal_pack_generation: {
        Args: { p_kind: string; p_listing_id: string }
        Returns: boolean
      }
      select_explee_customer_type: {
        Args: { p_customer_type: string; p_token_hash: string }
        Returns: string
      }
      set_listing_boost: {
        Args: { p_boosted: boolean; p_listing_id: string }
        Returns: string
      }
      set_listing_confidentiality: {
        Args: {
          p_business_name: string
          p_details: string
          p_is_confidential: boolean
          p_listing_id: string
        }
        Returns: string
      }
      set_listing_publication: {
        Args: { p_listing_id: string; p_publish: boolean }
        Returns: string
      }
      shares_a_firm: { Args: { _other: string }; Returns: boolean }
      slot_subscription_owner: { Args: { p_user: string }; Returns: string }
      sync_broker_addon: {
        Args: {
          p_code: string
          p_period_end: string
          p_status: string
          p_subscription_id: string
          p_user_id: string
        }
        Returns: boolean
      }
      user_organisation_ids: { Args: { _user_id: string }; Returns: string[] }
    }
    Enums: {
      account_type: "buyer" | "private_seller" | "broker"
      app_role: "admin" | "user"
      enquiry_status: "new" | "read" | "replied" | "archived"
      listing_status: "draft" | "active" | "expired" | "sold"
      nda_status: "pending" | "approved" | "declined"
      purchase_type: "ad_pack" | "subscription"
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
    Enums: {
      account_type: ["buyer", "private_seller", "broker"],
      app_role: ["admin", "user"],
      enquiry_status: ["new", "read", "replied", "archived"],
      listing_status: ["draft", "active", "expired", "sold"],
      nda_status: ["pending", "approved", "declined"],
      purchase_type: ["ad_pack", "subscription"],
    },
  },
} as const
