export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      access_request: {
        Row: {
          admin_id: string | null
          answered_at: string | null
          created_at: string
          ended_at: string | null
          expires_at: string | null
          id: string
          inquiry_id: string
          partner_notified_at: string | null
          raw_amount: boolean
          reason: string | null
          scope: string[]
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          answered_at?: string | null
          created_at?: string
          ended_at?: string | null
          expires_at?: string | null
          id?: string
          inquiry_id: string
          partner_notified_at?: string | null
          raw_amount?: boolean
          reason?: string | null
          scope: string[]
          status?: string
          user_id: string
        }
        Update: {
          admin_id?: string | null
          answered_at?: string | null
          created_at?: string
          ended_at?: string | null
          expires_at?: string | null
          id?: string
          inquiry_id?: string
          partner_notified_at?: string | null
          raw_amount?: boolean
          reason?: string | null
          scope?: string[]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_request_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiry"
            referencedColumns: ["id"]
          },
        ]
      }
      account: {
        Row: {
          asset_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          is_existing: boolean
          name: string
          owner_user_id: string | null
          role: Database["public"]["Enums"]["account_role"]
          sort: number
          space_id: string
          start_balance: number | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_existing?: boolean
          name: string
          owner_user_id?: string | null
          role: Database["public"]["Enums"]["account_role"]
          sort?: number
          space_id: string
          start_balance?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          asset_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          is_existing?: boolean
          name?: string
          owner_user_id?: string | null
          role?: Database["public"]["Enums"]["account_role"]
          sort?: number
          space_id?: string
          start_balance?: number | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "account_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "asset"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_approval: {
        Row: {
          decided_at: string | null
          decided_by: string | null
          id: string
          kind: string
          payload: NonNullable<Json>
          requested_at: string
          requested_by: string
          status: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind: string
          payload: NonNullable<Json>
          requested_at?: string
          requested_by: string
          status?: string
          summary: string
        }
        Update: {
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          requested_at?: string
          requested_by?: string
          status?: string
          summary?: string
        }
        Relationships: []
      }
      admin_audit: {
        Row: {
          action: string
          admin_email: string | null
          admin_id: string | null
          approver: string | null
          at: string
          detail: NonNullable<Json>
          id: number
          ip: string | null
          reason: string | null
          screen: string
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_email?: string | null
          admin_id?: string | null
          approver?: string | null
          at?: string
          detail?: NonNullable<Json>
          id?: never
          ip?: string | null
          reason?: string | null
          screen: string
          target?: string | null
        }
        Update: {
          action?: string
          admin_email?: string | null
          admin_id?: string | null
          approver?: string | null
          at?: string
          detail?: NonNullable<Json>
          id?: never
          ip?: string | null
          reason?: string | null
          screen?: string
          target?: string | null
        }
        Relationships: []
      }
      admin_email_exception: {
        Row: {
          created_at: string
          email: string
          note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          note?: string
        }
        Update: {
          created_at?: string
          email?: string
          note?: string
        }
        Relationships: []
      }
      admin_review: {
        Row: {
          at: string
          by_id: string | null
          id: number
          note: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          by_id?: string | null
          id?: never
          note: string
        }
        Update: {
          at?: string
          by_id?: string | null
          id?: never
          note?: string
        }
        Relationships: []
      }
      admin_user: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          id: string | null
          last_seen_at: string | null
          locked: boolean
          name: string
          roles: Database["public"]["Enums"]["admin_role"][]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          id?: string | null
          last_seen_at?: string | null
          locked?: boolean
          name: string
          roles: Database["public"]["Enums"]["admin_role"][]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          id?: string | null
          last_seen_at?: string | null
          locked?: boolean
          name?: string
          roles?: Database["public"]["Enums"]["admin_role"][]
        }
        Relationships: []
      }
      app_config: {
        Row: {
          created_at: string
          flags: NonNullable<Json>
          id: number
          kill_switches: NonNullable<Json>
          latest_version_desktop: string
          maintenance_ends_at: string | null
          maintenance_message: string | null
          maintenance_starts_at: string | null
          min_version_android: string
          min_version_desktop: string
          min_version_ios: string
          min_version_web: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          flags?: NonNullable<Json>
          id?: number
          kill_switches?: NonNullable<Json>
          latest_version_desktop?: string
          maintenance_ends_at?: string | null
          maintenance_message?: string | null
          maintenance_starts_at?: string | null
          min_version_android?: string
          min_version_desktop?: string
          min_version_ios?: string
          min_version_web?: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          flags?: NonNullable<Json>
          id?: number
          kill_switches?: NonNullable<Json>
          latest_version_desktop?: string
          maintenance_ends_at?: string | null
          maintenance_message?: string | null
          maintenance_starts_at?: string | null
          min_version_android?: string
          min_version_desktop?: string
          min_version_ios?: string
          min_version_web?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      app_device: {
        Row: {
          app_version: string
          install_id: string
          last_seen_at: string
          platform: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version: string
          install_id: string
          last_seen_at?: string
          platform: string
          user_id: string
        }
        Update: {
          app_version?: string
          install_id?: string
          last_seen_at?: string
          platform?: string
          user_id?: string
        }
        Relationships: []
      }
      app_user: {
        Row: {
          adult_confirmed_at: string | null
          allowance: number | null
          analytics_off: boolean
          app_seen_at: string | null
          asset_share_default: Database["public"]["Enums"]["asset_visibility"] | null
          avatar_path: string | null
          avatar_social_checked_at: string | null
          avatar_updated_at: string | null
          birth_day: number | null
          birth_month: number | null
          birth_year: number | null
          card_main: boolean | null
          created_at: string
          default_visibility: Database["public"]["Enums"]["asset_visibility"]
          deletion_requested_at: string | null
          employment: Database["public"]["Enums"]["employment"] | null
          id: string
          income_variable: boolean
          invest_answer: Database["public"]["Enums"]["invest_answer"] | null
          invest_answered_at: string | null
          is_internal_tester: boolean
          last_reconciled_at: string | null
          monthly_income: number | null
          nickname: string | null
          noti_prefs: NonNullable<Json>
          notify_email: string
          notify_email_source: Database["public"]["Enums"]["email_source"]
          onboarding_done_at: string | null
          onboarding_step: string | null
          other_income: number
          payday: number | null
          payday_last: boolean
          payday_none: boolean
          plan_share: Database["public"]["Enums"]["plan_share"]
          provider: Database["public"]["Enums"]["auth_provider"]
          push_kinds: NonNullable<Json>
          quiet_end: number
          quiet_start: number
          rank_badge_home: boolean
          rank_consent: boolean
          rank_month: string | null
          rank_net: number | null
          rank_pct: number | null
          send_intent_space: string | null
          side: Database["public"]["Enums"]["couple_side"] | null
          space_id: string | null
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
          version: number
          widget_goal_id: string | null
        }
        ComputedFields: never
        Insert: {
          adult_confirmed_at?: string | null
          allowance?: number | null
          analytics_off?: boolean
          app_seen_at?: string | null
          asset_share_default?: Database["public"]["Enums"]["asset_visibility"] | null
          avatar_path?: string | null
          avatar_social_checked_at?: string | null
          avatar_updated_at?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          card_main?: boolean | null
          created_at?: string
          default_visibility?: Database["public"]["Enums"]["asset_visibility"]
          deletion_requested_at?: string | null
          employment?: Database["public"]["Enums"]["employment"] | null
          id: string
          income_variable?: boolean
          invest_answer?: Database["public"]["Enums"]["invest_answer"] | null
          invest_answered_at?: string | null
          is_internal_tester?: boolean
          last_reconciled_at?: string | null
          monthly_income?: number | null
          nickname?: string | null
          noti_prefs?: NonNullable<Json>
          notify_email: string
          notify_email_source: Database["public"]["Enums"]["email_source"]
          onboarding_done_at?: string | null
          onboarding_step?: string | null
          other_income?: number
          payday?: number | null
          payday_last?: boolean
          payday_none?: boolean
          plan_share?: Database["public"]["Enums"]["plan_share"]
          provider: Database["public"]["Enums"]["auth_provider"]
          push_kinds?: NonNullable<Json>
          quiet_end?: number
          quiet_start?: number
          rank_badge_home?: boolean
          rank_consent?: boolean
          rank_month?: string | null
          rank_net?: number | null
          rank_pct?: number | null
          send_intent_space?: string | null
          side?: Database["public"]["Enums"]["couple_side"] | null
          space_id?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          version?: number
          widget_goal_id?: string | null
        }
        Update: {
          adult_confirmed_at?: string | null
          allowance?: number | null
          analytics_off?: boolean
          app_seen_at?: string | null
          asset_share_default?: Database["public"]["Enums"]["asset_visibility"] | null
          avatar_path?: string | null
          avatar_social_checked_at?: string | null
          avatar_updated_at?: string | null
          birth_day?: number | null
          birth_month?: number | null
          birth_year?: number | null
          card_main?: boolean | null
          created_at?: string
          default_visibility?: Database["public"]["Enums"]["asset_visibility"]
          deletion_requested_at?: string | null
          employment?: Database["public"]["Enums"]["employment"] | null
          id?: string
          income_variable?: boolean
          invest_answer?: Database["public"]["Enums"]["invest_answer"] | null
          invest_answered_at?: string | null
          is_internal_tester?: boolean
          last_reconciled_at?: string | null
          monthly_income?: number | null
          nickname?: string | null
          noti_prefs?: NonNullable<Json>
          notify_email?: string
          notify_email_source?: Database["public"]["Enums"]["email_source"]
          onboarding_done_at?: string | null
          onboarding_step?: string | null
          other_income?: number
          payday?: number | null
          payday_last?: boolean
          payday_none?: boolean
          plan_share?: Database["public"]["Enums"]["plan_share"]
          provider?: Database["public"]["Enums"]["auth_provider"]
          push_kinds?: NonNullable<Json>
          quiet_end?: number
          quiet_start?: number
          rank_badge_home?: boolean
          rank_consent?: boolean
          rank_month?: string | null
          rank_net?: number | null
          rank_pct?: number | null
          send_intent_space?: string | null
          side?: Database["public"]["Enums"]["couple_side"] | null
          space_id?: string | null
          status?: Database["public"]["Enums"]["account_status"]
          updated_at?: string
          version?: number
          widget_goal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_user_send_intent_space_fkey"
            columns: ["send_intent_space"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_user_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "app_user_widget_goal_id_fkey"
            columns: ["widget_goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
        ]
      }
      asset: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          estimated: boolean
          goal_id: string | null
          grp: string
          id: string
          interest_rate: number | null
          kind: string
          maturity_date: string | null
          monthly_payment: number | null
          name: string
          owner: Database["public"]["Enums"]["asset_owner"]
          owner_user_id: string | null
          paid_count: number | null
          pay_from: string | null
          principal: number | null
          quick: boolean
          rate_estimated: boolean
          realized_gain: number | null
          share_pending: boolean
          side: Database["public"]["Enums"]["asset_side"]
          sold_at: string | null
          space_id: string
          status: Database["public"]["Enums"]["asset_status"]
          updated_at: string
          updated_by: string | null
          version: number
          visibility: Database["public"]["Enums"]["asset_visibility"]
          asset_editable: boolean | null
          asset_insertable: boolean | null
          asset_visible: boolean | null
        }
        ComputedFields: "asset_editable" | "asset_insertable" | "asset_visible"
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          estimated?: boolean
          goal_id?: string | null
          grp: string
          id?: string
          interest_rate?: number | null
          kind: string
          maturity_date?: string | null
          monthly_payment?: number | null
          name: string
          owner: Database["public"]["Enums"]["asset_owner"]
          owner_user_id?: string | null
          paid_count?: number | null
          pay_from?: string | null
          principal?: number | null
          quick?: boolean
          rate_estimated?: boolean
          realized_gain?: number | null
          share_pending?: boolean
          side: Database["public"]["Enums"]["asset_side"]
          sold_at?: string | null
          space_id: string
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
          updated_by?: string | null
          version?: number
          visibility?: Database["public"]["Enums"]["asset_visibility"]
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          estimated?: boolean
          goal_id?: string | null
          grp?: string
          id?: string
          interest_rate?: number | null
          kind?: string
          maturity_date?: string | null
          monthly_payment?: number | null
          name?: string
          owner?: Database["public"]["Enums"]["asset_owner"]
          owner_user_id?: string | null
          paid_count?: number | null
          pay_from?: string | null
          principal?: number | null
          quick?: boolean
          rate_estimated?: boolean
          realized_gain?: number | null
          share_pending?: boolean
          side?: Database["public"]["Enums"]["asset_side"]
          sold_at?: string | null
          space_id?: string
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
          updated_by?: string | null
          version?: number
          visibility?: Database["public"]["Enums"]["asset_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "asset_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_history: {
        Row: {
          amount: number
          asset_id: string
          id: number
          principal: number | null
          recorded_at: string
          recorded_by: string | null
          source: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          asset_id: string
          id?: never
          principal?: number | null
          recorded_at?: string
          recorded_by?: string | null
          source?: string
          space_id: string
        }
        Update: {
          amount?: number
          asset_id?: string
          id?: never
          principal?: number | null
          recorded_at?: string
          recorded_by?: string | null
          source?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_history_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "asset"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_history_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_kind_name: {
        Row: {
          added: boolean
          base: string
          created_at: string
          grp: string
          hidden: boolean
          id: string
          name: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          added: boolean
          base: string
          created_at?: string
          grp: string
          hidden?: boolean
          id?: string
          name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          added?: boolean
          base?: string
          created_at?: string
          grp?: string
          hidden?: boolean
          id?: string
          name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      care_day: {
        Row: {
          alerts: number[]
          art_key: string | null
          auto: string | null
          auto_moves: boolean
          budget: number
          carer: Database["public"]["Enums"]["care_carer"]
          category: Database["public"]["Enums"]["care_category"]
          created_at: string
          created_by: string | null
          date_rule: Database["public"]["Enums"]["care_date_rule"]
          day: number | null
          deleted_at: string | null
          deleted_by: string | null
          id: string
          kind: string
          leap: boolean
          member_id: string | null
          memo: string | null
          month: number | null
          name: string
          once_on: string | null
          secret: boolean
          side: Database["public"]["Enums"]["couple_side"] | null
          space_id: string
          status: Database["public"]["Enums"]["care_status"]
          status_on: string | null
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          alerts?: number[]
          art_key?: string | null
          auto?: string | null
          auto_moves?: boolean
          budget?: number
          carer?: Database["public"]["Enums"]["care_carer"]
          category: Database["public"]["Enums"]["care_category"]
          created_at?: string
          created_by?: string | null
          date_rule: Database["public"]["Enums"]["care_date_rule"]
          day?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          kind: string
          leap?: boolean
          member_id?: string | null
          memo?: string | null
          month?: number | null
          name: string
          once_on?: string | null
          secret?: boolean
          side?: Database["public"]["Enums"]["couple_side"] | null
          space_id: string
          status?: Database["public"]["Enums"]["care_status"]
          status_on?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          alerts?: number[]
          art_key?: string | null
          auto?: string | null
          auto_moves?: boolean
          budget?: number
          carer?: Database["public"]["Enums"]["care_carer"]
          category?: Database["public"]["Enums"]["care_category"]
          created_at?: string
          created_by?: string | null
          date_rule?: Database["public"]["Enums"]["care_date_rule"]
          day?: number | null
          deleted_at?: string | null
          deleted_by?: string | null
          id?: string
          kind?: string
          leap?: boolean
          member_id?: string | null
          memo?: string | null
          month?: number | null
          name?: string
          once_on?: string | null
          secret?: boolean
          side?: Database["public"]["Enums"]["couple_side"] | null
          space_id?: string
          status?: Database["public"]["Enums"]["care_status"]
          status_on?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "care_day_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      care_record: {
        Row: {
          amount: number
          care_day_id: string
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          gift_name: string | null
          gifts: string[]
          id: string
          member_id: string | null
          memo: string | null
          occurs_on: string
          paid_from: Database["public"]["Enums"]["paid_from"]
          space_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          amount: number
          care_day_id: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          gift_name?: string | null
          gifts?: string[]
          id?: string
          member_id?: string | null
          memo?: string | null
          occurs_on: string
          paid_from: Database["public"]["Enums"]["paid_from"]
          space_id: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          amount?: number
          care_day_id?: string
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          gift_name?: string | null
          gifts?: string[]
          id?: string
          member_id?: string | null
          memo?: string | null
          occurs_on?: string
          paid_from?: Database["public"]["Enums"]["paid_from"]
          space_id?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "care_record_care_day_id_fkey"
            columns: ["care_day_id"]
            isOneToOne: false
            referencedRelation: "care_day"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "care_record_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_done: {
        Row: {
          done_at: string
          done_by: string | null
          key: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          done_at?: string
          done_by?: string | null
          key: string
          space_id: string
        }
        Update: {
          done_at?: string
          done_by?: string | null
          key?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_done_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      consent: {
        Row: {
          agreed: boolean
          created_at: string
          id: number
          kind: Database["public"]["Enums"]["consent_kind"]
          source: Database["public"]["Enums"]["consent_source"]
          terms_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agreed: boolean
          created_at?: string
          id?: never
          kind: Database["public"]["Enums"]["consent_kind"]
          source: Database["public"]["Enums"]["consent_source"]
          terms_version: string
          user_id: string
        }
        Update: {
          agreed?: boolean
          created_at?: string
          id?: never
          kind?: Database["public"]["Enums"]["consent_kind"]
          source?: Database["public"]["Enums"]["consent_source"]
          terms_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_user"
            referencedColumns: ["id"]
          },
        ]
      }
      content_version: {
        Row: {
          checked_on: string
          created_at: string
          created_by: string | null
          effective_on: string
          id: string
          key: string
          kind: string
          note: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          checked_on: string
          created_at?: string
          created_by?: string | null
          effective_on: string
          id?: string
          key: string
          kind: string
          note?: string | null
          version: string
        }
        Update: {
          checked_on?: string
          created_at?: string
          created_by?: string | null
          effective_on?: string
          id?: string
          key?: string
          kind?: string
          note?: string | null
          version?: string
        }
        Relationships: []
      }
      couple_space: {
        Row: {
          account_mode: Database["public"]["Enums"]["account_mode"] | null
          account_mode_next: Database["public"]["Enums"]["account_mode"] | null
          base_day: number | null
          base_day_last: boolean
          child_plan: Database["public"]["Enums"]["child_plan"] | null
          couple_state: Database["public"]["Enums"]["couple_state"]
          created_at: string
          created_by: string | null
          dating_start_date: string | null
          deleted_at: string | null
          deleted_by: string | null
          family_support: number | null
          family_support_answer: string | null
          family_support_estimated: boolean
          fixed_total: number | null
          fixed_total_estimated: boolean
          holiday_shift: boolean
          housing: Database["public"]["Enums"]["housing"] | null
          id: string
          joint_cycle_day: number | null
          living_budget: number | null
          living_budget_estimated: boolean
          living_check: boolean
          loan_repayment: number | null
          manager_pending_partner: boolean
          manager_user_id: string | null
          marriage_status: Database["public"]["Enums"]["marriage_status"] | null
          newlywed_home: Database["public"]["Enums"]["newlywed_home"] | null
          newlywed_home_month: string | null
          partner_income: number | null
          partner_income_estimated: boolean
          partner_income_unknown: boolean
          partner_nickname: string | null
          prep_money_mode: Database["public"]["Enums"]["prep_money_mode"] | null
          salary_mode: Database["public"]["Enums"]["salary_mode"]
          shared_living: boolean | null
          shared_saving: boolean | null
          split_deferred: boolean
          split_mode: Database["public"]["Enums"]["split_mode"] | null
          split_ratio: number | null
          unlinked_from: string | null
          updated_at: string
          updated_by: string | null
          version: number
          wedding_budget: number | null
          wedding_budget_estimated: boolean
          wedding_date: string | null
          wedding_date_estimated: boolean
          wedding_month: string | null
          wedding_saved: number | null
        }
        ComputedFields: never
        Insert: {
          account_mode?: Database["public"]["Enums"]["account_mode"] | null
          account_mode_next?: Database["public"]["Enums"]["account_mode"] | null
          base_day?: number | null
          base_day_last?: boolean
          child_plan?: Database["public"]["Enums"]["child_plan"] | null
          couple_state?: Database["public"]["Enums"]["couple_state"]
          created_at?: string
          created_by?: string | null
          dating_start_date?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          family_support?: number | null
          family_support_answer?: string | null
          family_support_estimated?: boolean
          fixed_total?: number | null
          fixed_total_estimated?: boolean
          holiday_shift?: boolean
          housing?: Database["public"]["Enums"]["housing"] | null
          id?: string
          joint_cycle_day?: number | null
          living_budget?: number | null
          living_budget_estimated?: boolean
          living_check?: boolean
          loan_repayment?: number | null
          manager_pending_partner?: boolean
          manager_user_id?: string | null
          marriage_status?: Database["public"]["Enums"]["marriage_status"] | null
          newlywed_home?: Database["public"]["Enums"]["newlywed_home"] | null
          newlywed_home_month?: string | null
          partner_income?: number | null
          partner_income_estimated?: boolean
          partner_income_unknown?: boolean
          partner_nickname?: string | null
          prep_money_mode?: Database["public"]["Enums"]["prep_money_mode"] | null
          salary_mode?: Database["public"]["Enums"]["salary_mode"]
          shared_living?: boolean | null
          shared_saving?: boolean | null
          split_deferred?: boolean
          split_mode?: Database["public"]["Enums"]["split_mode"] | null
          split_ratio?: number | null
          unlinked_from?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          wedding_budget?: number | null
          wedding_budget_estimated?: boolean
          wedding_date?: string | null
          wedding_date_estimated?: boolean
          wedding_month?: string | null
          wedding_saved?: number | null
        }
        Update: {
          account_mode?: Database["public"]["Enums"]["account_mode"] | null
          account_mode_next?: Database["public"]["Enums"]["account_mode"] | null
          base_day?: number | null
          base_day_last?: boolean
          child_plan?: Database["public"]["Enums"]["child_plan"] | null
          couple_state?: Database["public"]["Enums"]["couple_state"]
          created_at?: string
          created_by?: string | null
          dating_start_date?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          family_support?: number | null
          family_support_answer?: string | null
          family_support_estimated?: boolean
          fixed_total?: number | null
          fixed_total_estimated?: boolean
          holiday_shift?: boolean
          housing?: Database["public"]["Enums"]["housing"] | null
          id?: string
          joint_cycle_day?: number | null
          living_budget?: number | null
          living_budget_estimated?: boolean
          living_check?: boolean
          loan_repayment?: number | null
          manager_pending_partner?: boolean
          manager_user_id?: string | null
          marriage_status?: Database["public"]["Enums"]["marriage_status"] | null
          newlywed_home?: Database["public"]["Enums"]["newlywed_home"] | null
          newlywed_home_month?: string | null
          partner_income?: number | null
          partner_income_estimated?: boolean
          partner_income_unknown?: boolean
          partner_nickname?: string | null
          prep_money_mode?: Database["public"]["Enums"]["prep_money_mode"] | null
          salary_mode?: Database["public"]["Enums"]["salary_mode"]
          shared_living?: boolean | null
          shared_saving?: boolean | null
          split_deferred?: boolean
          split_mode?: Database["public"]["Enums"]["split_mode"] | null
          split_ratio?: number | null
          unlinked_from?: string | null
          updated_at?: string
          updated_by?: string | null
          version?: number
          wedding_budget?: number | null
          wedding_budget_estimated?: boolean
          wedding_date?: string | null
          wedding_date_estimated?: boolean
          wedding_month?: string | null
          wedding_saved?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "couple_space_unlinked_from_fkey"
            columns: ["unlinked_from"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      couple_unlink: {
        Row: {
          cancelled_at: string | null
          confirmed_at: string | null
          counter: Json | null
          counter_at: string | null
          deadline: string
          final_plan: Json | null
          how: string | null
          id: string
          partner_id: string | null
          plan: NonNullable<Json>
          ratio: number
          reconnect_answer: string | null
          reconnect_at: string | null
          reconnect_by: string | null
          reconnect_until: string | null
          reconnected_at: string | null
          requested_at: string
          requested_by: string
          space_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          confirmed_at?: string | null
          counter?: Json | null
          counter_at?: string | null
          deadline: string
          final_plan?: Json | null
          how?: string | null
          id?: string
          partner_id?: string | null
          plan: NonNullable<Json>
          ratio: number
          reconnect_answer?: string | null
          reconnect_at?: string | null
          reconnect_by?: string | null
          reconnect_until?: string | null
          reconnected_at?: string | null
          requested_at?: string
          requested_by: string
          space_id: string
          status?: string
        }
        Update: {
          cancelled_at?: string | null
          confirmed_at?: string | null
          counter?: Json | null
          counter_at?: string | null
          deadline?: string
          final_plan?: Json | null
          how?: string | null
          id?: string
          partner_id?: string | null
          plan?: NonNullable<Json>
          ratio?: number
          reconnect_answer?: string | null
          reconnect_at?: string | null
          reconnect_by?: string | null
          reconnect_until?: string | null
          reconnected_at?: string | null
          requested_at?: string
          requested_by?: string
          space_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "couple_unlink_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "app_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "couple_unlink_reconnect_by_fkey"
            columns: ["reconnect_by"]
            isOneToOne: false
            referencedRelation: "app_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "couple_unlink_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "app_user"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "couple_unlink_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_expense: {
        Row: {
          burden: Database["public"]["Enums"]["expense_burden"]
          created_at: string
          created_by: string | null
          deleted_at: string | null
          deleted_by: string | null
          group_key: string
          id: string
          monthly_amount: number | null
          name: string
          sort: number
          space_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          burden?: Database["public"]["Enums"]["expense_burden"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          group_key: string
          id?: string
          monthly_amount?: number | null
          name: string
          sort?: number
          space_id: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          burden?: Database["public"]["Enums"]["expense_burden"]
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          group_key?: string
          id?: string
          monthly_amount?: number | null
          name?: string
          sort?: number
          space_id?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fixed_expense_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      goal: {
        Row: {
          achieved_at: string | null
          achieved_seen: string[]
          after_marriage: boolean
          amount_estimated: boolean
          bundle_id: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          deadline: string | null
          deadline_estimated: boolean
          deleted_at: string | null
          deleted_by: string | null
          details: NonNullable<Json>
          freed_lines: NonNullable<Json>
          id: string
          kind: Database["public"]["Enums"]["goal_kind"]
          name: string
          other_held: number
          owner: Database["public"]["Enums"]["goal_owner"]
          owner_user_id: string | null
          photo_path: string | null
          photo_preset: string | null
          priority: number
          space_id: string
          start_saved: number
          status: Database["public"]["Enums"]["goal_status"]
          target_amount: number | null
          template: string
          updated_at: string
          updated_by: string | null
          version: number
          visibility: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          achieved_seen?: string[]
          after_marriage?: boolean
          amount_estimated?: boolean
          bundle_id?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          deadline_estimated?: boolean
          deleted_at?: string | null
          deleted_by?: string | null
          details?: NonNullable<Json>
          freed_lines?: NonNullable<Json>
          id?: string
          kind: Database["public"]["Enums"]["goal_kind"]
          name: string
          other_held?: number
          owner?: Database["public"]["Enums"]["goal_owner"]
          owner_user_id?: string | null
          photo_path?: string | null
          photo_preset?: string | null
          priority: number
          space_id: string
          start_saved?: number
          status?: Database["public"]["Enums"]["goal_status"]
          target_amount?: number | null
          template: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          visibility?: string
        }
        Update: {
          achieved_at?: string | null
          achieved_seen?: string[]
          after_marriage?: boolean
          amount_estimated?: boolean
          bundle_id?: string | null
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          deadline?: string | null
          deadline_estimated?: boolean
          deleted_at?: string | null
          deleted_by?: string | null
          details?: NonNullable<Json>
          freed_lines?: NonNullable<Json>
          id?: string
          kind?: Database["public"]["Enums"]["goal_kind"]
          name?: string
          other_held?: number
          owner?: Database["public"]["Enums"]["goal_owner"]
          owner_user_id?: string | null
          photo_path?: string | null
          photo_preset?: string | null
          priority?: number
          space_id?: string
          start_saved?: number
          status?: Database["public"]["Enums"]["goal_status"]
          target_amount?: number | null
          template?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "saving_bundle"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      goal_move: {
        Row: {
          amount: number
          auto_line_id: string | null
          auto_on: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          goal_id: string
          hide_from_summary: boolean
          id: string
          kind: string
          money_in_id: string | null
          note_id: string | null
          reason: string | null
          reason_code: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          auto_line_id?: string | null
          auto_on?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          goal_id: string
          hide_from_summary?: boolean
          id?: string
          kind: string
          money_in_id?: string | null
          note_id?: string | null
          reason?: string | null
          reason_code?: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id: string
        }
        Update: {
          amount?: number
          auto_line_id?: string | null
          auto_on?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          goal_id?: string
          hide_from_summary?: boolean
          id?: string
          kind?: string
          money_in_id?: string | null
          note_id?: string | null
          reason?: string | null
          reason_code?: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goal_move_auto_line_id_fkey"
            columns: ["auto_line_id"]
            isOneToOne: false
            referencedRelation: "split_line"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_money_in_id_fkey"
            columns: ["money_in_id"]
            isOneToOne: false
            referencedRelation: "money_in"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "saving_note"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      holiday: {
        Row: {
          date: string
          fetched_at: string
          kind: Database["public"]["Enums"]["holiday_kind"]
          name: string
          source: Database["public"]["Enums"]["holiday_source"]
        }
        ComputedFields: never
        Insert: {
          date: string
          fetched_at?: string
          kind?: Database["public"]["Enums"]["holiday_kind"]
          name: string
          source?: Database["public"]["Enums"]["holiday_source"]
        }
        Update: {
          date?: string
          fetched_at?: string
          kind?: Database["public"]["Enums"]["holiday_kind"]
          name?: string
          source?: Database["public"]["Enums"]["holiday_source"]
        }
        Relationships: []
      }
      home_task_state: {
        Row: {
          at: string
          state: string
          task_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          state: string
          task_key: string
          user_id: string
        }
        Update: {
          at?: string
          state?: string
          task_key?: string
          user_id?: string
        }
        Relationships: []
      }
      inquiry: {
        Row: {
          attach: Json | null
          body: string
          category: Database["public"]["Enums"]["inquiry_category"]
          channel: string
          created_at: string
          done_at: string | null
          email_from: string | null
          email_subject: string | null
          id: string
          mail_copied_at: string | null
          no: string
          space_id: string | null
          status: Database["public"]["Enums"]["inquiry_status"]
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attach?: Json | null
          body: string
          category: Database["public"]["Enums"]["inquiry_category"]
          channel?: string
          created_at?: string
          done_at?: string | null
          email_from?: string | null
          email_subject?: string | null
          id?: string
          mail_copied_at?: string | null
          no?: string
          space_id?: string | null
          status?: Database["public"]["Enums"]["inquiry_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attach?: Json | null
          body?: string
          category?: Database["public"]["Enums"]["inquiry_category"]
          channel?: string
          created_at?: string
          done_at?: string | null
          email_from?: string | null
          email_subject?: string | null
          id?: string
          mail_copied_at?: string | null
          no?: string
          space_id?: string | null
          status?: Database["public"]["Enums"]["inquiry_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      inquiry_mail: {
        Row: {
          attachments: number
          created_at: string
          direction: string
          id: string
          inquiry_id: string
          inquiry_message_id: string | null
          message_id: string | null
          outbox_id: string | null
          refs: string[]
        }
        ComputedFields: never
        Insert: {
          attachments?: number
          created_at?: string
          direction: string
          id?: string
          inquiry_id: string
          inquiry_message_id?: string | null
          message_id?: string | null
          outbox_id?: string | null
          refs?: string[]
        }
        Update: {
          attachments?: number
          created_at?: string
          direction?: string
          id?: string
          inquiry_id?: string
          inquiry_message_id?: string | null
          message_id?: string | null
          outbox_id?: string | null
          refs?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_mail_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiry"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inquiry_mail_inquiry_message_id_fkey"
            columns: ["inquiry_message_id"]
            isOneToOne: false
            referencedRelation: "inquiry_message"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inquiry_mail_outbox_id_fkey"
            columns: ["outbox_id"]
            isOneToOne: false
            referencedRelation: "mail_outbox"
            referencedColumns: ["id"]
          },
        ]
      }
      inquiry_message: {
        Row: {
          admin_id: string | null
          author: string
          body: string
          created_at: string
          id: string
          inquiry_id: string
        }
        ComputedFields: never
        Insert: {
          admin_id?: string | null
          author: string
          body: string
          created_at?: string
          id?: string
          inquiry_id: string
        }
        Update: {
          admin_id?: string | null
          author?: string
          body?: string
          created_at?: string
          id?: string
          inquiry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inquiry_message_inquiry_id_fkey"
            columns: ["inquiry_id"]
            isOneToOne: false
            referencedRelation: "inquiry"
            referencedColumns: ["id"]
          },
        ]
      }
      invite: {
        Row: {
          code: string
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          reserved_by: string | null
          reserved_until: string | null
          reserved_vis: Json | null
          space_id: string
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          reserved_by?: string | null
          reserved_until?: string | null
          reserved_vis?: Json | null
          space_id: string
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          reserved_by?: string | null
          reserved_until?: string | null
          reserved_vis?: Json | null
          space_id?: string
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invite_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      invite_attempt: {
        Row: {
          created_at: string
          id: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          user_id?: string
        }
        Relationships: []
      }
      invite_guard_attempt: {
        Row: {
          created_at: string
          id: number
          key_hash: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          key_hash: string
          kind: string
        }
        Update: {
          created_at?: string
          id?: never
          key_hash?: string
          kind?: string
        }
        Relationships: []
      }
      job_run: {
        Row: {
          failed: NonNullable<Json>
          finished_at: string | null
          id: number
          job: string
          ok: boolean | null
          spaces: number | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          failed?: NonNullable<Json>
          finished_at?: string | null
          id?: never
          job: string
          ok?: boolean | null
          spaces?: number | null
          started_at?: string
        }
        Update: {
          failed?: NonNullable<Json>
          finished_at?: string | null
          id?: never
          job?: string
          ok?: boolean | null
          spaces?: number | null
          started_at?: string
        }
        Relationships: []
      }
      loan_rate: {
        Row: {
          applied_on: string
          kind: string
          rate_bp: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          applied_on: string
          kind: string
          rate_bp: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          applied_on?: string
          kind?: string
          rate_bp?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      lunar_date: {
        Row: {
          day: number
          leap: boolean
          lunar_year: number
          month: number
          solar: string
        }
        ComputedFields: never
        Insert: {
          day: number
          leap: boolean
          lunar_year: number
          month: number
          solar: string
        }
        Update: {
          day?: number
          leap?: boolean
          lunar_year?: number
          month?: number
          solar?: string
        }
        Relationships: []
      }
      mail_outbox: {
        Row: {
          attempts: number
          body_html: string
          body_text: string
          capped: boolean
          claimed_at: string | null
          created_at: string
          dedupe: string
          from_email: string | null
          headers: Json | null
          id: string
          kind: string
          last_error: string | null
          message_id: string | null
          sent_at: string | null
          subject: string
          to_email: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          body_html: string
          body_text: string
          capped: boolean
          claimed_at?: string | null
          created_at?: string
          dedupe: string
          from_email?: string | null
          headers?: Json | null
          id?: string
          kind: string
          last_error?: string | null
          message_id?: string | null
          sent_at?: string | null
          subject: string
          to_email: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          body_html?: string
          body_text?: string
          capped?: boolean
          claimed_at?: string | null
          created_at?: string
          dedupe?: string
          from_email?: string | null
          headers?: Json | null
          id?: string
          kind?: string
          last_error?: string | null
          message_id?: string | null
          sent_at?: string | null
          subject?: string
          to_email?: string
          user_id?: string | null
        }
        Relationships: []
      }
      mail_suppress: {
        Row: {
          bounces: number
          complaint: boolean
          email: string
          last_at: string
        }
        ComputedFields: never
        Insert: {
          bounces?: number
          complaint?: boolean
          email: string
          last_at?: string
        }
        Update: {
          bounces?: number
          complaint?: boolean
          email?: string
          last_at?: string
        }
        Relationships: []
      }
      mode_change_request: {
        Row: {
          answered_at: string | null
          created_at: string
          expires_at: string
          from_user: string
          id: string
          phrase: string
          space_id: string
          status: string
          to_manager: string | null
          to_mode: Database["public"]["Enums"]["salary_mode"]
          to_shared_living: boolean
          to_shared_saving: boolean | null
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          from_user: string
          id?: string
          phrase: string
          space_id: string
          status?: string
          to_manager?: string | null
          to_mode: Database["public"]["Enums"]["salary_mode"]
          to_shared_living: boolean
          to_shared_saving?: boolean | null
        }
        Update: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          from_user?: string
          id?: string
          phrase?: string
          space_id?: string
          status?: string
          to_manager?: string | null
          to_mode?: Database["public"]["Enums"]["salary_mode"]
          to_shared_living?: boolean
          to_shared_saving?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "mode_change_request_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      money_in: {
        Row: {
          amount: number
          created_at: string
          deleted_at: string | null
          id: string
          kind: Database["public"]["Enums"]["money_in_kind"]
          owner_user_id: string
          received_on: string
          source: string
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["money_in_kind"]
          owner_user_id: string
          received_on: string
          source?: string
          space_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["money_in_kind"]
          owner_user_id?: string
          received_on?: string
          source?: string
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "money_in_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      month_us: {
        Row: {
          allowance: number | null
          care: NonNullable<Json>
          care_count: number
          created_at: string
          dismissed_at: string | null
          hidden: boolean
          id: string
          month_key: string
          saved_delta: number | null
          saved_total: number | null
          saving_count: number
          sent_on: string
          space_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowance?: number | null
          care?: NonNullable<Json>
          care_count?: number
          created_at?: string
          dismissed_at?: string | null
          hidden?: boolean
          id?: string
          month_key: string
          saved_delta?: number | null
          saved_total?: number | null
          saving_count?: number
          sent_on: string
          space_id: string
          user_id: string
        }
        Update: {
          allowance?: number | null
          care?: NonNullable<Json>
          care_count?: number
          created_at?: string
          dismissed_at?: string | null
          hidden?: boolean
          id?: string
          month_key?: string
          saved_delta?: number | null
          saved_total?: number | null
          saving_count?: number
          sent_on?: string
          space_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "month_us_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      notice: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          email: boolean
          ends_at: string
          id: string
          importance: string
          kind: string
          mailed_at: string | null
          platforms: string[]
          published_at: string | null
          starts_at: string
          status: string
          target: NonNullable<Json>
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          email?: boolean
          ends_at: string
          id?: string
          importance?: string
          kind?: string
          mailed_at?: string | null
          platforms?: string[]
          published_at?: string | null
          starts_at: string
          status?: string
          target?: NonNullable<Json>
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          email?: boolean
          ends_at?: string
          id?: string
          importance?: string
          kind?: string
          mailed_at?: string | null
          platforms?: string[]
          published_at?: string | null
          starts_at?: string
          status?: string
          target?: NonNullable<Json>
          title?: string
        }
        Relationships: []
      }
      notification: {
        Row: {
          actor_id: string | null
          body: string | null
          created_at: string
          dedupe: string
          icon: string | null
          id: string
          kind: string
          mailed_at: string | null
          push_hidden: boolean
          push_title: string | null
          pushed_at: string | null
          read_at: string | null
          space_id: string | null
          target: string
          title: string
          topic: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          dedupe: string
          icon?: string | null
          id?: string
          kind: string
          mailed_at?: string | null
          push_hidden?: boolean
          push_title?: string | null
          pushed_at?: string | null
          read_at?: string | null
          space_id?: string | null
          target: string
          title: string
          topic?: never
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          created_at?: string
          dedupe?: string
          icon?: string | null
          id?: string
          kind?: string
          mailed_at?: string | null
          push_hidden?: boolean
          push_title?: string | null
          pushed_at?: string | null
          read_at?: string | null
          space_id?: string | null
          target?: string
          title?: string
          topic?: never
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_change: {
        Row: {
          actor_id: string
          after_raw: Json | null
          after_v: string | null
          before_raw: Json | null
          before_v: string | null
          created_at: string
          field: string
          id: number
          noun: string
          receiver_id: string
          ref_id: string | null
          reverted_at: string | null
          reverted_by: string | null
          sent_at: string | null
          space_id: string
          target: string
          topic: string
          urgent: boolean
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          after_raw?: Json | null
          after_v?: string | null
          before_raw?: Json | null
          before_v?: string | null
          created_at?: string
          field: string
          id?: never
          noun: string
          receiver_id: string
          ref_id?: string | null
          reverted_at?: string | null
          reverted_by?: string | null
          sent_at?: string | null
          space_id: string
          target: string
          topic: string
          urgent: boolean
        }
        Update: {
          actor_id?: string
          after_raw?: Json | null
          after_v?: string | null
          before_raw?: Json | null
          before_v?: string | null
          created_at?: string
          field?: string
          id?: never
          noun?: string
          receiver_id?: string
          ref_id?: string | null
          reverted_at?: string | null
          reverted_by?: string | null
          sent_at?: string | null
          space_id?: string
          target?: string
          topic?: string
          urgent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "partner_change_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      pay_check_line: {
        Row: {
          actual: number | null
          auto: boolean
          auto_due: string | null
          checked_at: string | null
          checked_by: string | null
          checklist_id: string
          goal_id: string | null
          id: string
          kind: Database["public"]["Enums"]["split_line_kind"]
          late: boolean
          name: string | null
          on_behalf: boolean
          planned: number
          sort: number
          space_id: string
          split_line_id: string | null
          state: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual?: number | null
          auto?: boolean
          auto_due?: string | null
          checked_at?: string | null
          checked_by?: string | null
          checklist_id: string
          goal_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["split_line_kind"]
          late?: boolean
          name?: string | null
          on_behalf?: boolean
          planned: number
          sort: number
          space_id: string
          split_line_id?: string | null
          state?: string
          user_id?: string | null
        }
        Update: {
          actual?: number | null
          auto?: boolean
          auto_due?: string | null
          checked_at?: string | null
          checked_by?: string | null
          checklist_id?: string
          goal_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["split_line_kind"]
          late?: boolean
          name?: string | null
          on_behalf?: boolean
          planned?: number
          sort?: number
          space_id?: string
          split_line_id?: string | null
          state?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pay_check_line_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "pay_checklist"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pay_check_line_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pay_check_line_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pay_check_line_split_line_id_fkey"
            columns: ["split_line_id"]
            isOneToOne: false
            referencedRelation: "split_line"
            referencedColumns: ["id"]
          },
        ]
      }
      pay_checklist: {
        Row: {
          auto_income_at: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          created_at: string
          cycle_end: string
          cycle_start: string
          id: string
          label: string
          owner_user_id: string | null
          space_id: string
          split_id: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          auto_income_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          cycle_end: string
          cycle_start: string
          id?: string
          label: string
          owner_user_id?: string | null
          space_id: string
          split_id?: string | null
          state?: string
        }
        Update: {
          auto_income_at?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          created_at?: string
          cycle_end?: string
          cycle_start?: string
          id?: string
          label?: string
          owner_user_id?: string | null
          space_id?: string
          split_id?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "pay_checklist_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pay_checklist_split_id_fkey"
            columns: ["split_id"]
            isOneToOne: false
            referencedRelation: "salary_split"
            referencedColumns: ["id"]
          },
        ]
      }
      photo: {
        Row: {
          care_record_id: string | null
          created_at: string
          created_by: string | null
          goal_id: string | null
          id: string
          path: string
          size_bytes: number
          sort: number
          space_id: string
        }
        ComputedFields: never
        Insert: {
          care_record_id?: string | null
          created_at?: string
          created_by?: string | null
          goal_id?: string | null
          id?: string
          path: string
          size_bytes: number
          sort?: number
          space_id: string
        }
        Update: {
          care_record_id?: string | null
          created_at?: string
          created_by?: string | null
          goal_id?: string | null
          id?: string
          path?: string
          size_bytes?: number
          sort?: number
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "photo_care_record_id_fkey"
            columns: ["care_record_id"]
            isOneToOne: false
            referencedRelation: "care_record"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "photo_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      push_device: {
        Row: {
          app_version: string | null
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          session_id: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          platform: string
          session_id?: string | null
          token: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          session_id?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      rank_consent_request: {
        Row: {
          answered_at: string | null
          created_at: string
          expires_at: string
          from_user: string
          id: string
          space_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          from_user: string
          id?: string
          space_id: string
          status?: string
        }
        Update: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          from_user?: string
          id?: string
          space_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rank_consent_request_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      rank_view: {
        Row: {
          id: string
          mode: string
          net: number | null
          paid_by_ad: boolean
          space_id: string | null
          top_pct: number | null
          user_id: string
          viewed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          mode: string
          net?: number | null
          paid_by_ad?: boolean
          space_id?: string | null
          top_pct?: number | null
          user_id: string
          viewed_at?: string
        }
        Update: {
          id?: string
          mode?: string
          net?: number | null
          paid_by_ad?: boolean
          space_id?: string | null
          top_pct?: number | null
          user_id?: string
          viewed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "rank_view_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      reconnect_request: {
        Row: {
          answered_at: string | null
          blocked: boolean
          created_at: string
          from_user: string
          id: string
          invite_code: string | null
          status: string
          to_user: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          blocked?: boolean
          created_at?: string
          from_user: string
          id?: string
          invite_code?: string | null
          status?: string
          to_user: string
        }
        Update: {
          answered_at?: string | null
          blocked?: boolean
          created_at?: string
          from_user?: string
          id?: string
          invite_code?: string | null
          status?: string
          to_user?: string
        }
        Relationships: []
      }
      salary_change: {
        Row: {
          amount: number
          applied_at: string | null
          cancelled_at: string | null
          created_at: string
          effective_from: string
          id: string
          revert_amount: number | null
          reverted_at: string | null
          space_id: string
          until_month: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          applied_at?: string | null
          cancelled_at?: string | null
          created_at?: string
          effective_from: string
          id?: string
          revert_amount?: number | null
          reverted_at?: string | null
          space_id: string
          until_month?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          applied_at?: string | null
          cancelled_at?: string | null
          created_at?: string
          effective_from?: string
          id?: string
          revert_amount?: number | null
          reverted_at?: string | null
          space_id?: string
          until_month?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_change_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_split: {
        Row: {
          checklist_from: string | null
          created_at: string
          id: string
          owner_user_id: string | null
          space_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        ComputedFields: never
        Insert: {
          checklist_from?: string | null
          created_at?: string
          id?: string
          owner_user_id?: string | null
          space_id: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          checklist_from?: string | null
          created_at?: string
          id?: string
          owner_user_id?: string | null
          space_id?: string
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "salary_split_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      saving_bundle: {
        Row: {
          achieved_at: string | null
          achieved_seen: string[]
          created_at: string
          deadline: string | null
          deleted_at: string | null
          id: string
          member_a: string
          member_b: string | null
          name: string
          percent_only_a: boolean
          percent_only_b: boolean
          show_each_a: boolean
          show_each_b: boolean
          space_id: string
          status: string
          target_amount: number | null
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          achieved_seen?: string[]
          created_at?: string
          deadline?: string | null
          deleted_at?: string | null
          id?: string
          member_a: string
          member_b?: string | null
          name: string
          percent_only_a?: boolean
          percent_only_b?: boolean
          show_each_a?: boolean
          show_each_b?: boolean
          space_id: string
          status?: string
          target_amount?: number | null
          updated_at?: string
          version?: number
        }
        Update: {
          achieved_at?: string | null
          achieved_seen?: string[]
          created_at?: string
          deadline?: string | null
          deleted_at?: string | null
          id?: string
          member_a?: string
          member_b?: string | null
          name?: string
          percent_only_a?: boolean
          percent_only_b?: boolean
          show_each_a?: boolean
          show_each_b?: boolean
          space_id?: string
          status?: string
          target_amount?: number | null
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "saving_bundle_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      saving_note: {
        Row: {
          amount: number | null
          bundle_id: string | null
          created_at: string
          created_by: string | null
          deleted_at: string | null
          due_on: string | null
          goal_id: string | null
          id: string
          name: string
          paid: boolean
          paid_at: string | null
          paid_move_id: string | null
          space_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          bundle_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          due_on?: string | null
          goal_id?: string | null
          id?: string
          name: string
          paid?: boolean
          paid_at?: string | null
          paid_move_id?: string | null
          space_id: string
        }
        Update: {
          amount?: number | null
          bundle_id?: string | null
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          due_on?: string | null
          goal_id?: string | null
          id?: string
          name?: string
          paid?: boolean
          paid_at?: string | null
          paid_move_id?: string | null
          space_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saving_note_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "saving_bundle"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saving_note_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saving_note_paid_move_id_fkey"
            columns: ["paid_move_id"]
            isOneToOne: false
            referencedRelation: "goal_move"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saving_note_paid_move_id_fkey"
            columns: ["paid_move_id"]
            isOneToOne: false
            referencedRelation: "goal_move_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saving_note_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      server_event: {
        Row: {
          created_at: string
          id: number
          name: string
          props: NonNullable<Json>
          sent_at: string | null
          space_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          name: string
          props?: NonNullable<Json>
          sent_at?: string | null
          space_id?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          name?: string
          props?: NonNullable<Json>
          sent_at?: string | null
          space_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      shared_account: {
        Row: {
          answered_at: string | null
          created_at: string
          expires_at: string
          id: string
          member_a: string
          member_b: string
          monthly_total: number
          name: string
          proposed_by: string
          ratio_a: number
          rule: string
          share_a: number
          share_b: number
          space_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          member_a: string
          member_b: string
          monthly_total: number
          name: string
          proposed_by: string
          ratio_a: number
          rule: string
          share_a: number
          share_b: number
          space_id: string
          status?: string
        }
        Update: {
          answered_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          member_a?: string
          member_b?: string
          monthly_total?: number
          name?: string
          proposed_by?: string
          ratio_a?: number
          rule?: string
          share_a?: number
          share_b?: number
          space_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_account_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
      split_line: {
        Row: {
          amount: number
          auto_day: number | null
          auto_pay: boolean
          category: string | null
          goal_id: string | null
          id: string
          in_checklist: boolean
          kind: Database["public"]["Enums"]["split_line_kind"]
          name: string | null
          shared_account_id: string | null
          sort: number
          space_id: string
          split_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          auto_day?: number | null
          auto_pay: boolean
          category?: string | null
          goal_id?: string | null
          id?: string
          in_checklist: boolean
          kind: Database["public"]["Enums"]["split_line_kind"]
          name?: string | null
          shared_account_id?: string | null
          sort: number
          space_id: string
          split_id: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          auto_day?: number | null
          auto_pay?: boolean
          category?: string | null
          goal_id?: string | null
          id?: string
          in_checklist?: boolean
          kind?: Database["public"]["Enums"]["split_line_kind"]
          name?: string | null
          shared_account_id?: string | null
          sort?: number
          space_id?: string
          split_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "split_line_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_line_shared_account_id_fkey"
            columns: ["shared_account_id"]
            isOneToOne: false
            referencedRelation: "shared_account"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_line_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "split_line_split_id_fkey"
            columns: ["split_id"]
            isOneToOne: false
            referencedRelation: "salary_split"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_move: {
        Row: {
          attempts: number
          bucket: string
          created_at: string
          done_at: string | null
          from_path: string
          id: number
          to_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bucket?: string
          created_at?: string
          done_at?: string | null
          from_path: string
          id?: never
          to_path: string
          user_id: string
        }
        Update: {
          attempts?: number
          bucket?: string
          created_at?: string
          done_at?: string | null
          from_path?: string
          id?: never
          to_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "storage_move_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "app_user"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_purge: {
        Row: {
          attempts: number
          bucket: string
          created_at: string
          done_at: string | null
          id: number
          path: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bucket: string
          created_at?: string
          done_at?: string | null
          id?: never
          path: string
        }
        Update: {
          attempts?: number
          bucket?: string
          created_at?: string
          done_at?: string | null
          id?: never
          path?: string
        }
        Relationships: []
      }
      terms_version: {
        Row: {
          approved_at: string | null
          created_at: string
          created_by: string | null
          effective_on: string
          id: string
          kind: string
          legal_checked: boolean
          reconsent: boolean
          status: string
          version: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          created_by?: string | null
          effective_on: string
          id?: string
          kind: string
          legal_checked?: boolean
          reconsent?: boolean
          status?: string
          version: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          created_by?: string | null
          effective_on?: string
          id?: string
          kind?: string
          legal_checked?: boolean
          reconsent?: boolean
          status?: string
          version?: string
        }
        Relationships: []
      }
    }
    Views: {
      goal_move_public: {
        Row: {
          amount: number | null
          created_at: string | null
          created_by: string | null
          goal_id: string | null
          hide_from_summary: boolean | null
          id: string | null
          kind: string | null
          money_in_id: string | null
          note_id: string | null
          reason_code: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string | null
          created_by?: string | null
          goal_id?: string | null
          hide_from_summary?: boolean | null
          id?: string | null
          kind?: string | null
          money_in_id?: string | null
          note_id?: string | null
          reason_code?: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id?: string | null
        }
        Update: {
          amount?: number | null
          created_at?: string | null
          created_by?: string | null
          goal_id?: string | null
          hide_from_summary?: boolean | null
          id?: string | null
          kind?: string | null
          money_in_id?: string | null
          note_id?: string | null
          reason_code?: Database["public"]["Enums"]["goal_move_reason"] | null
          space_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "goal_move_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_money_in_id_fkey"
            columns: ["money_in_id"]
            isOneToOne: false
            referencedRelation: "money_in"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "saving_note"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goal_move_space_id_fkey"
            columns: ["space_id"]
            isOneToOne: false
            referencedRelation: "couple_space"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _accept_join: { Args: { p_space: string }; Returns: undefined }
      _detach_pending_member: { Args: { p_space: string; p_user: string }; Returns: undefined }
      _join_reserve: { Args: { p_code: string; p_moving: boolean; p_vis: Json }; Returns: string }
      _release_expired: { Args: { p_space: string }; Returns: undefined }
      _release_invite: { Args: { p_invite: string }; Returns: undefined }
      access_send: {
        Args: {
          p_admin: string
          p_raw: boolean
          p_reason: string
          p_scopes: string[]
          q: Omit<
            Database["public"]["Tables"]["inquiry"]["Row"],
            Database["public"]["Tables"]["inquiry"]["ComputedFields"]
          >
        }
        Returns: string
      }
      account_deletion_for: { Args: { uid: string }; Returns: string }
      achieve_bundle: { Args: { p_bundle: string }; Returns: boolean }
      achieve_goal: { Args: { p_goal: string }; Returns: boolean }
      add_care_photo: {
        Args: { p_path: string; p_record: string; p_size: number }
        Returns: string
      }
      add_inquiry_message: { Args: { p_body: string; p_inquiry: string }; Returns: undefined }
      add_saving_item: {
        Args: {
          p_deadline?: string
          p_monthly: number
          p_name: string
          p_owner?: string
          p_start?: number
          p_target?: number
        }
        Returns: string
      }
      adjust_saving: {
        Args: {
          p_delta: number
          p_goal: string
          p_hide_from_summary?: boolean
          p_money_in?: string
          p_note?: string
          p_reason?: string
          p_reason_code?: Database["public"]["Enums"]["goal_move_reason"]
        }
        Returns: string
      }
      admin_access_data: { Args: { p_access: string }; Returns: Json }
      admin_account_action: {
        Args: { p_action: string; p_inquiry_no: string; p_note: string; p_user: string }
        Returns: undefined
      }
      admin_add_content_version: {
        Args: {
          p_checked: string
          p_effective: string
          p_key: string
          p_kind: string
          p_note: string
          p_version: string
        }
        Returns: undefined
      }
      admin_add_review: { Args: { p_note: string }; Returns: undefined }
      admin_add_terms_version: {
        Args: {
          p_effective: string
          p_kind: string
          p_legal_checked: boolean
          p_reconsent: boolean
          p_version: string
        }
        Returns: string
      }
      admin_answer_inquiry: {
        Args: {
          p_body: string
          p_id: string
          p_status?: Database["public"]["Enums"]["inquiry_status"]
        }
        Returns: undefined
      }
      admin_app_config: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_approvals: {
        Args: { p_status?: string }
        Returns: {
          decided_at: string
          decided_by: string
          id: string
          kind: string
          payload: Json
          requested_at: string
          requested_by: string
          status: string
          summary: string
        }[]
      }
      admin_audit_rows: {
        Args: {
          p_action?: string
          p_admin?: string
          p_from?: string
          p_limit?: number
          p_target?: string
          p_to?: string
        }
        Returns: {
          action: string
          admin_email: string | null
          admin_id: string | null
          approver: string | null
          at: string
          detail: NonNullable<Json>
          id: number
          ip: string | null
          reason: string | null
          screen: string
          target: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "admin_audit"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_bootstrap: { Args: Record<PropertyKey, never>; Returns: boolean }
      admin_claim_exception: { Args: Record<PropertyKey, never>; Returns: boolean }
      admin_content_versions: {
        Args: Record<PropertyKey, never>
        Returns: {
          checked_on: string
          created_at: string
          created_by: string | null
          effective_on: string
          id: string
          key: string
          kind: string
          note: string | null
          version: string
        }[]
        SetofOptions: {
          from: "*"
          to: "content_version"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_dashboard: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_decide: { Args: { p_decision: string; p_id: string }; Returns: undefined }
      admin_delete_kind_name: { Args: { p_id: string }; Returns: undefined }
      admin_end_notice: { Args: { p_id: string }; Returns: undefined }
      admin_inquiries: {
        Args: { p_status: Database["public"]["Enums"]["inquiry_status"] }
        Returns: {
          category: string
          channel: string
          created_at: string
          id: string
          no: string
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      admin_inquiry: { Args: { p_id: string }; Returns: Json }
      admin_inquiry_counts: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_list_users: {
        Args: { p_before_at?: string; p_before_id?: string; p_limit?: number }
        Returns: {
          couple_state: string
          created_at: string
          email_masked: string
          subscription: string
          user_id: string
        }[]
      }
      admin_log: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["admin_user"]["Row"],
            Database["public"]["Tables"]["admin_user"]["ComputedFields"]
          >
          p_action: string
          p_approver?: string
          p_detail?: Json
          p_reason?: string
          p_screen: string
          p_target: string
        }
        Returns: undefined
      }
      admin_me: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_metrics: { Args: { p_months?: number }; Returns: Json }
      admin_note_export: {
        Args: { p_reason: string; p_rows: number; p_screen: string }
        Returns: string
      }
      admin_notice_audience: {
        Args: { p_email: boolean; p_kind: string; p_platforms: string[]; p_target: Json }
        Returns: Json
      }
      admin_notices: {
        Args: Record<PropertyKey, never>
        Returns: {
          body: string
          created_at: string
          created_by: string | null
          email: boolean
          ends_at: string
          id: string
          importance: string
          kind: string
          mailed_at: string | null
          platforms: string[]
          published_at: string | null
          starts_at: string
          status: string
          target: NonNullable<Json>
          title: string
        }[]
        SetofOptions: {
          from: "*"
          to: "notice"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_request_access: {
        Args: { p_inquiry: string; p_raw: boolean; p_reason: string; p_scopes: string[] }
        Returns: string
      }
      admin_request_app_config: { Args: { p: Json }; Returns: string }
      admin_request_approval: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["admin_user"]["Row"],
            Database["public"]["Tables"]["admin_user"]["ComputedFields"]
          >
          p_kind: string
          p_payload: Json
          p_summary: string
        }
        Returns: string
      }
      admin_request_login_move: {
        Args: { p_inquiry_no: string; p_new: string; p_note: string; p_user: string }
        Returns: string
      }
      admin_request_notice: { Args: { p_id: string }; Returns: undefined }
      admin_request_user: {
        Args: {
          p_email: string
          p_name: string
          p_roles: Database["public"]["Enums"]["admin_role"][]
        }
        Returns: string
      }
      admin_require: {
        Args: { p_roles: Database["public"]["Enums"]["admin_role"][] }
        Returns: {
          created_at: string
          created_by: string | null
          email: string
          id: string | null
          last_seen_at: string | null
          locked: boolean
          name: string
          roles: Database["public"]["Enums"]["admin_role"][]
        }
        SetofOptions: {
          from: "*"
          to: "admin_user"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_require_fresh: { Args: { p_seconds?: number }; Returns: undefined }
      admin_reveal: {
        Args: { p_inquiry_no: string; p_reason: string; p_scopes: string[]; p_user: string }
        Returns: Json
      }
      admin_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          at: string
          by_email: string
          note: string
        }[]
      }
      admin_save_kind_name: {
        Args: {
          p_added: boolean
          p_base: string
          p_grp: string
          p_hidden: boolean
          p_id?: string
          p_name: string
        }
        Returns: string
      }
      admin_save_notice: {
        Args: {
          p_body: string
          p_ends_at: string
          p_id: string
          p_importance: string
          p_kind: string
          p_platforms: string[]
          p_request: boolean
          p_starts_at: string
          p_title: string
        }
        Returns: string
      }
      admin_search: {
        Args: { p_q: string }
        Returns: {
          couple_state: string
          created_at: string
          email_masked: string
          subscription: string
          user_id: string
        }[]
      }
      admin_set_holiday: {
        Args: {
          p_date: string
          p_delete?: boolean
          p_kind: Database["public"]["Enums"]["holiday_kind"]
          p_name: string
        }
        Returns: undefined
      }
      admin_set_inquiry_status: {
        Args: { p_id: string; p_status: Database["public"]["Enums"]["inquiry_status"] }
        Returns: undefined
      }
      admin_set_loan_rate: {
        Args: { p_applied: string; p_kind: string; p_rate_bp: number }
        Returns: undefined
      }
      admin_set_lock: { Args: { p_email: string; p_locked: boolean }; Returns: undefined }
      admin_set_notice_email: { Args: { p_email: boolean; p_id: string }; Returns: undefined }
      admin_set_notice_target: { Args: { p_id: string; p_target: Json }; Returns: undefined }
      admin_terms_versions: {
        Args: Record<PropertyKey, never>
        Returns: {
          agreed: number
          effective_on: string
          id: string
          kind: string
          legal_checked: boolean
          reconsent: boolean
          status: string
          version: string
        }[]
      }
      admin_test_notice_mail: {
        Args: { p_body: string; p_kind: string; p_title: string }
        Returns: undefined
      }
      admin_user_detail: { Args: { p_user: string }; Returns: Json }
      admin_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          last_seen_at: string
          linked: boolean
          locked: boolean
          mfa: boolean
          name: string
          roles: Database["public"]["Enums"]["admin_role"][]
        }[]
      }
      agree_terms: { Args: { p_marketing?: boolean }; Returns: number }
      agree_unlink: { Args: Record<PropertyKey, never>; Returns: undefined }
      allowance_editable: { Args: { p_owner: string; p_space: string }; Returns: boolean }
      amount_band: { Args: { v: number }; Returns: string }
      answer_access_request: { Args: { p_accept: boolean; p_id: string }; Returns: undefined }
      answer_asset_share: {
        Args: { p_vis: Database["public"]["Enums"]["asset_visibility"] }
        Returns: number
      }
      answer_mode_change: { Args: { p_accept: boolean; p_request: string }; Returns: string }
      answer_rank_consent: { Args: { p_accept: boolean; p_request: string }; Returns: string }
      answer_reconnect: { Args: { p_accept: boolean; p_block?: boolean }; Returns: string }
      answer_split: { Args: { p_accept: boolean; p_id: string }; Returns: string }
      apply_manage_style: {
        Args: {
          p_living: boolean
          p_manager: string
          p_mode: Database["public"]["Enums"]["salary_mode"]
          p_saving: boolean
          p_space: string
        }
        Returns: undefined
      }
      apply_salary_change_row: { Args: { p_id: string }; Returns: boolean }
      apply_salary_changes: { Args: { p_today?: string; p_user?: string }; Returns: number }
      apply_shared_account: { Args: { p_account: string }; Returns: undefined }
      asset_editable: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["asset"]["Row"],
            Database["public"]["Tables"]["asset"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      asset_insertable: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["asset"]["Row"],
            Database["public"]["Tables"]["asset"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      asset_visible: {
        Args: {
          a: Omit<
            Database["public"]["Tables"]["asset"]["Row"],
            Database["public"]["Tables"]["asset"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      auto_confirm_due_lines: { Args: { p_today?: string }; Returns: number }
      auto_due_date: { Args: { p_day: number; p_end: string; p_start: string }; Returns: string }
      base_day_ok: { Args: { p: Json; sid: string }; Returns: boolean }
      bundle_create: {
        Args: {
          p_deadline?: string
          p_goal: string
          p_name?: string
          p_separate?: boolean
          p_target?: number
        }
        Returns: string
      }
      bundle_each_open: { Args: { p_bundle: string }; Returns: boolean }
      bundle_join: { Args: { p_bundle: string; p_goal: string }; Returns: undefined }
      bundle_leave: { Args: { p_bundle: string }; Returns: undefined }
      bundle_month_gain: { Args: { p_bundle: string; p_today?: string }; Returns: number }
      bundle_refresh: { Args: { p_bundle: string }; Returns: undefined }
      bundle_set_visibility: {
        Args: { p_bundle: string; p_percent_only?: boolean; p_show_each?: boolean }
        Returns: undefined
      }
      bundle_total: { Args: { p_bundle: string }; Returns: number }
      bundle_update: {
        Args: {
          p_bundle: string
          p_clear_deadline?: boolean
          p_deadline?: string
          p_name?: string
          p_target?: number
        }
        Returns: undefined
      }
      bundle_view: { Args: { p_bundle?: string }; Returns: Json }
      business_day_on_or_before: { Args: { d: string }; Returns: string }
      can_read_photo: { Args: { p_name: string }; Returns: boolean }
      cancel_account_deletion: { Args: Record<PropertyKey, never>; Returns: undefined }
      cancel_invite: { Args: Record<PropertyKey, never>; Returns: undefined }
      cancel_mode_change: { Args: { p_request: string }; Returns: undefined }
      cancel_salary_change: { Args: { p_id: string }; Returns: undefined }
      cancel_unlink: { Args: Record<PropertyKey, never>; Returns: undefined }
      care_date_in_year: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["care_day"]["Row"],
            Database["public"]["Tables"]["care_day"]["ComputedFields"]
          >
          y: number
        }
        Returns: string
      }
      care_next_date: {
        Args: {
          c: Omit<
            Database["public"]["Tables"]["care_day"]["Row"],
            Database["public"]["Tables"]["care_day"]["ComputedFields"]
          >
          today: string
        }
        Returns: string
      }
      check_line_visible: {
        Args: {
          p_checklist: string
          p_kind: Database["public"]["Enums"]["split_line_kind"]
          p_space: string
        }
        Returns: boolean
      }
      check_pay_line: {
        Args: { p_actual?: number; p_line: string; p_state: string }
        Returns: undefined
      }
      checklist_restate: { Args: { p_checklist: string }; Returns: string }
      claim_mail: {
        Args: { p_limit?: number }
        Returns: {
          attempts: number
          body_html: string
          body_text: string
          capped: boolean
          claimed_at: string | null
          created_at: string
          dedupe: string
          from_email: string | null
          headers: Json | null
          id: string
          kind: string
          last_error: string | null
          message_id: string | null
          sent_at: string | null
          subject: string
          to_email: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "mail_outbox"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_pending_manager: { Args: { p_space: string; p_user: string }; Returns: undefined }
      claim_push: {
        Args: { p_limit?: number; p_now?: string }
        Returns: {
          body: string
          notification_id: string
          platform: string
          target: string
          title: string
          token: string
        }[]
      }
      claim_storage_move: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          from_path: string
          id: number
          to_path: string
        }[]
      }
      claim_storage_purge: {
        Args: { p_limit?: number }
        Returns: {
          bucket: string
          id: number
          path: string
        }[]
      }
      client_ip_key: { Args: Record<PropertyKey, never>; Returns: string }
      complete_join: { Args: { p_lines?: Json; p_version?: number }; Returns: undefined }
      complete_signup: {
        Args: {
          p_marketing: boolean
          p_notify_email: string
          p_provider: Database["public"]["Enums"]["auth_provider"]
          p_terms_version: string
        }
        Returns: {
          adult_confirmed_at: string | null
          allowance: number | null
          analytics_off: boolean
          app_seen_at: string | null
          asset_share_default: Database["public"]["Enums"]["asset_visibility"] | null
          avatar_path: string | null
          avatar_social_checked_at: string | null
          avatar_updated_at: string | null
          birth_day: number | null
          birth_month: number | null
          birth_year: number | null
          card_main: boolean | null
          created_at: string
          default_visibility: Database["public"]["Enums"]["asset_visibility"]
          deletion_requested_at: string | null
          employment: Database["public"]["Enums"]["employment"] | null
          id: string
          income_variable: boolean
          invest_answer: Database["public"]["Enums"]["invest_answer"] | null
          invest_answered_at: string | null
          is_internal_tester: boolean
          last_reconciled_at: string | null
          monthly_income: number | null
          nickname: string | null
          noti_prefs: NonNullable<Json>
          notify_email: string
          notify_email_source: Database["public"]["Enums"]["email_source"]
          onboarding_done_at: string | null
          onboarding_step: string | null
          other_income: number
          payday: number | null
          payday_last: boolean
          payday_none: boolean
          plan_share: Database["public"]["Enums"]["plan_share"]
          provider: Database["public"]["Enums"]["auth_provider"]
          push_kinds: NonNullable<Json>
          quiet_end: number
          quiet_start: number
          rank_badge_home: boolean
          rank_consent: boolean
          rank_month: string | null
          rank_net: number | null
          rank_pct: number | null
          send_intent_space: string | null
          side: Database["public"]["Enums"]["couple_side"] | null
          space_id: string | null
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
          version: number
          widget_goal_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_user"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_signup_v2: {
        Args: {
          p_marketing: boolean
          p_notify_email: string
          p_provider: Database["public"]["Enums"]["auth_provider"]
          p_versions: Json
        }
        Returns: {
          adult_confirmed_at: string | null
          allowance: number | null
          analytics_off: boolean
          app_seen_at: string | null
          asset_share_default: Database["public"]["Enums"]["asset_visibility"] | null
          avatar_path: string | null
          avatar_social_checked_at: string | null
          avatar_updated_at: string | null
          birth_day: number | null
          birth_month: number | null
          birth_year: number | null
          card_main: boolean | null
          created_at: string
          default_visibility: Database["public"]["Enums"]["asset_visibility"]
          deletion_requested_at: string | null
          employment: Database["public"]["Enums"]["employment"] | null
          id: string
          income_variable: boolean
          invest_answer: Database["public"]["Enums"]["invest_answer"] | null
          invest_answered_at: string | null
          is_internal_tester: boolean
          last_reconciled_at: string | null
          monthly_income: number | null
          nickname: string | null
          noti_prefs: NonNullable<Json>
          notify_email: string
          notify_email_source: Database["public"]["Enums"]["email_source"]
          onboarding_done_at: string | null
          onboarding_step: string | null
          other_income: number
          payday: number | null
          payday_last: boolean
          payday_none: boolean
          plan_share: Database["public"]["Enums"]["plan_share"]
          provider: Database["public"]["Enums"]["auth_provider"]
          push_kinds: NonNullable<Json>
          quiet_end: number
          quiet_start: number
          rank_badge_home: boolean
          rank_consent: boolean
          rank_month: string | null
          rank_net: number | null
          rank_pct: number | null
          send_intent_space: string | null
          side: Database["public"]["Enums"]["couple_side"] | null
          space_id: string | null
          status: Database["public"]["Enums"]["account_status"]
          updated_at: string
          version: number
          widget_goal_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_user"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_auto_lines: { Args: { p_checklist: string; p_today: string }; Returns: number }
      confirm_payday: { Args: { p_checklist: string }; Returns: number }
      create_inquiry: {
        Args: {
          p_attach?: Json
          p_body: string
          p_category: Database["public"]["Enums"]["inquiry_category"]
        }
        Returns: string
      }
      create_invite: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          expires_at: string
        }[]
      }
      cut_cycle: { Args: { p_day: number; p_owner: string; p_space: string }; Returns: undefined }
      cycle_date: { Args: { m: number; p_day: number; y: number }; Returns: string }
      cycle_day: { Args: { p_owner: string; p_space: string }; Returns: number }
      discard_prefill: { Args: Record<PropertyKey, never>; Returns: undefined }
      dismiss_home_task: { Args: { p_key: string; p_state?: string }; Returns: undefined }
      dismiss_month_us: { Args: { p_id: string }; Returns: undefined }
      distribute_money_in: { Args: { p_items: Json; p_money_in: string }; Returns: number }
      done_storage_move: { Args: { p_ids: number[] }; Returns: undefined }
      done_storage_purge: { Args: { p_ids: number[] }; Returns: undefined }
      drop_push_tokens: { Args: { p_tokens: string[] }; Returns: number }
      emergency_asset_add: { Args: { d: number; p_space: string }; Returns: undefined }
      end_access: { Args: { p_id: string }; Returns: undefined }
      end_sessions: { Args: { p_id?: string }; Returns: number }
      enqueue_mail: {
        Args: {
          p_capped: boolean
          p_dedupe: string
          p_html: string
          p_kind: string
          p_subject: string
          p_text: string
          p_topic: string
          p_user: string
        }
        Returns: boolean
      }
      ensure_my_space: { Args: Record<PropertyKey, never>; Returns: string }
      family_budget_ok: { Args: { p: Json }; Returns: boolean }
      finish_goal_use: { Args: { p_goal: string; p_spent: number }; Returns: number }
      finish_join: { Args: Record<PropertyKey, never>; Returns: undefined }
      finish_mail: {
        Args: { p_error?: string; p_id: string; p_message_id?: string }
        Returns: undefined
      }
      finish_unlink: { Args: { p_how: string; p_id: string }; Returns: undefined }
      flush_partner_changes: { Args: { p_now?: string }; Returns: number }
      goal_amount_visible: { Args: { p_goal: string }; Returns: boolean }
      goal_asset_sums: {
        Args: Record<PropertyKey, never>
        Returns: {
          goal_id: string
          n: number
          total: number
        }[]
      }
      goal_auto_achieve: { Args: { p_goal: string }; Returns: boolean }
      goal_checked_sums: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          goal_id: string
        }[]
      }
      goal_editable: { Args: { p_goal: string }; Returns: boolean }
      goal_is_together: { Args: { p_goal: string }; Returns: boolean }
      goal_lines_sync: { Args: { p_goal: string }; Returns: undefined }
      goal_mark_achieved: { Args: { p_actor: string; p_goal: string }; Returns: undefined }
      goal_move_reasons: {
        Args: { p_goal: string }
        Returns: {
          id: string
          reason: string
        }[]
      }
      goal_saved: { Args: { p_goal: string }; Returns: number }
      goal_saved_sums: {
        Args: Record<PropertyKey, never>
        Returns: {
          goal_id: string
          saved: number
        }[]
      }
      goal_story: {
        Args: { p_goal: string }
        Returns: {
          months: number
          together: number
        }[]
      }
      goal_visible: { Args: { p_goal: string }; Returns: boolean }
      html_esc: { Args: { t: string }; Returns: string }
      in_force_terms_version: { Args: { p_kind: string }; Returns: string }
      ingest_inquiry_mail: {
        Args: {
          p_attachments?: number
          p_body: string
          p_from: string
          p_message_id: string
          p_refs: string[]
          p_subject: string
        }
        Returns: Json
      }
      inquiry_is_about: { Args: { p_inquiry_no: string; p_user: string }; Returns: boolean }
      invest_answers: {
        Args: Record<PropertyKey, never>
        Returns: {
          mine: Database["public"]["Enums"]["invest_answer"]
          partner: Database["public"]["Enums"]["invest_answer"]
        }[]
      }
      invite_guard_hit: {
        Args: { p_key: string; p_kind: string; p_limit: number }
        Returns: boolean
      }
      invite_preview:
        | {
            Args: { p_code: string }
            Returns: {
              inviter_nickname: string
              status: string
            }[]
          }
        | {
            Args: { p_code: string; p_device: string }
            Returns: {
              inviter_nickname: string
              status: string
            }[]
          }
      is_admin_email_allowed: { Args: { p_email: string }; Returns: boolean }
      is_own_space_row: { Args: { p_owner: string; p_space_id: string }; Returns: boolean }
      is_space_member: { Args: { p_space_id: string }; Returns: boolean }
      join_context: { Args: Record<PropertyKey, never>; Returns: Json }
      join_moving_records: { Args: { p_code: string; p_vis?: Json }; Returns: string }
      join_saving_offer: { Args: Record<PropertyKey, never>; Returns: Json }
      join_saving_start: { Args: { p_amount: number }; Returns: Json }
      join_saving_target: {
        Args: { p_user: string }
        Returns: {
          bundle_id: string
          goal_id: string
          name: string
        }[]
      }
      join_space: { Args: { p_code: string }; Returns: string }
      joining_space: { Args: Record<PropertyKey, never>; Returns: string }
      joint_merge_space: { Args: { p_space: string }; Returns: undefined }
      joint_only_convert: { Args: Record<PropertyKey, never>; Returns: undefined }
      jwt_aal: { Args: Record<PropertyKey, never>; Returns: string }
      jwt_email_link_login: { Args: Record<PropertyKey, never>; Returns: boolean }
      kick_holidays: { Args: Record<PropertyKey, never>; Returns: boolean }
      kick_mail: { Args: Record<PropertyKey, never>; Returns: boolean }
      kick_purge: { Args: Record<PropertyKey, never>; Returns: boolean }
      kick_push: { Args: Record<PropertyKey, never>; Returns: boolean }
      ko_batchim: { Args: { w: string }; Returns: boolean }
      ko_is: { Args: { w: string }; Returns: string }
      ko_obj: { Args: { w: string }; Returns: string }
      ko_subj: { Args: { w: string }; Returns: string }
      kst_today: { Args: Record<PropertyKey, never>; Returns: string }
      last_unlinked_partner: { Args: { p_user: string }; Returns: string }
      late_check_until: { Args: { p_checklist: string }; Returns: string }
      line_owner_ok: { Args: { p_owner: string }; Returns: boolean }
      lock_idle_admins: { Args: Record<PropertyKey, never>; Returns: number }
      log_money_in: {
        Args: {
          p_amount: number
          p_kind?: Database["public"]["Enums"]["money_in_kind"]
          p_received_on?: string
        }
        Returns: string
      }
      log_partner_change:
        | {
            Args: {
              p_after: string
              p_before: string
              p_field: string
              p_noun: string
              p_ref: string
              p_space: string
              p_target: string
              p_topic: string
              p_urgent: boolean
            }
            Returns: undefined
          }
        | {
            Args: {
              p_after: string
              p_after_raw: Json
              p_before: string
              p_before_raw: Json
              p_field: string
              p_noun: string
              p_ref: string
              p_space: string
              p_target: string
              p_topic: string
              p_urgent: boolean
            }
            Returns: undefined
          }
      log_split_changes: { Args: { p_old: Json; p_split: string }; Returns: undefined }
      login_move_apply: { Args: { p: Json; p_approval: string }; Returns: undefined }
      login_move_check: { Args: { p_new: string; p_user: string }; Returns: undefined }
      login_state: {
        Args: { p_provider?: Database["public"]["Enums"]["auth_provider"] }
        Returns: Json
      }
      mail_blocked: { Args: { p_email: string }; Returns: boolean }
      mail_missed_notifications: { Args: { p_now?: string }; Returns: number }
      make_checklist: {
        Args: { p_owner: string; p_space: string; p_today?: string }
        Returns: string
      }
      mark_note_paid: { Args: { p_note: string; p_subtract: boolean }; Returns: string }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      mark_social_avatar_checked: { Args: Record<PropertyKey, never>; Returns: undefined }
      mask_email: { Args: { e: string }; Returns: string }
      md_label: { Args: { d: string }; Returns: string }
      metric_couple_month: {
        Args: { p_month: string; p_space: string }
        Returns: {
          confirmed: boolean
          manual: boolean
          saved: boolean
        }[]
      }
      metric_ratio: { Args: { p_den: number; p_num: number }; Returns: Json }
      money_in_delete: { Args: { p_id: string }; Returns: undefined }
      money_in_joint_auto: { Args: { p_source: string; p_space: string }; Returns: boolean }
      money_in_period: { Args: { p_today?: string; p_user?: string }; Returns: Json }
      money_in_restore: { Args: { p_id: string }; Returns: undefined }
      money_in_set: {
        Args: {
          p_amount?: number
          p_id: string
          p_kind?: Database["public"]["Enums"]["money_in_kind"]
          p_received_on?: string
        }
        Returns: undefined
      }
      money_in_visible: { Args: { p_owner: string }; Returns: boolean }
      month_us_build: { Args: { p_today: string; p_user: string }; Returns: string }
      month_us_build_key: {
        Args: { p_key: string; p_today: string; p_user: string }
        Returns: string
      }
      month_us_card: { Args: { p_today?: string }; Returns: Json }
      month_us_for: { Args: { p_user: string }; Returns: boolean }
      month_us_saved: {
        Args: { p_user: string }
        Returns: {
          cnt: number
          total: number
        }[]
      }
      move_goal: { Args: { p_amount: number; p_goal: string; p_kind: string }; Returns: string }
      move_goal_saved: { Args: { p_goal: string; p_to: string }; Returns: number }
      move_owned_rows: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: undefined
      }
      my_login_email: { Args: Record<PropertyKey, never>; Returns: string }
      my_mail_bounced: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_manage_style: {
        Args: Record<PropertyKey, never>
        Returns: {
          manager_user_id: string
          salary_mode: Database["public"]["Enums"]["salary_mode"]
          shared_living: boolean
          shared_saving: boolean
          style: string
        }[]
      }
      my_notice_history: { Args: { p_platform: string; p_version?: string }; Returns: Json }
      my_notices: { Args: { p_platform: string; p_version?: string }; Returns: Json }
      my_reconnect_ok: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_sessions: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          current: boolean
          id: string
          last_used_at: string
          user_agent: string
        }[]
      }
      my_unlink: {
        Args: Record<PropertyKey, never>
        Returns: {
          cancelled_at: string | null
          confirmed_at: string | null
          counter: Json | null
          counter_at: string | null
          deadline: string
          final_plan: Json | null
          how: string | null
          id: string
          partner_id: string | null
          plan: NonNullable<Json>
          ratio: number
          reconnect_answer: string | null
          reconnect_at: string | null
          reconnect_by: string | null
          reconnect_until: string | null
          reconnected_at: string | null
          requested_at: string
          requested_by: string
          space_id: string
          status: string
        }[]
        SetofOptions: {
          from: "*"
          to: "couple_unlink"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_uploaded_photo: { Args: { p_path: string }; Returns: boolean }
      net_worth_history: {
        Args: { p_months?: number }
        Returns: {
          expected: number
          month: string
          net: number
        }[]
      }
      networth_rank_pair: { Args: Record<PropertyKey, never>; Returns: Json }
      networth_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      next_base_after: { Args: { d: string; day: number; last: boolean }; Returns: string }
      note_device: {
        Args: { p_install: string; p_platform: string; p_version: string }
        Returns: undefined
      }
      note_login: { Args: Record<PropertyKey, never>; Returns: boolean }
      note_mail_event: { Args: { p_email: string; p_kind: string }; Returns: number }
      noti_always_mail: { Args: { p_kind: string }; Returns: boolean }
      noti_hidden_here: { Args: { p_kind: string; p_target: string }; Returns: boolean }
      noti_inapp_only: { Args: { p_kind: string }; Returns: boolean }
      noti_lock_generic: { Args: { p_kind: string }; Returns: boolean }
      noti_mail_body: {
        Args: { p_body: string; p_title: string }
        Returns: {
          body_html: string
          body_text: string
        }[]
      }
      noti_push_body_hidden: { Args: { p_kind: string }; Returns: boolean }
      noti_send_window: { Args: { p_quiet_end: number; p_quiet_start: number }; Returns: string }
      notice_target_valid: { Args: { p: Json }; Returns: boolean }
      notice_user_match: {
        Args: {
          p_now?: string
          p_platform?: string
          p_platforms: string[]
          p_target: Json
          p_user: string
          p_version?: string
        }
        Returns: boolean
      }
      notify: {
        Args: {
          p_actor: string
          p_body: string
          p_dedupe: string
          p_icon: string
          p_kind: string
          p_push_hidden?: boolean
          p_push_title?: string
          p_space: string
          p_target: string
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      notify_my_allowance: { Args: { p_owner: string; p_space: string }; Returns: undefined }
      nudge_starter: { Args: Record<PropertyKey, never>; Returns: string }
      onboarding_reset_plan: { Args: Record<PropertyKey, never>; Returns: undefined }
      partner_asset_sums: {
        Args: Record<PropertyKey, never>
        Returns: {
          grp: string
          n: number
          principal_total: number
          side: Database["public"]["Enums"]["asset_side"]
          total: number
        }[]
      }
      partner_birth_year: { Args: Record<PropertyKey, never>; Returns: number }
      partner_birthday: {
        Args: Record<PropertyKey, never>
        Returns: {
          day: number
          month: number
        }[]
      }
      partner_change_group: {
        Args: { p_notification: string }
        Returns: {
          actor_id: string
          after_raw: Json
          before_raw: Json
          created_at: string
          field: string
          ids: number[]
          noun: string
          ok: boolean
          ref_id: string
          space_id: string
          target: string
          topic: string
        }[]
      }
      partner_change_line: {
        Args: {
          p_after: string
          p_before: string
          p_field: string
          p_noun: string
          p_topic: string
        }
        Returns: string
      }
      partner_change_now: {
        Args: { p_field: string; p_ref: string; p_space: string; p_topic: string }
        Returns: Json
      }
      partner_change_title: {
        Args: { p_noun: string; p_topic: string; who: string }
        Returns: string
      }
      partner_plan_view: { Args: { p_viewer?: string }; Returns: Json }
      partner_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          allowance: number
          employment: Database["public"]["Enums"]["employment"]
          id: string
          income_variable: boolean
          monthly_income: number
          nickname: string
          other_income: number
          payday: number
          payday_last: boolean
          side: Database["public"]["Enums"]["couple_side"]
        }[]
      }
      pay_auto_income: { Args: { p_checklist: string }; Returns: number }
      pay_line_mine: {
        Args: { p_kind: string; p_owner: string; p_space: string; p_uid: string; p_user: string }
        Returns: boolean
      }
      pay_line_noun: {
        Args: {
          p_goal: string
          p_kind: Database["public"]["Enums"]["split_line_kind"]
          p_name: string
        }
        Returns: string
      }
      payday_in: {
        Args: {
          m: number
          shift: boolean
          u: Omit<
            Database["public"]["Tables"]["app_user"]["Row"],
            Database["public"]["Tables"]["app_user"]["ComputedFields"]
          >
          y: number
        }
        Returns: string
      }
      peer_median: { Args: { p_birth_year: number }; Returns: Json }
      pending_terms: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          version: string
        }[]
      }
      plan_row_visible: {
        Args: {
          p_kind: Database["public"]["Enums"]["split_line_kind"]
          p_owner: string
          p_space: string
        }
        Returns: boolean
      }
      progress_hero: {
        Args: { p_user: string }
        Returns: {
          goal_id: string
          name: string
          pct: number
        }[]
      }
      propose_split: {
        Args: { p_monthly_total: number; p_name: string; p_rule: string; p_share_mine?: number }
        Returns: string
      }
      purge_abandoned_signups: { Args: { p_now?: string }; Returns: number }
      purge_app_devices: { Args: Record<PropertyKey, never>; Returns: undefined }
      purge_deleted_accounts: { Args: Record<PropertyKey, never>; Returns: undefined }
      purge_left_spaces: { Args: Record<PropertyKey, never>; Returns: number }
      purge_notifications: { Args: Record<PropertyKey, never>; Returns: number }
      purge_old_trash: { Args: Record<PropertyKey, never>; Returns: undefined }
      purge_proxy_entries: { Args: { p_today?: string }; Returns: number }
      purge_trash: { Args: { p_id?: string; p_kind?: string }; Returns: number }
      purge_unlinked_spaces: { Args: Record<PropertyKey, never>; Returns: undefined }
      push_kind_key: { Args: { p_kind: string }; Returns: string }
      push_kind_on: { Args: { p_kind: string; p_kinds: Json }; Returns: boolean }
      push_wanted: { Args: { p_prefs: Json; p_topic: string }; Returns: boolean }
      rank_age_band: { Args: { p_birth_year: number; p_year: number }; Returns: string }
      rank_pair_consented: { Args: { p_space: string }; Returns: boolean }
      rank_top_pct: { Args: { p_net: number }; Returns: number }
      raw_of: { Args: { v: unknown }; Returns: Json }
      read_won: { Args: { v: number }; Returns: string }
      recalc_send_line: { Args: { p_space: string }; Returns: undefined }
      recent_goal_changes: {
        Args: Record<PropertyKey, never>
        Returns: {
          actor_id: string
          created_at: string
          field: string
          goal_id: string
        }[]
      }
      reconcile_savings: { Args: { p_items: Json }; Returns: number }
      reconnect_ok: { Args: { p_id: string }; Returns: boolean }
      record_care: {
        Args: {
          p_amount: number
          p_care: string
          p_gift_name: string
          p_gifts: string[]
          p_memo: string
          p_move: number
          p_on: string
          p_paid_from: Database["public"]["Enums"]["paid_from"]
        }
        Returns: Json
      }
      record_rank_view: { Args: { p_paid_by_ad?: boolean }; Returns: Json }
      register_push_device: {
        Args: { p_app_version?: string; p_platform: string; p_token: string }
        Returns: undefined
      }
      renew_invite: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          expires_at: string
        }[]
      }
      request_account_deletion: { Args: Record<PropertyKey, never>; Returns: string }
      request_mode_change: {
        Args: {
          p_manager: string
          p_phrase?: string
          p_shared_living: boolean
          p_shared_saving: boolean
        }
        Returns: string
      }
      request_rank_consent: { Args: Record<PropertyKey, never>; Returns: string }
      request_reconnect: { Args: Record<PropertyKey, never>; Returns: undefined }
      request_unlink: { Args: { p_confirm: string }; Returns: string }
      resolve_manage_style: {
        Args: { p_manager: string; p_shared_living: boolean; p_shared_saving: boolean }
        Returns: {
          manager: string
          salary_mode: Database["public"]["Enums"]["salary_mode"]
          style: string
        }[]
      }
      restore_trash: { Args: { p_id: string; p_kind: string }; Returns: string }
      revert_partner_change: { Args: { p_notification: string }; Returns: number }
      revertible_notifications: { Args: Record<PropertyKey, never>; Returns: string[] }
      round10k: { Args: { v: number }; Returns: number }
      run_access_expiry: { Args: Record<PropertyKey, never>; Returns: undefined }
      run_cycle_checklists: { Args: { p_today?: string }; Returns: number }
      run_unlink_deadlines: { Args: Record<PropertyKey, never>; Returns: undefined }
      salary_change_day: { Args: { p_month: string; p_user: string }; Returns: string }
      save_api_holidays: { Args: { p_rows: Json; p_years: number[] }; Returns: number }
      save_split: { Args: { p_lines: Json; p_owner?: string }; Returns: string }
      saving_adjust_title: {
        Args: { p_kind: string; p_reason: Database["public"]["Enums"]["goal_move_reason"] }
        Returns: string
      }
      saving_after_change: { Args: { p_goal: string }; Returns: undefined }
      saving_item_editable: { Args: { p_goal: string }; Returns: undefined }
      saving_item_keep: { Args: { p_goal: string }; Returns: undefined }
      saving_item_reopen: { Args: { p_goal: string }; Returns: undefined }
      saving_item_retarget: { Args: { p_goal: string; p_target: number }; Returns: undefined }
      saving_item_stop: { Args: { p_goal: string }; Returns: undefined }
      saving_item_unkeep: {
        Args: { p_deadline?: string; p_goal: string; p_target: number }
        Returns: undefined
      }
      saving_note_editable: { Args: { p_bundle: string; p_goal: string }; Returns: boolean }
      saving_note_visible: { Args: { p_bundle: string; p_goal: string }; Returns: boolean }
      saving_owner_hidden: { Args: { p_owner: string; p_space: string }; Returns: boolean }
      saving_unachieve: { Args: { p_goal: string }; Returns: undefined }
      schedule_salary_change: {
        Args: { p_amount: number; p_from: string; p_until?: string }
        Returns: string
      }
      sell_asset: {
        Args: { p_asset: string; p_received: number; p_remain?: number; p_to?: string }
        Returns: number
      }
      send_desktop_link: { Args: Record<PropertyKey, never>; Returns: boolean }
      send_evening_notifications: { Args: { p_today?: string }; Returns: number }
      send_month_us: { Args: { p_today?: string }; Returns: number }
      send_morning_notifications: { Args: { p_today?: string }; Returns: number }
      send_note_reminders: { Args: { p_today?: string }; Returns: number }
      send_notice_mails: { Args: { p_now?: string }; Returns: number }
      send_progress_news: { Args: { p_today?: string }; Returns: number }
      send_weekly_summary: { Args: { p_today?: string }; Returns: number }
      server_track: {
        Args: { p_name: string; p_props: Json; p_space: string; p_user: string }
        Returns: undefined
      }
      set_asset_share_default: {
        Args: { p_vis: Database["public"]["Enums"]["asset_visibility"] }
        Returns: undefined
      }
      set_avatar: { Args: { p_path?: string }; Returns: undefined }
      set_checklist_done: { Args: { p_done: boolean; p_key: string }; Returns: undefined }
      set_goal_photo: {
        Args: { p_goal: string; p_path?: string; p_size?: number }
        Returns: undefined
      }
      set_goal_preset: { Args: { p_goal: string; p_preset: string }; Returns: undefined }
      set_join_salary_mode: {
        Args: { p_mode: Database["public"]["Enums"]["salary_mode"] }
        Returns: undefined
      }
      set_joint_cycle_day: { Args: { p_day: number }; Returns: undefined }
      set_payday_income: { Args: { p_amount: number; p_checklist: string }; Returns: string }
      set_rank_consent: { Args: { p_on: boolean }; Returns: undefined }
      set_salary_mode: {
        Args: { p_mode: Database["public"]["Enums"]["salary_mode"] }
        Returns: undefined
      }
      settle_matured: {
        Args: { p_asset: string; p_new_date?: string; p_to?: string }
        Returns: undefined
      }
      shifted_cycle_date: {
        Args: { m: number; p_day: number; p_space: string; y: number }
        Returns: string
      }
      space_avatars: {
        Args: Record<PropertyKey, never>
        Returns: {
          path: string
          updated_at: string
          user_id: string
        }[]
      }
      space_goals: {
        Args: Record<PropertyKey, never>
        Returns: {
          achieved_at: string | null
          achieved_seen: string[]
          after_marriage: boolean
          amount_estimated: boolean
          bundle_id: string | null
          closed_at: string | null
          created_at: string
          created_by: string | null
          deadline: string | null
          deadline_estimated: boolean
          deleted_at: string | null
          deleted_by: string | null
          details: NonNullable<Json>
          freed_lines: NonNullable<Json>
          id: string
          kind: Database["public"]["Enums"]["goal_kind"]
          name: string
          other_held: number
          owner: Database["public"]["Enums"]["goal_owner"]
          owner_user_id: string | null
          photo_path: string | null
          photo_preset: string | null
          priority: number
          space_id: string
          start_saved: number
          status: Database["public"]["Enums"]["goal_status"]
          target_amount: number | null
          template: string
          updated_at: string
          updated_by: string | null
          version: number
          visibility: string
        }[]
        SetofOptions: {
          from: "*"
          to: "goal"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      split_amount_ok: { Args: { p: number }; Returns: boolean }
      split_editable: {
        Args: { p_split: string }
        Returns: {
          checklist_from: string | null
          created_at: string
          id: string
          owner_user_id: string | null
          space_id: string
          updated_at: string
          updated_by: string | null
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "salary_split"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      split_line_add: {
        Args: {
          p_amount: number
          p_category?: string
          p_kind: Database["public"]["Enums"]["split_line_kind"]
          p_name?: string
          p_sort?: number
          p_split: string
          p_user?: string
        }
        Returns: string
      }
      split_line_delete: { Args: { p_line: string }; Returns: undefined }
      split_line_set: {
        Args: { p_amount?: number; p_category?: string; p_line: string; p_name?: string }
        Returns: undefined
      }
      split_line_set_owner: { Args: { p_line: string; p_owner: string }; Returns: undefined }
      split_line_visible: {
        Args: {
          p_kind: Database["public"]["Enums"]["split_line_kind"]
          p_space: string
          p_split: string
        }
        Returns: boolean
      }
      split_lines_configure: { Args: { p_items: Json }; Returns: undefined }
      split_lines_json: {
        Args: { p_amount?: number; p_line?: string; p_split: string }
        Returns: Json
      }
      split_reorder: { Args: { p_ids: string[]; p_split: string }; Returns: undefined }
      split_touch: { Args: { p_split: string }; Returns: undefined }
      start_after_unlink: { Args: Record<PropertyKey, never>; Returns: undefined }
      start_checklist: { Args: { p_owner?: string }; Returns: string }
      start_new_invite: { Args: Record<PropertyKey, never>; Returns: undefined }
      stop_access: { Args: { p_id: string }; Returns: undefined }
      sync_checklist: { Args: { p_split: string }; Returns: undefined }
      sync_dating_care: { Args: { p_space: string }; Returns: undefined }
      sync_wedding_care: { Args: { p_space: string }; Returns: undefined }
      touch_app: { Args: Record<PropertyKey, never>; Returns: undefined }
      track_noti_sent: {
        Args: { p_channel: string; p_kind: string; p_space: string; p_user: string }
        Returns: undefined
      }
      trash_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          deleted_at: string
          deleted_by: string
          id: string
          kind: string
          name: string
          sub: string
        }[]
      }
      undo_goal_move: { Args: { p_id: string }; Returns: undefined }
      undo_saving_adjust: { Args: { p_move: string }; Returns: undefined }
      unlink_partner_name: { Args: Record<PropertyKey, never>; Returns: string }
      unpay_saving_note: { Args: { p_note: string }; Returns: undefined }
      unregister_push_device: { Args: { p_token: string }; Returns: undefined }
      update_care_record: {
        Args: {
          p_amount: number
          p_gift_name: string
          p_gifts: string[]
          p_memo: string
          p_record: string
        }
        Returns: Json
      }
      version_below: { Args: { p_min: string; p_version: string }; Returns: boolean }
      weekly_mail_body: {
        Args: { p_actor: string; p_receiver: string; p_today: string }
        Returns: {
          body_html: string
          body_text: string
        }[]
      }
      won_band: { Args: { v: number }; Returns: string }
      ym_label: { Args: { d: string }; Returns: string }
    }
    Enums: {
      account_mode: "single" | "roles"
      account_role: "living" | "goal_fund" | "emergency" | "personal" | "wedding"
      account_status: "active" | "deletion_requested" | "deleted"
      admin_role: "super" | "ops" | "cs" | "analyst"
      asset_owner: "joint" | "person"
      asset_side: "asset" | "debt"
      asset_status: "held" | "sold" | "matured"
      asset_visibility: "all" | "sum" | "private"
      auth_provider: "kakao" | "google" | "apple"
      big_expense_how: "from_goal" | "exception"
      care_carer: "groom" | "bride" | "together"
      care_category: "family" | "couple" | "wedding"
      care_date_rule: "solar_yearly" | "lunar_yearly" | "once"
      care_status: "todo" | "preparing" | "done"
      child_plan: "within_1y" | "in_1_3y" | "after_3y" | "none" | "unsure"
      consent_kind:
        | "terms"
        | "privacy"
        | "space_sharing"
        | "family_info"
        | "photo"
        | "marketing"
        | "analytics"
        | "peer_stats"
      consent_source:
        | "signup"
        | "prefill_review"
        | "care_day_first"
        | "settings"
        | "peer_stats_page"
        | "reconsent"
      couple_side: "groom" | "bride"
      couple_state: "not_joined" | "connected" | "unlink_pending" | "solo"
      email_source: "provider" | "manual"
      employment: "regular" | "contract" | "freelance" | "resting"
      expense_burden: "shared" | "personal"
      family_relation: "parent" | "grandparent" | "sibling" | "sibling_spouse" | "nephew" | "other"
      goal_kind: "once" | "yearly" | "monthly"
      goal_move_reason: "fix" | "used" | "interest" | "reconcile" | "note_paid" | "custom" | "auto"
      goal_owner: "together" | "me" | "partner"
      goal_status: "active" | "delayed" | "achieved" | "used" | "paused" | "wrapping_up"
      goal_use_source: "care" | "wedding" | "yearly" | "close" | "achieved" | "move"
      holiday_kind: "holiday" | "substitute" | "temporary"
      holiday_source: "api" | "admin"
      housing: "jeonse" | "monthly_rent" | "own" | "parents" | "none"
      income_kind: "side_job" | "rent" | "support"
      inquiry_category: "account" | "couple" | "calc" | "sync" | "billing" | "privacy" | "etc"
      inquiry_status: "received" | "in_progress" | "waiting_user" | "done"
      invest_answer: "keep" | "some" | "active" | "unsure"
      marriage_status: "married" | "engaged" | "undecided" | "dating" | "living_together"
      money_in_kind: "salary" | "bonus" | "family" | "work" | "refund" | "etc"
      month_close_status: "draft" | "done"
      newlywed_home: "have" | "before" | "after" | "parents"
      paid_from: "goal_fund" | "living" | "personal" | "wedding_account" | "personal_support"
      plan_line_kind: "split" | "emergency_to_living" | "goal_to_living"
      plan_line_state: "pending" | "done"
      plan_line_target: "account" | "goal"
      plan_share: "all" | "saving_only" | "done_only"
      plan_status: "created" | "splitting" | "closing" | "closed" | "skipped"
      prep_money_mode: "separate" | "together"
      proposal_response: "like" | "oppose" | "differently"
      proposal_status:
        "open" | "applied" | "held" | "withdrawn" | "expired" | "reverted" | "superseded"
      salary_mode: "separate" | "joint"
      split_line_kind:
        "saving" | "fixed" | "living" | "allowance" | "custom" | "send" | "shared_account"
      split_mode: "half" | "income" | "custom"
      todo_status: "pending" | "snoozed" | "done"
      wedding_payer: "us" | "groom" | "bride" | "family"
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_mode: ["single", "roles"],
      account_role: ["living", "goal_fund", "emergency", "personal", "wedding"],
      account_status: ["active", "deletion_requested", "deleted"],
      admin_role: ["super", "ops", "cs", "analyst"],
      asset_owner: ["joint", "person"],
      asset_side: ["asset", "debt"],
      asset_status: ["held", "sold", "matured"],
      asset_visibility: ["all", "sum", "private"],
      auth_provider: ["kakao", "google", "apple"],
      big_expense_how: ["from_goal", "exception"],
      care_carer: ["groom", "bride", "together"],
      care_category: ["family", "couple", "wedding"],
      care_date_rule: ["solar_yearly", "lunar_yearly", "once"],
      care_status: ["todo", "preparing", "done"],
      child_plan: ["within_1y", "in_1_3y", "after_3y", "none", "unsure"],
      consent_kind: [
        "terms",
        "privacy",
        "space_sharing",
        "family_info",
        "photo",
        "marketing",
        "analytics",
        "peer_stats",
      ],
      consent_source: [
        "signup",
        "prefill_review",
        "care_day_first",
        "settings",
        "peer_stats_page",
        "reconsent",
      ],
      couple_side: ["groom", "bride"],
      couple_state: ["not_joined", "connected", "unlink_pending", "solo"],
      email_source: ["provider", "manual"],
      employment: ["regular", "contract", "freelance", "resting"],
      expense_burden: ["shared", "personal"],
      family_relation: ["parent", "grandparent", "sibling", "sibling_spouse", "nephew", "other"],
      goal_kind: ["once", "yearly", "monthly"],
      goal_move_reason: ["fix", "used", "interest", "reconcile", "note_paid", "custom", "auto"],
      goal_owner: ["together", "me", "partner"],
      goal_status: ["active", "delayed", "achieved", "used", "paused", "wrapping_up"],
      goal_use_source: ["care", "wedding", "yearly", "close", "achieved", "move"],
      holiday_kind: ["holiday", "substitute", "temporary"],
      holiday_source: ["api", "admin"],
      housing: ["jeonse", "monthly_rent", "own", "parents", "none"],
      income_kind: ["side_job", "rent", "support"],
      inquiry_category: ["account", "couple", "calc", "sync", "billing", "privacy", "etc"],
      inquiry_status: ["received", "in_progress", "waiting_user", "done"],
      invest_answer: ["keep", "some", "active", "unsure"],
      marriage_status: ["married", "engaged", "undecided", "dating", "living_together"],
      money_in_kind: ["salary", "bonus", "family", "work", "refund", "etc"],
      month_close_status: ["draft", "done"],
      newlywed_home: ["have", "before", "after", "parents"],
      paid_from: ["goal_fund", "living", "personal", "wedding_account", "personal_support"],
      plan_line_kind: ["split", "emergency_to_living", "goal_to_living"],
      plan_line_state: ["pending", "done"],
      plan_line_target: ["account", "goal"],
      plan_share: ["all", "saving_only", "done_only"],
      plan_status: ["created", "splitting", "closing", "closed", "skipped"],
      prep_money_mode: ["separate", "together"],
      proposal_response: ["like", "oppose", "differently"],
      proposal_status: [
        "open",
        "applied",
        "held",
        "withdrawn",
        "expired",
        "reverted",
        "superseded",
      ],
      salary_mode: ["separate", "joint"],
      split_line_kind: [
        "saving",
        "fixed",
        "living",
        "allowance",
        "custom",
        "send",
        "shared_account",
      ],
      split_mode: ["half", "income", "custom"],
      todo_status: ["pending", "snoozed", "done"],
      wedding_payer: ["us", "groom", "bride", "family"],
    },
  },
} as const
