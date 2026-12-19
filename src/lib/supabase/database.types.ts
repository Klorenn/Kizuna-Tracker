export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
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
      admin_actions: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          detail: string | null
          id: string
          target_user_id: string
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          detail?: string | null
          id?: string
          target_user_id: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          detail?: string | null
          id?: string
          target_user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          announcement_active: boolean
          announcement_text: string | null
          announcement_tone: string
          id: boolean
          maintenance: boolean
          maintenance_message: string | null
          min_android_version: string | null
          signups_open: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          announcement_active?: boolean
          announcement_text?: string | null
          announcement_tone?: string
          id?: boolean
          maintenance?: boolean
          maintenance_message?: string | null
          min_android_version?: string | null
          signups_open?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          announcement_active?: boolean
          announcement_text?: string | null
          announcement_tone?: string
          id?: boolean
          maintenance?: boolean
          maintenance_message?: string | null
          min_android_version?: string | null
          signups_open?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      body_weights: {
        Row: {
          created_at: string
          id: string
          measured_on: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          created_at?: string
          id?: string
          measured_on: string
          user_id: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          id?: string
          measured_on?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "body_weights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "body_weights_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      books: {
        Row: {
          author: string | null
          created_at: string
          finished_on: string | null
          id: string
          status: string
          title: string
          total_pages: number | null
          user_id: string
        }
        Insert: {
          author?: string | null
          created_at?: string
          finished_on?: string | null
          id?: string
          status?: string
          title: string
          total_pages?: number | null
          user_id: string
        }
        Update: {
          author?: string | null
          created_at?: string
          finished_on?: string | null
          id?: string
          status?: string
          title?: string
          total_pages?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "books_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "books_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cardio_entries: {
        Row: {
          checkin_id: string
          created_at: string
          distance_m: number
          duration_s: number
          effort: number | null
          habit_id: string
          id: string
          kind: string
          local_date: string
          note: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          checkin_id: string
          created_at?: string
          distance_m: number
          duration_s: number
          effort?: number | null
          habit_id: string
          id?: string
          kind: string
          local_date: string
          note?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          checkin_id?: string
          created_at?: string
          distance_m?: number
          duration_s?: number
          effort?: number | null
          habit_id?: string
          id?: string
          kind?: string
          local_date?: string
          note?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cardio_entries_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cardio_entries_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cardio_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cardio_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_item_results: {
        Row: {
          challenge_id: string
          created_at: string
          done: number
          id: string
          item_id: string
          met: boolean
          needed: number
          period_start: string
          player_id: string
        }
        Insert: {
          challenge_id: string
          created_at?: string
          done: number
          id?: string
          item_id: string
          met: boolean
          needed: number
          period_start: string
          player_id: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          done?: number
          id?: string
          item_id?: string
          met?: boolean
          needed?: number
          period_start?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_item_results_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_item_results_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "challenge_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_item_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_item_results_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_items: {
        Row: {
          accepted_at: string | null
          challenge_id: string
          created_at: string
          creator_habit_id: string | null
          id: string
          position: number
          proposed_by: string
          requires_photo: boolean
          rival_habit_id: string | null
          starts_on: string | null
          status: string
          target_per_week: number | null
        }
        Insert: {
          accepted_at?: string | null
          challenge_id: string
          created_at?: string
          creator_habit_id?: string | null
          id?: string
          position: number
          proposed_by: string
          requires_photo?: boolean
          rival_habit_id?: string | null
          starts_on?: string | null
          status?: string
          target_per_week?: number | null
        }
        Update: {
          accepted_at?: string | null
          challenge_id?: string
          created_at?: string
          creator_habit_id?: string | null
          id?: string
          position?: number
          proposed_by?: string
          requires_photo?: boolean
          rival_habit_id?: string | null
          starts_on?: string | null
          status?: string
          target_per_week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "challenge_items_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_items_creator_habit_id_fkey"
            columns: ["creator_habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_items_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_items_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_items_rival_habit_id_fkey"
            columns: ["rival_habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_periods: {
        Row: {
          challenge_id: string
          closed_at: string | null
          created_at: string
          id: string
          period_end: string
          period_start: string
        }
        Insert: {
          challenge_id: string
          closed_at?: string | null
          created_at?: string
          id?: string
          period_end: string
          period_start: string
        }
        Update: {
          challenge_id?: string
          closed_at?: string | null
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_periods_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          cancel_requested_by: string | null
          cancelled_at: string | null
          created_at: string
          creator_habit_id: string
          creator_id: string
          fine_amount: number
          frequency_type: string
          id: string
          requires_photo: boolean
          rival_habit_id: string | null
          rival_id: string
          settled_at: string | null
          stake_note: string | null
          starts_on: string | null
          status: string
          target_per_week: number | null
          timezone: string
          weeks: number
        }
        Insert: {
          cancel_requested_by?: string | null
          cancelled_at?: string | null
          created_at?: string
          creator_habit_id: string
          creator_id: string
          fine_amount: number
          frequency_type: string
          id?: string
          requires_photo?: boolean
          rival_habit_id?: string | null
          rival_id: string
          settled_at?: string | null
          stake_note?: string | null
          starts_on?: string | null
          status?: string
          target_per_week?: number | null
          timezone: string
          weeks: number
        }
        Update: {
          cancel_requested_by?: string | null
          cancelled_at?: string | null
          created_at?: string
          creator_habit_id?: string
          creator_id?: string
          fine_amount?: number
          frequency_type?: string
          id?: string
          requires_photo?: boolean
          rival_habit_id?: string | null
          rival_id?: string
          settled_at?: string | null
          stake_note?: string | null
          starts_on?: string | null
          status?: string
          target_per_week?: number | null
          timezone?: string
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "challenges_cancel_requested_by_fkey"
            columns: ["cancel_requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_cancel_requested_by_fkey"
            columns: ["cancel_requested_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_creator_habit_id_fkey"
            columns: ["creator_habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_creator_id_fkey"
            columns: ["creator_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_rival_habit_id_fkey"
            columns: ["rival_habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_rival_id_fkey"
            columns: ["rival_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenges_rival_id_fkey"
            columns: ["rival_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_items: {
        Row: {
          created_at: string
          habit_id: string
          id: string
          is_duplicate: boolean
          item_id: string
          local_date: string
          photo_path: string | null
          photo_sha256: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          habit_id: string
          id?: string
          is_duplicate?: boolean
          item_id: string
          local_date: string
          photo_path?: string | null
          photo_sha256?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          habit_id?: string
          id?: string
          is_duplicate?: boolean
          item_id?: string
          local_date?: string
          photo_path?: string | null
          photo_sha256?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkin_items_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkin_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "habit_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkin_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkin_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkin_reactions: {
        Row: {
          checkin_id: string
          created_at: string
          emoji: string
          user_id: string
        }
        Insert: {
          checkin_id: string
          created_at?: string
          emoji: string
          user_id: string
        }
        Update: {
          checkin_id?: string
          created_at?: string
          emoji?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkin_reactions_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkin_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkin_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      checkins: {
        Row: {
          created_at: string
          habit_id: string
          id: string
          is_duplicate: boolean
          local_date: string
          photo_path: string | null
          photo_sha256: string | null
          reject_reason: string | null
          rejected_at: string | null
          rejected_by: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          habit_id: string
          id?: string
          is_duplicate?: boolean
          local_date: string
          photo_path?: string | null
          photo_sha256?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          habit_id?: string
          id?: string
          is_duplicate?: boolean
          local_date?: string
          photo_path?: string | null
          photo_sha256?: string | null
          reject_reason?: string | null
          rejected_at?: string | null
          rejected_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkins_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      client_errors: {
        Row: {
          app_version: string | null
          bucket: string
          count: number
          created_at: string
          fingerprint: string
          id: string
          kind: string
          last_seen_at: string
          message: string
          release: string | null
          stack: string | null
          ua_kind: string
          url_path: string
          user_id: string | null
        }
        Insert: {
          app_version?: string | null
          bucket?: string
          count?: number
          created_at?: string
          fingerprint: string
          id?: string
          kind: string
          last_seen_at?: string
          message: string
          release?: string | null
          stack?: string | null
          ua_kind: string
          url_path?: string
          user_id?: string | null
        }
        Update: {
          app_version?: string | null
          bucket?: string
          count?: number
          created_at?: string
          fingerprint?: string
          id?: string
          kind?: string
          last_seen_at?: string
          message?: string
          release?: string | null
          stack?: string | null
          ua_kind?: string
          url_path?: string
          user_id?: string | null
        }
        Relationships: []
      }
      debts: {
        Row: {
          amount: number
          challenge_id: string
          created_at: string
          creditor_id: string
          debtor_id: string
          id: string
          paid_at: string | null
          period_start: string
        }
        Insert: {
          amount: number
          challenge_id: string
          created_at?: string
          creditor_id: string
          debtor_id: string
          id?: string
          paid_at?: string | null
          period_start: string
        }
        Update: {
          amount?: number
          challenge_id?: string
          created_at?: string
          creditor_id?: string
          debtor_id?: string
          id?: string
          paid_at?: string | null
          period_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "debts_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_creditor_id_fkey"
            columns: ["creditor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_creditor_id_fkey"
            columns: ["creditor_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "debts_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      device_push_tokens: {
        Row: {
          created_at: string
          id: string
          last_seen_at: string
          platform: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_seen_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          key: string | null
          muscle_group: string
          name: string
          user_id: string | null
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          key?: string | null
          muscle_group: string
          name: string
          user_id?: string | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          key?: string | null
          muscle_group?: string
          name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exercises_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expo_push_tickets: {
        Row: {
          created_at: string
          ticket_id: string
          token: string
        }
        Insert: {
          created_at?: string
          ticket_id: string
          token: string
        }
        Update: {
          created_at?: string
          ticket_id?: string
          token?: string
        }
        Relationships: []
      }
      feedback: {
        Row: {
          body: string
          client: string | null
          created_at: string
          id: string
          kind: string
          release: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          client?: string | null
          created_at?: string
          id?: string
          kind: string
          release?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          client?: string | null
          created_at?: string
          id?: string
          kind?: string
          release?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      friend_labels: {
        Row: {
          friend_id: string
          kind: string
          user_id: string
        }
        Insert: {
          friend_id: string
          kind: string
          user_id: string
        }
        Update: {
          friend_id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "friend_labels_friend_id_fkey"
            columns: ["friend_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_labels_friend_id_fkey"
            columns: ["friend_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_labels_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friend_labels_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
        }
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_addressee_id_fkey"
            columns: ["addressee_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "friendships_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          archived_at: string | null
          created_at: string
          deadline: string | null
          habit_id: string
          id: string
          kind: string
          starts_on: string
          target: number
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          deadline?: string | null
          habit_id: string
          id?: string
          kind: string
          starts_on?: string
          target: number
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          deadline?: string | null
          habit_id?: string
          id?: string
          kind?: string
          starts_on?: string
          target?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      google_play_subscription_tokens: {
        Row: {
          expires_at: string
          plan: string
          product_id: string
          state: string
          token_hash: string
          updated_at: string
          user_id: string
        }
        Insert: {
          expires_at: string
          plan: string
          product_id: string
          state: string
          token_hash: string
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string
          plan?: string
          product_id?: string
          state?: string
          token_hash?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      group_checkin_rejections: {
        Row: {
          checkin_id: string
          group_id: string
          reason: string
          rejected_at: string
          rejected_by: string
        }
        Insert: {
          checkin_id: string
          group_id: string
          reason: string
          rejected_at?: string
          rejected_by: string
        }
        Update: {
          checkin_id?: string
          group_id?: string
          reason?: string
          rejected_at?: string
          rejected_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_checkin_rejections_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: true
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_checkin_rejections_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_checkin_rejections_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_checkin_rejections_rejected_by_fkey"
            columns: ["rejected_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_fine_members: {
        Row: {
          bound_from: string
          bound_until: string | null
          fine_id: string
          group_id: string
          user_id: string
        }
        Insert: {
          bound_from: string
          bound_until?: string | null
          fine_id: string
          group_id: string
          user_id: string
        }
        Update: {
          bound_from?: string
          bound_until?: string | null
          fine_id?: string
          group_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_fine_members_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "group_fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fine_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fine_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fine_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_fine_votes: {
        Row: {
          accepted: boolean
          fine_id: string
          user_id: string
          voted_at: string
        }
        Insert: {
          accepted: boolean
          fine_id: string
          user_id: string
          voted_at?: string
        }
        Update: {
          accepted?: boolean
          fine_id?: string
          user_id?: string
          voted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_fine_votes_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "group_fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fine_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fine_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_fines: {
        Row: {
          amount: number
          decided_at: string | null
          eligible_count: number
          ends_on: string | null
          expires_at: string
          group_id: string
          id: string
          proposed_at: string
          proposed_by: string
          purpose: string
          starts_on: string | null
          status: string
        }
        Insert: {
          amount: number
          decided_at?: string | null
          eligible_count: number
          ends_on?: string | null
          expires_at?: string
          group_id: string
          id?: string
          proposed_at?: string
          proposed_by: string
          purpose: string
          starts_on?: string | null
          status?: string
        }
        Update: {
          amount?: number
          decided_at?: string | null
          eligible_count?: number
          ends_on?: string | null
          expires_at?: string
          group_id?: string
          id?: string
          proposed_at?: string
          proposed_by?: string
          purpose?: string
          starts_on?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_fines_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fines_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fines_proposed_by_fkey"
            columns: ["proposed_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_fund_debts: {
        Row: {
          amount: number
          created_at: string
          debtor_id: string
          fine_id: string
          group_id: string
          id: string
          paid_at: string | null
          paid_by: string | null
          week_start: string
        }
        Insert: {
          amount: number
          created_at?: string
          debtor_id: string
          fine_id: string
          group_id: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          week_start: string
        }
        Update: {
          amount?: number
          created_at?: string
          debtor_id?: string
          fine_id?: string
          group_id?: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_fund_debts_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fund_debts_debtor_id_fkey"
            columns: ["debtor_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fund_debts_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "group_fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fund_debts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fund_debts_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_fund_debts_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          code: string
          created_at: string
          created_by: string
          expires_at: string
          group_id: string
          max_uses: number
          uses: number
        }
        Insert: {
          code: string
          created_at?: string
          created_by: string
          expires_at?: string
          group_id: string
          max_uses: number
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          group_id?: string
          max_uses?: number
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_join_attempts: {
        Row: {
          attempted_at: string
          user_id: string
        }
        Insert: {
          attempted_at?: string
          user_id: string
        }
        Update: {
          attempted_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_join_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_join_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_member_retos: {
        Row: {
          created_at: string
          habit_id: string | null
          id: string
          is_live: boolean
          member_id: string
          reto_id: string
        }
        Insert: {
          created_at?: string
          habit_id?: string | null
          id?: string
          is_live?: boolean
          member_id: string
          reto_id: string
        }
        Update: {
          created_at?: string
          habit_id?: string | null
          id?: string
          is_live?: boolean
          member_id?: string
          reto_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_member_retos_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_retos_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "group_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_member_retos_reto_id_fkey"
            columns: ["reto_id"]
            isOneToOne: false
            referencedRelation: "group_retos"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          counts_from: string
          group_id: string
          habit_id: string | null
          id: string
          is_live: boolean
          joined_at: string
          joined_on: string
          left_at: string | null
          left_reason: string | null
          role: string
          user_id: string
        }
        Insert: {
          counts_from: string
          group_id: string
          habit_id?: string | null
          id?: string
          is_live?: boolean
          joined_at?: string
          joined_on: string
          left_at?: string | null
          left_reason?: string | null
          role?: string
          user_id: string
        }
        Update: {
          counts_from?: string
          group_id?: string
          habit_id?: string | null
          id?: string
          is_live?: boolean
          joined_at?: string
          joined_on?: string
          left_at?: string | null
          left_reason?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_photo_votes: {
        Row: {
          checkin_id: string
          created_at: string
          vote: string
          voter_id: string
        }
        Insert: {
          checkin_id: string
          created_at?: string
          vote: string
          voter_id: string
        }
        Update: {
          checkin_id?: string
          created_at?: string
          vote?: string
          voter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_photo_votes_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_photo_votes_voter_id_fkey"
            columns: ["voter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_retos: {
        Row: {
          approvals_needed: number
          archived_at: string | null
          created_at: string
          glass_ml: number | null
          group_id: string
          icon: string
          id: string
          kind: string
          name: string
          next_approvals_needed: number | null
          next_effective_from: string | null
          next_glass_ml: number | null
          next_icon: string | null
          next_name: string | null
          next_quantity_display: string | null
          next_quantity_label: string | null
          next_quantity_step: number | null
          next_quantity_target: number | null
          next_quantity_unit: string | null
          next_requires_photo: boolean | null
          next_target_per_week: number | null
          quantity_display: string | null
          quantity_label: string | null
          quantity_step: number | null
          quantity_target: number | null
          quantity_unit: string | null
          requires_photo: boolean
          sort_order: number
          target_per_week: number | null
        }
        Insert: {
          approvals_needed?: number
          archived_at?: string | null
          created_at?: string
          glass_ml?: number | null
          group_id: string
          icon: string
          id?: string
          kind: string
          name: string
          next_approvals_needed?: number | null
          next_effective_from?: string | null
          next_glass_ml?: number | null
          next_icon?: string | null
          next_name?: string | null
          next_quantity_display?: string | null
          next_quantity_label?: string | null
          next_quantity_step?: number | null
          next_quantity_target?: number | null
          next_quantity_unit?: string | null
          next_requires_photo?: boolean | null
          next_target_per_week?: number | null
          quantity_display?: string | null
          quantity_label?: string | null
          quantity_step?: number | null
          quantity_target?: number | null
          quantity_unit?: string | null
          requires_photo?: boolean
          sort_order?: number
          target_per_week?: number | null
        }
        Update: {
          approvals_needed?: number
          archived_at?: string | null
          created_at?: string
          glass_ml?: number | null
          group_id?: string
          icon?: string
          id?: string
          kind?: string
          name?: string
          next_approvals_needed?: number | null
          next_effective_from?: string | null
          next_glass_ml?: number | null
          next_icon?: string | null
          next_name?: string | null
          next_quantity_display?: string | null
          next_quantity_label?: string | null
          next_quantity_step?: number | null
          next_quantity_target?: number | null
          next_quantity_unit?: string | null
          next_requires_photo?: boolean | null
          next_target_per_week?: number | null
          quantity_display?: string | null
          quantity_label?: string | null
          quantity_step?: number | null
          quantity_target?: number | null
          quantity_unit?: string | null
          requires_photo?: boolean
          sort_order?: number
          target_per_week?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "group_retos_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_week_results: {
        Row: {
          bound: boolean
          complied: boolean
          counted: boolean
          done: number
          group_id: string
          target: number
          user_id: string
          week_start: string
        }
        Insert: {
          bound?: boolean
          complied: boolean
          counted?: boolean
          done: number
          group_id: string
          target: number
          user_id: string
          week_start: string
        }
        Update: {
          bound?: boolean
          complied?: boolean
          counted?: boolean
          done?: number
          group_id?: string
          target?: number
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_week_results_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_week_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_week_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_week_reto_results: {
        Row: {
          complied: boolean
          done: number
          group_id: string
          linked: boolean
          reto_id: string
          target: number
          user_id: string
          week_start: string
        }
        Insert: {
          complied: boolean
          done: number
          group_id: string
          linked: boolean
          reto_id: string
          target: number
          user_id: string
          week_start: string
        }
        Update: {
          complied?: boolean
          done?: number
          group_id?: string
          linked?: boolean
          reto_id?: string
          target?: number
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_week_reto_results_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_week_reto_results_reto_id_fkey"
            columns: ["reto_id"]
            isOneToOne: false
            referencedRelation: "group_retos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_week_reto_results_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_week_retos: {
        Row: {
          group_id: string
          icon: string
          kind: string
          name: string
          quantity_target: number | null
          quantity_unit: string | null
          requires_photo: boolean
          reto_id: string
          sort_order: number
          target_per_week: number | null
          week_start: string
        }
        Insert: {
          group_id: string
          icon: string
          kind: string
          name: string
          quantity_target?: number | null
          quantity_unit?: string | null
          requires_photo: boolean
          reto_id: string
          sort_order?: number
          target_per_week?: number | null
          week_start: string
        }
        Update: {
          group_id?: string
          icon?: string
          kind?: string
          name?: string
          quantity_target?: number | null
          quantity_unit?: string | null
          requires_photo?: boolean
          reto_id?: string
          sort_order?: number
          target_per_week?: number | null
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_week_retos_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_week_retos_reto_id_fkey"
            columns: ["reto_id"]
            isOneToOne: false
            referencedRelation: "group_retos"
            referencedColumns: ["id"]
          },
        ]
      }
      group_weeks: {
        Row: {
          closed_at: string
          commitment_name: string
          fine_amount: number | null
          fine_id: string | null
          group_id: string
          members_complied: number
          members_counted: number
          requires_photo: boolean
          target_per_week: number
          week_start: string
        }
        Insert: {
          closed_at: string
          commitment_name: string
          fine_amount?: number | null
          fine_id?: string | null
          group_id: string
          members_complied: number
          members_counted: number
          requires_photo: boolean
          target_per_week: number
          week_start: string
        }
        Update: {
          closed_at?: string
          commitment_name?: string
          fine_amount?: number | null
          fine_id?: string | null
          group_id?: string
          members_complied?: number
          members_counted?: number
          requires_photo?: boolean
          target_per_week?: number
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_weeks_fine_id_fkey"
            columns: ["fine_id"]
            isOneToOne: false
            referencedRelation: "group_fines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_weeks_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          admin_reduced_at: string | null
          archived_at: string | null
          color: string
          commitment_icon: string
          commitment_name: string
          created_at: string
          created_by: string
          description: string | null
          icon: string
          id: string
          name: string
          next_commitment_icon: string | null
          next_commitment_name: string | null
          next_effective_from: string | null
          next_requires_photo: boolean | null
          next_target_per_week: number | null
          requires_photo: boolean
          target_per_week: number
          timezone: string
          visibility: string
        }
        Insert: {
          admin_reduced_at?: string | null
          archived_at?: string | null
          color: string
          commitment_icon: string
          commitment_name: string
          created_at?: string
          created_by: string
          description?: string | null
          icon: string
          id?: string
          name: string
          next_commitment_icon?: string | null
          next_commitment_name?: string | null
          next_effective_from?: string | null
          next_requires_photo?: boolean | null
          next_target_per_week?: number | null
          requires_photo?: boolean
          target_per_week: number
          timezone: string
          visibility?: string
        }
        Update: {
          admin_reduced_at?: string | null
          archived_at?: string | null
          color?: string
          commitment_icon?: string
          commitment_name?: string
          created_at?: string
          created_by?: string
          description?: string | null
          icon?: string
          id?: string
          name?: string
          next_commitment_icon?: string | null
          next_commitment_name?: string | null
          next_effective_from?: string | null
          next_requires_photo?: boolean | null
          next_target_per_week?: number | null
          requires_photo?: boolean
          target_per_week?: number
          timezone?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      gym_places: {
        Row: {
          lat: number
          lng: number
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          lat: number
          lng: number
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          lat?: number
          lng?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gym_places_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "gym_places_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      habit_items: {
        Row: {
          archived_at: string | null
          created_at: string
          habit_id: string
          id: string
          label: string
          position: number
          requires_photo: boolean
          user_id: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          habit_id: string
          id?: string
          label: string
          position: number
          requires_photo?: boolean
          user_id: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          habit_id?: string
          id?: string
          label?: string
          position?: number
          requires_photo?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_items_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habit_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habit_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          frequency_type: string
          glass_ml: number
          icon: string
          id: string
          log_type: string
          name: string
          position: number
          preset: string | null
          quantity_display: string
          quantity_label: string | null
          quantity_step: number | null
          quantity_target: number | null
          quantity_unit: string | null
          reminder_time: string | null
          starts_on: string | null
          requires_photo: boolean
          target_per_week: number | null
          user_id: string
          visibility: string
          weekdays: number[] | null
        }
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          frequency_type: string
          glass_ml?: number
          icon: string
          id?: string
          log_type?: string
          name: string
          position?: number
          preset?: string | null
          quantity_display?: string
          quantity_label?: string | null
          quantity_step?: number | null
          quantity_target?: number | null
          quantity_unit?: string | null
          reminder_time?: string | null
          starts_on?: string | null
          requires_photo?: boolean
          target_per_week?: number | null
          user_id: string
          visibility?: string
          weekdays?: number[] | null
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          frequency_type?: string
          glass_ml?: number
          icon?: string
          id?: string
          log_type?: string
          name?: string
          position?: number
          preset?: string | null
          quantity_display?: string
          quantity_label?: string | null
          quantity_step?: number | null
          quantity_target?: number | null
          quantity_unit?: string | null
          reminder_time?: string | null
          starts_on?: string | null
          requires_photo?: boolean
          target_per_week?: number | null
          user_id?: string
          visibility?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "habits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invites: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          inviter_id: string
          uses: number
        }
        Insert: {
          code?: string
          created_at?: string
          expires_at: string
          id?: string
          inviter_id: string
          uses?: number
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          inviter_id?: string
          uses?: number
        }
        Relationships: [
          {
            foreignKeyName: "invites_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invites_inviter_id_fkey"
            columns: ["inviter_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      login_attempts: {
        Row: {
          created_at: string
          id: number
          key: string
        }
        Insert: {
          created_at?: string
          id?: never
          key: string
        }
        Update: {
          created_at?: string
          id?: never
          key?: string
        }
        Relationships: []
      }
      media_items: {
        Row: {
          created_at: string
          finished_on: string | null
          id: string
          kind: string
          runtime_min: number | null
          status: string
          title: string
          total_episodes: number | null
          total_seasons: number | null
          user_id: string
        }
        Insert: {
          created_at?: string
          finished_on?: string | null
          id?: string
          kind: string
          runtime_min?: number | null
          status?: string
          title: string
          total_episodes?: number | null
          total_seasons?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          finished_on?: string | null
          id?: string
          kind?: string
          runtime_min?: number | null
          status?: string
          title?: string
          total_episodes?: number | null
          total_seasons?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      nudges: {
        Row: {
          created_at: string
          habit_id: string | null
          local_date: string
          receiver_id: string
          sender_id: string
        }
        Insert: {
          created_at?: string
          habit_id?: string | null
          local_date: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          created_at?: string
          habit_id?: string | null
          local_date?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          created_at: string
          kind: string
          local_date: string
          user_id: string
        }
        Insert: {
          created_at?: string
          kind: string
          local_date: string
          user_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          local_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          payload: Json
          pushed_at: string | null
          read_at: string | null
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          payload?: Json
          pushed_at?: string | null
          read_at?: string | null
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: Json
          pushed_at?: string | null
          read_at?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      outing_invites: {
        Row: {
          created_at: string
          id: string
          invitee_id: string
          outing_id: string
          responded_at: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          invitee_id: string
          outing_id: string
          responded_at?: string | null
          status: string
        }
        Update: {
          created_at?: string
          id?: string
          invitee_id?: string
          outing_id?: string
          responded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "outing_invites_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outing_invites_invitee_id_fkey"
            columns: ["invitee_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outing_invites_outing_id_fkey"
            columns: ["outing_id"]
            isOneToOne: false
            referencedRelation: "outings"
            referencedColumns: ["id"]
          },
        ]
      }
      outings: {
        Row: {
          created_at: string
          ends_on: string
          guest_name: string | null
          id: string
          lat: number
          lng: number
          month_start: string
          note: string | null
          owner_id: string
          photo_path: string | null
          place_detail: string | null
          place_key: string
          place_name: string
          starts_on: string
          status: string
          trip_id: string | null
          undated: boolean
          went_on: string | null
        }
        Insert: {
          created_at?: string
          ends_on: string
          guest_name?: string | null
          id?: string
          lat: number
          lng: number
          month_start: string
          note?: string | null
          owner_id: string
          photo_path?: string | null
          place_detail?: string | null
          place_key: string
          place_name: string
          starts_on: string
          status: string
          trip_id?: string | null
          undated?: boolean
          went_on?: string | null
        }
        Update: {
          created_at?: string
          ends_on?: string
          guest_name?: string | null
          id?: string
          lat?: number
          lng?: number
          month_start?: string
          note?: string | null
          owner_id?: string
          photo_path?: string | null
          place_detail?: string | null
          place_key?: string
          place_name?: string
          starts_on?: string
          status?: string
          trip_id?: string | null
          undated?: boolean
          went_on?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "outings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outings_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "outings_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
        ]
      }
      personal_challenges: {
        Row: {
          cancelled_at: string | null
          created_at: string
          fine_amount: number
          frequency_type: string
          habit_id: string
          id: string
          stake_note: string | null
          starts_on: string
          target_per_week: number | null
          timezone: string
          user_id: string
          weeks: number
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          fine_amount: number
          frequency_type: string
          habit_id: string
          id?: string
          stake_note?: string | null
          starts_on: string
          target_per_week?: number | null
          timezone: string
          user_id: string
          weeks: number
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          fine_amount?: number
          frequency_type?: string
          habit_id?: string
          id?: string
          stake_note?: string | null
          starts_on?: string
          target_per_week?: number | null
          timezone?: string
          user_id?: string
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "personal_challenges_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_challenges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "personal_challenges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plus_grants: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          reason: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          reason: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          reason?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      pomodoro_blocks: {
        Row: {
          block_id: string
          checkin_id: string | null
          created_at: string
          habit_id: string
          local_date: string
          minutes: number
          user_id: string
        }
        Insert: {
          block_id: string
          checkin_id?: string | null
          created_at?: string
          habit_id: string
          local_date: string
          minutes: number
          user_id: string
        }
        Update: {
          block_id?: string
          checkin_id?: string | null
          created_at?: string
          habit_id?: string
          local_date?: string
          minutes?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pomodoro_blocks_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: false
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pomodoro_blocks_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pomodoro_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pomodoro_blocks_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          avatar_preset: number
          avatar_updated_at: string | null
          birth_date: string | null
          created_at: string
          deleted_at: string | null
          discoverable: boolean
          hidden_by_admin: boolean
          display_name: string | null
          first_name: string
          height_cm: number | null
          id: string
          last_name: string
          notify_reminder: boolean
          notify_social: boolean
          notify_streak_risk: boolean
          notify_weekly_summary: boolean
          reminder_time: string
          terms_accepted_at: string
          timezone: string
          timezone_changed_at: string | null
          username: string
        }
        Insert: {
          avatar_path?: string | null
          avatar_preset?: number
          avatar_updated_at?: string | null
          birth_date?: string | null
          created_at?: string
          deleted_at?: string | null
          discoverable?: boolean
          hidden_by_admin?: boolean
          display_name?: string | null
          first_name: string
          height_cm?: number | null
          id: string
          last_name: string
          notify_reminder?: boolean
          notify_social?: boolean
          notify_streak_risk?: boolean
          notify_weekly_summary?: boolean
          reminder_time?: string
          terms_accepted_at: string
          timezone: string
          timezone_changed_at?: string | null
          username: string
        }
        Update: {
          avatar_path?: string | null
          avatar_preset?: number
          avatar_updated_at?: string | null
          birth_date?: string | null
          created_at?: string
          deleted_at?: string | null
          discoverable?: boolean
          hidden_by_admin?: boolean
          display_name?: string | null
          first_name?: string
          height_cm?: number | null
          id?: string
          last_name?: string
          notify_reminder?: boolean
          notify_social?: boolean
          notify_streak_risk?: boolean
          notify_weekly_summary?: boolean
          reminder_time?: string
          terms_accepted_at?: string
          timezone?: string
          timezone_changed_at?: string | null
          username?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quantity_entries: {
        Row: {
          amount: number
          created_at: string
          habit_id: string
          id: string
          local_date: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          habit_id: string
          id: string
          local_date: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quantity_entries_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quantity_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_events: {
        Row: {
          at: string
          key_hash: string
        }
        Insert: {
          at?: string
          key_hash: string
        }
        Update: {
          at?: string
          key_hash?: string
        }
        Relationships: []
      }
      reading_entries: {
        Row: {
          book_id: string
          checkin_id: string
          created_at: string
          from_page: number
          habit_id: string
          id: string
          local_date: string
          to_page: number
          updated_at: string
          user_id: string
        }
        Insert: {
          book_id: string
          checkin_id: string
          created_at?: string
          from_page: number
          habit_id: string
          id?: string
          local_date: string
          to_page: number
          updated_at?: string
          user_id: string
        }
        Update: {
          book_id?: string
          checkin_id?: string
          created_at?: string
          from_page?: number
          habit_id?: string
          id?: string
          local_date?: string
          to_page?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reading_entries_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_entries_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: true
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_entries_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reading_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_log: {
        Row: {
          created_at: string
          local_date: string
          user_id: string
        }
        Insert: {
          created_at?: string
          local_date: string
          user_id: string
        }
        Update: {
          created_at?: string
          local_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_entitlements: {
        Row: {
          expires_at: string
          plan: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          expires_at: string
          plan: string
          status: string
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_at?: string
          plan?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      habit_schedules: {
        Row: {
          created_at: string
          effective_from: string
          habit_id: string
          user_id: string
          weekdays: number[] | null
        }
        Insert: {
          created_at?: string
          effective_from: string
          habit_id: string
          user_id: string
          weekdays?: number[] | null
        }
        Update: {
          created_at?: string
          effective_from?: string
          habit_id?: string
          user_id?: string
          weekdays?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "habit_schedules_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      streak_freezes: {
        Row: {
          created_at: string
          habit_id: string
          id: string
          local_date: string
          user_id: string
        }
        Insert: {
          created_at?: string
          habit_id: string
          id?: string
          local_date: string
          user_id: string
        }
        Update: {
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "streak_freezes_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      time_entries: {
        Row: {
          checkin_id: string
          created_at: string
          habit_id: string
          id: string
          local_date: string
          minutes: number
          pomodoros: number
          topic: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          checkin_id: string
          created_at?: string
          habit_id: string
          id?: string
          local_date: string
          minutes: number
          pomodoros?: number
          topic?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          checkin_id?: string
          created_at?: string
          habit_id?: string
          id?: string
          local_date?: string
          minutes?: number
          pomodoros?: number
          topic?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_entries_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: true
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trips: {
        Row: {
          created_at: string
          id: string
          link: string | null
          name: string
          owner_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          name: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          name?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      watch_entries: {
        Row: {
          checkin_id: string
          completed: boolean
          created_at: string
          episode_to: number | null
          episodes: number | null
          habit_id: string
          id: string
          local_date: string
          media_id: string
          minutes: number | null
          season: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          checkin_id: string
          completed?: boolean
          created_at?: string
          episode_to?: number | null
          episodes?: number | null
          habit_id: string
          id?: string
          local_date: string
          media_id: string
          minutes?: number | null
          season?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          checkin_id?: string
          completed?: boolean
          created_at?: string
          episode_to?: number | null
          episodes?: number | null
          habit_id?: string
          id?: string
          local_date?: string
          media_id?: string
          minutes?: number | null
          season?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "watch_entries_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: true
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "watch_entries_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "watch_entries_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "watch_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "watch_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_pairing_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_pairing_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "widget_pairing_codes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_tokens: {
        Row: {
          created_at: string
          id: string
          label: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "widget_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "widget_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_routine_exercises: {
        Row: {
          exercise_id: string
          position: number
          routine_id: string
          user_id: string
        }
        Insert: {
          exercise_id: string
          position: number
          routine_id: string
          user_id: string
        }
        Update: {
          exercise_id?: string
          position?: number
          routine_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_routine_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_routine_exercises_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "workout_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_routines: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_routines_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_routines_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sessions: {
        Row: {
          at_gym: boolean
          checkin_id: string
          created_at: string
          day_types: string[]
          habit_id: string
          id: string
          local_date: string
          routine_id: string | null
          updated_at: string
          user_id: string
          venue: string | null
        }
        Insert: {
          at_gym?: boolean
          checkin_id: string
          created_at?: string
          day_types: string[]
          habit_id: string
          id?: string
          local_date: string
          routine_id?: string | null
          updated_at?: string
          user_id: string
          venue?: string | null
        }
        Update: {
          at_gym?: boolean
          checkin_id?: string
          created_at?: string
          day_types?: string[]
          habit_id?: string
          id?: string
          local_date?: string
          routine_id?: string | null
          updated_at?: string
          user_id?: string
          venue?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_checkin_id_fkey"
            columns: ["checkin_id"]
            isOneToOne: true
            referencedRelation: "checkins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "workout_routines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_sets: {
        Row: {
          exercise_id: string
          id: string
          local_date: string
          position: number
          reps: number
          session_id: string
          user_id: string
          weight_kg: number
        }
        Insert: {
          exercise_id: string
          id?: string
          local_date: string
          position: number
          reps: number
          session_id: string
          user_id: string
          weight_kg: number
        }
        Update: {
          exercise_id?: string
          id?: string
          local_date?: string
          position?: number
          reps?: number
          session_id?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      public_profiles: {
        Row: {
          avatar_path: string | null
          avatar_preset: number | null
          display_name: string | null
          id: string | null
          username: string | null
        }
        Insert: {
          avatar_path?: string | null
          avatar_preset?: number | null
          display_name?: string | null
          id?: string | null
          username?: string | null
        }
        Update: {
          avatar_path?: string | null
          avatar_preset?: number | null
          display_name?: string | null
          id?: string | null
          username?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_group_fine: { Args: { p_group_id: string }; Returns: undefined }
      accept_invite: { Args: { p_code: string }; Returns: string }
      account_for_login: {
        Args: { p_kind: string; p_value: string }
        Returns: {
          email: string
          user_id: string
        }[]
      }
      add_cardio_entry: {
        Args: {
          p_checkin_id: string
          p_distance_m: number
          p_duration_s: number
          p_effort?: number
          p_kind: string
          p_note?: string
        }
        Returns: string
      }
      add_challenge_item: {
        Args: {
          p_challenge_id: string
          p_habit_id: string
          p_target_per_week?: number
        }
        Returns: string
      }
      add_group_reto: {
        Args: { p_group_id: string; p_reto: Json }
        Returns: string
      }
      add_pomodoro_block: {
        Args: {
          p_block_id: string
          p_ended_at?: string
          p_habit_id: string
          p_minutes: number
          p_topic?: string
        }
        Returns: {
          checkin_created: boolean
          checkin_id: string
          credited: boolean
          total_minutes: number
        }[]
      }
      add_quantity_entry: {
        Args: { p_amount: number; p_entry_id: string; p_habit_id: string }
        Returns: {
          created: boolean
          done: boolean
          target: number
          total: number
        }[]
      }
      add_time: {
        Args: { p_habit_id: string; p_minutes: number; p_topic?: string }
        Returns: {
          checkin_created: boolean
          checkin_id: string
          total_minutes: number
        }[]
      }
      add_trip_stop: {
        Args: {
          p_ends_on: string
          p_lat: number
          p_lng: number
          p_note: string
          p_place_detail: string
          p_place_key: string
          p_place_name: string
          p_starts_on: string
          p_trip_id: string
        }
        Returns: string
      }
      admin_delete_checkin: {
        Args: { p_id: string }
        Returns: {
          habit_name: string
          local_date: string
          photo_paths: string[]
          user_id: string
        }[]
      }
      admin_delete_habit: {
        Args: { p_id: string }
        Returns: {
          name: string
          photo_paths: string[]
          user_id: string
        }[]
      }
      admin_list_users: {
        Args: { p_limit: number; p_offset: number }
        Returns: {
          banned_until: string
          created_at: string
          deleted_at: string
          display_name: string
          email: string
          id: string
          last_sign_in_at: string
          total: number
          username: string
        }[]
      }
      admin_revoke_sessions: { Args: { p_user: string }; Returns: undefined }
      admin_search_users: {
        Args: { p_query: string }
        Returns: {
          banned_until: string
          created_at: string
          deleted_at: string
          display_name: string
          email: string
          id: string
          last_sign_in_at: string
          username: string
        }[]
      }
      admin_stats: { Args: never; Returns: Json }
      archive_group: { Args: { p_group_id: string }; Returns: undefined }
      archive_group_reto: { Args: { p_reto_id: string }; Returns: string }
      call_cron_endpoints: { Args: never; Returns: undefined }
      cancel_challenges_between: {
        Args: { p_other: string }
        Returns: undefined
      }
      cancel_outing: { Args: { p_id: string }; Returns: Json }
      challenge_items_seed: {
        Args: { c: Database["public"]["Tables"]["challenges"]["Row"] }
        Returns: undefined
      }
      check_item: {
        Args: { p_item_id: string }
        Returns: {
          checkin_item_id: string
          created: boolean
          day_completed: boolean
        }[]
      }
      apply_streak_freezes_for: {
        Args: { p_users: string[] }
        Returns: number
      }
      claim_streak_freezes: { Args: never; Returns: Json }
      habit_streak_extras: {
        Args: { p_habit_ids: string[] }
        Returns: { frozen: string[]; habit_id: string; schedules: Json }[]
      }
      checkin_dates: {
        Args: { p_from: string; p_habit_ids: string[] }
        Returns: {
          dates: string[]
          habit_id: string
        }[]
      }
      checkin_reactions_for: {
        Args: { p_checkins: string[] }
        Returns: {
          checkin_id: string
          display_name: string
          emoji: string
          user_id: string
        }[]
      }
      close_due_group_weeks: { Args: { p_now?: string }; Returns: number }
      complete_day_from_items: {
        Args: { p_date: string; p_habit_id: string; p_user_id: string }
        Returns: boolean
      }
      create_checkin: {
        Args: { p_habit_id: string }
        Returns: {
          checkin_id: string
          created: boolean
        }[]
      }
      create_checkin_as: {
        Args: { p_habit_id: string; p_user_id: string }
        Returns: {
          checkin_id: string
          created: boolean
        }[]
      }
      create_checkin_on: {
        Args: { p_date: string; p_habit_id: string }
        Returns: {
          checkin_id: string
          created: boolean
        }[]
      }
      create_group: {
        Args: {
          p_color: string
          p_description: string
          p_habit_id: string
          p_icon: string
          p_name: string
          p_reto: Json
        }
        Returns: string
      }
      create_group_invite: { Args: { p_group_id: string }; Returns: string }
      create_invite: { Args: never; Returns: string }
      create_outing: {
        Args: {
          p_ends_on: string
          p_guest_name?: string
          p_lat: number
          p_lng: number
          p_note: string
          p_place_detail: string
          p_place_key: string
          p_place_name: string
          p_starts_on: string
        }
        Returns: string
      }
      create_trip: {
        Args: { p_name: string; p_outing_ids: string[] }
        Returns: string
      }
      create_widget_pairing_code: {
        Args: never
        Returns: {
          code: string
          expires_at: string
        }[]
      }
      cron_secret_valid: { Args: { p_secret: string }; Returns: boolean }
      delete_body_weight: { Args: { p_id: string }; Returns: boolean }
      delete_cardio_entry: { Args: { p_entry_id: string }; Returns: undefined }
      delete_challenge: { Args: { p_id: string }; Returns: undefined }
      delete_habit: { Args: { p_id: string }; Returns: string[] }
      delete_habit_core: {
        Args: { p_id: string; p_owner: string }
        Returns: {
          name: string
          photo_paths: string[]
          user_id: string
        }[]
      }
      delete_reading_entry: {
        Args: { p_checkin_id: string }
        Returns: undefined
      }
      delete_routine: { Args: { p_id: string }; Returns: undefined }
      delete_time_entry: { Args: { p_checkin_id: string }; Returns: undefined }
      delete_watch_entry: { Args: { p_checkin_id: string }; Returns: undefined }
      delete_workout: { Args: { p_checkin_id: string }; Returns: undefined }
      discover_fold: { Args: { p_text: string }; Returns: string }
      discover_people: {
        Args: { p_limit?: number; p_offset?: number; p_query?: string }
        Returns: {
          avatar_path: string
          avatar_preset: number
          display_name: string
          id: string
          is_new: boolean
          mutual_count: number
          relation: string
          username: string
        }[]
      }
      distance_meters: {
        Args: { p_lat1: number; p_lat2: number; p_lng1: number; p_lng2: number }
        Returns: number
      }
      email_for_username: { Args: { p_username: string }; Returns: string }
      end_group_fine: { Args: { p_group_id: string }; Returns: undefined }
      ensure_cron_secret: { Args: never; Returns: undefined }
      explore_groups: {
        Args: { p_limit?: number; p_offset?: number; p_query?: string }
        Returns: {
          color: string
          description: string | null
          full: boolean
          icon: string
          id: string
          member_count: number
          name: string
          retos: Json
        }[]
      }
      friend_feed: {
        Args: {
          p_cursor_at?: string
          p_cursor_day?: string
          p_cursor_id?: string
          p_limit: number
          p_owner?: string
          p_photos_only?: boolean
        }
        Returns: {
          created_at: string
          habit_color: string
          habit_frequency_type: string
          habit_id: string
          habit_name: string
          habit_target_per_week: number
          id: string
          local_date: string
          photo_path: string
          rejected_at: string
          rejected_by: string
          user_id: string
        }[]
      }
      get_app_settings: {
        Args: never
        Returns: {
          announcement_active: boolean
          announcement_text: string
          announcement_tone: string
          maintenance: boolean
          maintenance_message: string
          min_android_version: string
          signups_open: boolean
        }[]
      }
      grant_plus: {
        Args: { p_months: number; p_reason: string; p_username: string }
        Returns: string
      }
      group_board: {
        Args: { p_group_id: string }
        Returns: {
          avatar_path: string
          avatar_preset: number
          counts: boolean
          display_name: string
          done: number
          joined_on: string
          kind: string
          reto_id: string
          role: string
          target: number
          user_id: string
          username: string
        }[]
      }
      group_detail: {
        Args: { p_group_id: string }
        Returns: {
          archived_at: string
          color: string
          commitment_icon: string
          commitment_name: string
          description: string
          icon: string
          id: string
          member_count: number
          my_habit_id: string
          my_role: string
          name: string
          next_commitment_icon: string
          next_commitment_name: string
          next_effective_from: string
          next_requires_photo: boolean
          next_target_per_week: number
          pending_links: Json
          requires_photo: boolean
          retos: Json
          streak: number
          target_per_week: number
          timezone: string
          visibility: string
        }[]
      }
      group_fine_state: { Args: { p_group_id: string }; Returns: Json }
      group_fund: { Args: { p_group_id: string }; Returns: Json }
      group_history: {
        Args: { p_group_id: string; p_limit?: number }
        Returns: {
          members_complied: number
          members_counted: number
          my_complied: boolean
          requires_photo: boolean
          retos: Json
          target_per_week: number
          week_start: string
        }[]
      }
      group_invite_fine_for: { Args: { p_code: string }; Returns: Json }
      group_invite_lookup: {
        Args: {
          p_code: string
          p_key: string
          p_limit?: number
          p_viewer: string
          p_window_seconds?: number
        }
        Returns: Json
      }
      group_invite_preview: { Args: { p_code: string }; Returns: Json }
      group_invite_preview_for: {
        Args: { p_code: string; p_viewer?: string }
        Returns: Json
      }
      group_proof_readable: { Args: { p_name: string }; Returns: boolean }
      group_rejected_checkins: {
        Args: { p_group_id: string }
        Returns: {
          avatar_path: string
          avatar_preset: number
          checkin_id: string
          display_name: string
          local_date: string
          photo_path: string
          reason: string
          rejected_at: string
          rejected_by_name: string
          user_id: string
          username: string
        }[]
      }
      group_public_preview: {
        Args: { p_group_id: string }
        Returns: {
          color: string
          description: string | null
          full: boolean
          icon: string
          id: string
          member_count: number
          name: string
          retos: Json
        }[]
      }
      group_wall: {
        Args: {
          p_before?: string
          p_before_id?: string
          p_group_id: string
          p_limit?: number
        }
        Returns: {
          amount: number | null
          approvals_needed: number | null
          avatar_path: string
          avatar_preset: number
          checkin_id: string
          created_at: string
          display_name: string
          kind: string
          local_date: string
          my_vote: string | null
          o_count: number
          photo_counts: boolean
          photo_path: string | null
          reto_id: string
          unit: string | null
          user_id: string
          username: string
          x_count: number
        }[]
      }
      group_week_detail: {
        Args: { p_group_id: string; p_week_start: string }
        Returns: {
          avatar_path: string
          avatar_preset: number
          complied: boolean
          display_name: string
          done: number
          retos: Json
          target: number
          user_id: string
          username: string
        }[]
      }
      groups_actor: { Args: never; Returns: string }
      groups_apply_pending: {
        Args: { p_group_id: string; p_now: string }
        Returns: undefined
      }
      groups_backfill_retos: { Args: never; Returns: undefined }
      groups_check_habit: {
        Args: { p_habit_id: string; p_requires_photo: boolean; p_uid: string }
        Returns: undefined
      }
      groups_close_group: {
        Args: { p_group_id: string; p_now: string }
        Returns: number
      }
      groups_close_week: {
        Args: { p_group_id: string; p_now: string; p_week: string }
        Returns: undefined
      }
      groups_counts_from: { Args: { p_joined_on: string }; Returns: string }
      groups_expire_fines: {
        Args: { p_group_id: string; p_now: string }
        Returns: undefined
      }
      groups_fine_accepted: { Args: { p_fine_id: string }; Returns: number }
      groups_fine_activate: {
        Args: { p_fine_id: string; p_now: string }
        Returns: undefined
      }
      groups_fine_for_week: {
        Args: { p_group_id: string; p_week: string }
        Returns: string
      }
      groups_lock_admin: {
        Args: { p_group_id: string; p_uid: string }
        Returns: {
          admin_reduced_at: string | null
          archived_at: string | null
          color: string
          commitment_icon: string
          commitment_name: string
          created_at: string
          created_by: string
          description: string | null
          icon: string
          id: string
          name: string
          next_commitment_icon: string | null
          next_commitment_name: string | null
          next_effective_from: string | null
          next_requires_photo: boolean | null
          next_target_per_week: number | null
          requires_photo: boolean
          target_per_week: number
          timezone: string
        }
        SetofOptions: {
          from: "*"
          to: "groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      groups_member_role: {
        Args: { p_group_id: string; p_uid: string }
        Returns: string
      }
      groups_next_monday: { Args: { p_date: string }; Returns: string }
      groups_normalize_code: { Args: { p_code: string }; Returns: string }
      groups_random_invite_code: { Args: never; Returns: string }
      groups_streak: { Args: { p_group_id: string }; Returns: number }
      groups_validate_commitment: {
        Args: {
          p_icon: string
          p_name: string
          p_requires_photo: boolean
          p_target: number
        }
        Returns: undefined
      }
      groups_validate_info: {
        Args: {
          p_color: string
          p_description: string
          p_icon: string
          p_name: string
        }
        Returns: undefined
      }
      groups_week_start: { Args: { p_date: string }; Returns: string }
      habit_date_period_closed: {
        Args: { p_date: string; p_habit_id: string }
        Returns: boolean
      }
      habit_group_link: {
        Args: { p_habit_id: string }
        Returns: {
          linked: boolean
          requires_photo: boolean
        }[]
      }
      habit_group_reto: {
        Args: { p_habit_id: string }
        Returns: {
          kind: string
          quantity_target: number
          quantity_unit: string
        }[]
      }
      habit_preset_color: { Args: { p_preset: string }; Returns: string }
      invite_outing_companion: {
        Args: { p_friend_id: string; p_outing_id: string }
        Returns: string
      }
      invite_preview: { Args: { p_code: string }; Returns: Json }
      is_friend: { Args: { a: string; b: string }; Returns: boolean }
      join_group: {
        Args: { p_code: string; p_links: Json }
        Returns: string
      }
      join_public_group: {
        Args: { p_group_id: string; p_links: Json }
        Returns: string
      }
      leave_group: { Args: { p_group_id: string }; Returns: undefined }
      leave_group_fine: { Args: { p_group_id: string }; Returns: undefined }
      link_group_reto: {
        Args: { p_habit_id: string; p_reto_id: string }
        Returns: undefined
      }
      log_body_weight: {
        Args: { p_date?: string; p_kg: number }
        Returns: string
      }
      log_visit: {
        Args: {
          p_lat: number
          p_lng: number
          p_on: string
          p_place_detail: string
          p_place_key: string
          p_place_name: string
        }
        Returns: string
      }
      mark_outing_went: { Args: { p_id: string }; Returns: undefined }
      my_fund_debts: { Args: never; Returns: Json }
      my_groups: {
        Args: never
        Returns: {
          al_dia_count: number
          archived: boolean
          color: string
          commitment_icon: string
          commitment_name: string
          complied_count: number
          counted_count: number
          icon: string
          id: string
          member_count: number
          my_counts: boolean
          my_done: number
          my_habit_id: string
          my_habit_ids: string[]
          name: string
          requires_photo: boolean
          retos: Json
          role: string
          streak: number
          target_per_week: number
        }[]
      }
      my_map: { Args: never; Returns: Json }
      my_month: { Args: never; Returns: Json }
      my_month_index: { Args: never; Returns: Json }
      my_outing_invite: { Args: { p_outing_id: string }; Returns: Json }
      my_trips: { Args: never; Returns: Json }
      next_item_start: {
        Args: { c: Database["public"]["Tables"]["challenges"]["Row"] }
        Returns: string
      }
      activate_due_habits: { Args: never; Returns: number }
      schedule_habit: {
        Args: { p_habit: string; p_starts_on: string | null }
        Returns: undefined
      }
      habit_reminder_candidates: {
        Args: never
        Returns: {
          habit_id: string
          habit_name: string
          reminder_time: string
          timezone: string
          user_id: string
        }[]
      }
      move_habit: {
        Args: { p_direction: string; p_habit: string }
        Returns: boolean
      }
      nudge_state: { Args: { p_receiver: string }; Returns: string }
      notification_targets: {
        Args: { p_kind: string }
        Returns: {
          timezone: string
          user_id: string
        }[]
      }
      outing_photo_path: { Args: { p_id: string }; Returns: string }
      outings_clean: {
        Args: {
          p_ends_on: string
          p_lat: number
          p_lng: number
          p_month: string
          p_note: string
          p_place_detail: string
          p_place_key: string
          p_place_name: string
          p_starts_on: string
        }
        Returns: {
          ends_on: string
          lat: number
          lng: number
          note: string
          place_detail: string
          place_key: string
          place_name: string
          starts_on: string
        }[]
      }
      outings_self: {
        Args: never
        Returns: {
          month_start: string
          today: string
          uid: string
        }[]
      }
      outings_shift_month: { Args: { p_day: string }; Returns: string }
      propose_group_fine: {
        Args: { p_amount: number; p_group_id: string; p_purpose: string }
        Returns: string
      }
      public_profile: { Args: { p_username: string }; Returns: Json }
      purge_client_errors: { Args: never; Returns: number }
      rate_limit: {
        Args: {
          p_key: string
          p_limit: number
          p_record: boolean
          p_window_seconds: number
        }
        Returns: boolean
      }
      record_client_error: {
        Args: {
          p_app_version: string
          p_fingerprint: string
          p_kind: string
          p_message: string
          p_release: string
          p_stack: string
          p_ua_kind: string
          p_url_path: string
          p_user_id: string
        }
        Returns: undefined
      }
      register_login_attempt: { Args: { p_keys: string[] }; Returns: boolean }
      reject_checkin: {
        Args: { p_checkin_id: string; p_reason: string }
        Returns: undefined
      }
      reject_group_checkin: {
        Args: { p_checkin_id: string; p_group_id: string; p_reason: string }
        Returns: undefined
      }
      react_to_checkin: {
        Args: { p_checkin: string; p_emoji: string }
        Returns: string
      }
      reminder_candidates: {
        Args: never
        Returns: {
          pending_today: boolean
          reminder_time: string
          timezone: string
          user_id: string
        }[]
      }
      send_nudge: { Args: { p_receiver: string }; Returns: string }
      remove_friend: { Args: { p_other: string }; Returns: boolean }
      remove_group_member: {
        Args: { p_group_id: string; p_user_id: string }
        Returns: undefined
      }
      remove_quantity_entry: {
        Args: { p_entry_id: string }
        Returns: {
          done: boolean
          target: number
          total: number
        }[]
      }
      repeat_outing: { Args: { p_id: string }; Returns: string }
      request_cancel: { Args: { p_id: string }; Returns: boolean }
      respond_challenge: {
        Args: {
          p_accept: boolean
          p_id: string
          p_item_habits?: Json
          p_rival_habit_id?: string
        }
        Returns: undefined
      }
      respond_challenge_item: {
        Args: { p_accept: boolean; p_habit_id?: string; p_item_id: string }
        Returns: string
      }
      respond_outing_invite: {
        Args: { p_accept: boolean; p_invite_id: string }
        Returns: Json
      }
      revoke_group_invites: { Args: { p_group_id: string }; Returns: number }
      revoke_plus_grant: { Args: { p_id: string }; Returns: undefined }
      revoke_widget_token: { Args: { p_token_id: string }; Returns: boolean }
      save_reading_entry: {
        Args: {
          p_book_id: string
          p_checkin_id: string
          p_finished?: boolean
          p_from_page: number
          p_to_page: number
        }
        Returns: string
      }
      save_routine: {
        Args: { p_exercise_ids: string[]; p_id: string; p_name: string }
        Returns: string
      }
      save_watch_entry: {
        Args: {
          p_checkin_id: string
          p_completed: boolean
          p_episode_to: number
          p_episodes: number
          p_finished?: boolean
          p_media_id: string
          p_minutes: number
          p_season: number
        }
        Returns: string
      }
      save_workout: {
        Args: {
          p_checkin_id: string
          p_day_types: string[]
          p_lat?: number
          p_lng?: number
          p_routine_id?: string
          p_sets: Json
          p_venue?: string
        }
        Returns: string
      }
      set_avatar_preset: { Args: { p_preset: number }; Returns: undefined }
      set_group_admin: {
        Args: { p_admin: boolean; p_group_id: string; p_user_id: string }
        Returns: undefined
      }
      set_group_commitment: {
        Args: {
          p_commitment_icon: string
          p_commitment_name: string
          p_group_id: string
          p_requires_photo: boolean
          p_target_per_week: number
        }
        Returns: string
      }
      set_group_debt_paid: {
        Args: { p_debt_id: string; p_paid: boolean }
        Returns: undefined
      }
      set_group_reto: {
        Args: { p_reto: Json; p_reto_id: string }
        Returns: string
      }
      set_group_visibility: {
        Args: { p_group_id: string; p_visibility: string }
        Returns: undefined
      }
      set_height: { Args: { p_cm: number }; Returns: undefined }
      set_outing_photo: {
        Args: { p_outing_id: string; p_path: string; p_user_id: string }
        Returns: undefined
      }
      set_time_entry: {
        Args: { p_checkin_id: string; p_minutes: number; p_topic: string }
        Returns: string
      }
      set_timezone: { Args: { p_tz: string }; Returns: undefined }
      set_trip_link: {
        Args: { p_id: string; p_link: string }
        Returns: undefined
      }
      submit_feedback: {
        Args: {
          p_body: string
          p_client: string
          p_kind: string
          p_release: string
        }
        Returns: string
      }
      uncheck_item: { Args: { p_item_id: string }; Returns: undefined }
      undo_group_checkin_rejection: {
        Args: { p_checkin_id: string; p_group_id: string }
        Returns: undefined
      }
      update_cardio_entry: {
        Args: {
          p_distance_m: number
          p_duration_s: number
          p_effort?: number
          p_entry_id: string
          p_kind: string
          p_note?: string
        }
        Returns: undefined
      }
      update_challenge: {
        Args: {
          p_fine: number
          p_frequency: string
          p_id: string
          p_stake_note: string
          p_target?: number
          p_weeks: number
        }
        Returns: undefined
      }
      update_group: {
        Args: {
          p_color: string
          p_description: string
          p_group_id: string
          p_icon: string
          p_name: string
        }
        Returns: undefined
      }
      update_outing: {
        Args: {
          p_ends_on: string
          p_id: string
          p_lat: number
          p_lng: number
          p_note: string
          p_place_detail: string
          p_place_key: string
          p_place_name: string
          p_starts_on: string
        }
        Returns: undefined
      }
      username_available: { Args: { p_username: string }; Returns: boolean }
      v4_actor: {
        Args: never
        Returns: {
          today: string
          uid: string
        }[]
      }
      v4_cardio_check: {
        Args: {
          p_distance_m: number
          p_duration_s: number
          p_effort: number
          p_kind: string
          p_note: string
        }
        Returns: string
      }
      v4_topic: { Args: { p_topic: string }; Returns: string }
      vote_group_fine: {
        Args: { p_accept: boolean; p_fine_id: string }
        Returns: undefined
      }
      vote_group_photo: {
        Args: { p_checkin_id: string; p_group_id: string; p_vote: string }
        Returns: undefined
      }
      widget_auth: {
        Args: { p_ip_key: string; p_scope: string; p_token_hash: string }
        Returns: Json
      }
      widget_create_checkin: {
        Args: { p_habit_id: string; p_user_id: string }
        Returns: {
          checkin_id: string
          created: boolean
        }[]
      }
      widget_pair: {
        Args: {
          p_code: string
          p_ip_key: string
          p_label: string
          p_previous_token_hash: string
          p_token_hash: string
        }
        Returns: Json
      }
      withdraw_challenge_item: { Args: { p_item_id: string }; Returns: string }
      workout_day_types_valid: {
        Args: { p_day_types: string[] }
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

