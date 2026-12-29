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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      activity_counts: {
        Row: {
          active: number
          audience: string
          bucket: string
          created_at: string
          deleted_at: string | null
          id: string
          level: string
          period_start: string
          program_id: string | null
          signed_in: number
          track_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active: number
          audience: string
          bucket: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          level: string
          period_start: string
          program_id?: string | null
          signed_in: number
          track_id?: string | null
          updated_at?: string
        }
        Update: {
          active?: number
          audience?: string
          bucket?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          level?: string
          period_start?: string
          program_id?: string | null
          signed_in?: number
          track_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_counts_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_counts_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_hours: {
        Row: {
          created_at: string
          deleted_at: string | null
          hour: string
          id: string
          signed_in: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          hour: string
          id?: string
          signed_in?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          hour?: string
          id?: string
          signed_in?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admission_answers: {
        Row: {
          answer: string
          created_at: string
          deleted_at: string | null
          id: string
          participant_id: string
          question_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          participant_id: string
          question_id: string
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          participant_id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admission_answers_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admission_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "admission_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      admission_questions: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          is_required: boolean
          kind: Database["public"]["Enums"]["admission_kind"]
          options: string[] | null
          program_id: string
          question: string
          sort_order: number
          track_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_required?: boolean
          kind?: Database["public"]["Enums"]["admission_kind"]
          options?: string[] | null
          program_id: string
          question: string
          sort_order?: number
          track_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_required?: boolean
          kind?: Database["public"]["Enums"]["admission_kind"]
          options?: string[] | null
          program_id?: string
          question?: string
          sort_order?: number
          track_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "admission_questions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admission_questions_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      ask_answers: {
        Row: {
          answer: string
          created_at: string
          deleted_at: string | null
          id: string
          origin: string
          program_id: string
          question: string
          status: Database["public"]["Enums"]["publish_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          origin?: string
          program_id: string
          question: string
          status?: Database["public"]["Enums"]["publish_status"]
          updated_at?: string
        }
        Update: {
          answer?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          origin?: string
          program_id?: string
          question?: string
          status?: Database["public"]["Enums"]["publish_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ask_answers_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      ask_counts: {
        Row: {
          asked: number
          audience: string
          created_at: string
          day: string
          deleted_at: string | null
          id: string
          outcome: string
          program_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asked?: number
          audience: string
          created_at?: string
          day: string
          deleted_at?: string | null
          id?: string
          outcome: string
          program_id: string
          updated_at?: string
        }
        Update: {
          asked?: number
          audience?: string
          created_at?: string
          day?: string
          deleted_at?: string | null
          id?: string
          outcome?: string
          program_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ask_counts_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      ask_reports: {
        Row: {
          answer: string | null
          audience: string
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          program_id: string
          question: string
          resolved_answer_id: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          audience: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: string
          program_id: string
          question: string
          resolved_answer_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          answer?: string | null
          audience?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          program_id?: string
          question?: string
          resolved_answer_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ask_reports_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ask_reports_resolved_answer_id_fkey"
            columns: ["resolved_answer_id"]
            isOneToOne: false
            referencedRelation: "ask_answers"
            referencedColumns: ["id"]
          },
        ]
      }
      attachments: {
        Row: {
          created_at: string
          deleted_at: string | null
          entity_id: string | null
          entity_table: string | null
          id: string
          mime_type: string
          owner_id: string
          size_bytes: number
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          entity_id?: string | null
          entity_table?: string | null
          id?: string
          mime_type: string
          owner_id: string
          size_bytes: number
          storage_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          entity_id?: string | null
          entity_table?: string | null
          id?: string
          mime_type?: string
          owner_id?: string
          size_bytes?: number
          storage_path?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          after: Json | null
          before: Json | null
          created_at: string
          deleted_at: string | null
          entity_id: string | null
          entity_table: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          deleted_at?: string | null
          entity_id?: string | null
          entity_table: string
          id?: string
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          deleted_at?: string | null
          entity_id?: string | null
          entity_table?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_recitals: {
        Row: {
          booking_id: string
          created_at: string
          deleted_at: string | null
          deleted_by: string | null
          from_day: number
          id: string
          participant_id: string
          plan_id: string
          plan_signature: string
          program_id: string
          recorded_at: string
          recorded_by: string | null
          to_day: number
          units: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          from_day: number
          id?: string
          participant_id: string
          plan_id: string
          plan_signature: string
          program_id: string
          recorded_at?: string
          recorded_by?: string | null
          to_day: number
          units: number
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          deleted_at?: string | null
          deleted_by?: string | null
          from_day?: number
          id?: string
          participant_id?: string
          plan_id?: string
          plan_signature?: string
          program_id?: string
          recorded_at?: string
          recorded_by?: string | null
          to_day?: number
          units?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_recitals_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_recitals_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_recitals_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_recitals_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_slot_executors: {
        Row: {
          created_at: string
          deleted_at: string | null
          executor_no: number
          id: string
          program_id: string
          slot_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          executor_no: number
          id?: string
          program_id: string
          slot_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          executor_no?: number
          id?: string
          program_id?: string
          slot_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_slot_executors_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_slot_executors_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "booking_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_slots: {
        Row: {
          capacity: number
          created_at: string
          deleted_at: string | null
          duration_minutes: number
          executors: number | null
          id: string
          place: string
          program_id: string
          starts_at: string
          type_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number
          executors?: number | null
          id?: string
          place: string
          program_id: string
          starts_at: string
          type_id: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          deleted_at?: string | null
          duration_minutes?: number
          executors?: number | null
          id?: string
          place?: string
          program_id?: string
          starts_at?: string
          type_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_booking_slots_type"
            columns: ["type_id", "program_id"]
            isOneToOne: false
            referencedRelation: "booking_types"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      booking_types: {
        Row: {
          created_at: string
          cutoff_hours: number
          deleted_at: string | null
          description: string
          exam_id: string | null
          executors: number
          id: string
          mode: Database["public"]["Enums"]["booking_mode"]
          name: string
          program_id: string
          quota: number | null
          range_enabled: boolean
          range_max_units: number | null
          reception: Database["public"]["Enums"]["booking_reception"]
          recital_edit_hours: number
          recital_enabled: boolean
          sort_order: number
          track_ids: string[] | null
          updated_at: string
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cutoff_hours?: number
          deleted_at?: string | null
          description?: string
          exam_id?: string | null
          executors?: number
          id?: string
          mode?: Database["public"]["Enums"]["booking_mode"]
          name: string
          program_id: string
          quota?: number | null
          range_enabled?: boolean
          range_max_units?: number | null
          reception?: Database["public"]["Enums"]["booking_reception"]
          recital_edit_hours?: number
          recital_enabled?: boolean
          sort_order?: number
          track_ids?: string[] | null
          updated_at?: string
          visible?: boolean
        }
        Update: {
          created_at?: string
          cutoff_hours?: number
          deleted_at?: string | null
          description?: string
          exam_id?: string | null
          executors?: number
          id?: string
          mode?: Database["public"]["Enums"]["booking_mode"]
          name?: string
          program_id?: string
          quota?: number | null
          range_enabled?: boolean
          range_max_units?: number | null
          reception?: Database["public"]["Enums"]["booking_reception"]
          recital_edit_hours?: number
          recital_enabled?: boolean
          sort_order?: number
          track_ids?: string[] | null
          updated_at?: string
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "booking_types_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_types_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booked_at: string
          cancel_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          created_at: string
          deleted_at: string | null
          from_sequence: number | null
          id: string
          participant_id: string
          program_id: string
          slot_id: string
          to_sequence: number | null
          track_id: string | null
          type_id: string
          unit_count: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booked_at?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          deleted_at?: string | null
          from_sequence?: number | null
          id?: string
          participant_id: string
          program_id: string
          slot_id: string
          to_sequence?: number | null
          track_id?: string | null
          type_id: string
          unit_count?: number | null
          updated_at?: string
        }
        Update: {
          booked_at?: string
          cancel_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          created_at?: string
          deleted_at?: string | null
          from_sequence?: number | null
          id?: string
          participant_id?: string
          program_id?: string
          slot_id?: string
          to_sequence?: number | null
          track_id?: string | null
          type_id?: string
          unit_count?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_bookings_slot"
            columns: ["slot_id", "type_id", "program_id"]
            isOneToOne: false
            referencedRelation: "booking_slots"
            referencedColumns: ["id", "type_id", "program_id"]
          },
        ]
      }
      calendar_exceptions: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          off_date: string
          program_id: string
          track_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          off_date: string
          program_id: string
          track_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          off_date?: string
          program_id?: string
          track_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_exceptions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_calendar_exceptions_track"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      commitment_archive: {
        Row: {
          calendar_date: string
          compensated_at: string | null
          completed_days: number[]
          created_at: string
          deadline: string
          deleted_at: string | null
          id: string
          participant_id: string
          plan_day: number
          plan_id: string
          status: Database["public"]["Enums"]["commitment_status"]
          track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          calendar_date: string
          compensated_at?: string | null
          completed_days?: number[]
          created_at?: string
          deadline: string
          deleted_at?: string | null
          id?: string
          participant_id: string
          plan_day: number
          plan_id: string
          status: Database["public"]["Enums"]["commitment_status"]
          track_id: string
          updated_at?: string
        }
        Update: {
          calendar_date?: string
          compensated_at?: string | null
          completed_days?: number[]
          created_at?: string
          deadline?: string
          deleted_at?: string | null
          id?: string
          participant_id?: string
          plan_day?: number
          plan_id?: string
          status?: Database["public"]["Enums"]["commitment_status"]
          track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commitment_archive_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitment_archive_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commitment_archive_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      content_units: {
        Row: {
          attribution: string | null
          created_at: string
          deleted_at: string | null
          full_text: string | null
          id: string
          label: string | null
          program_id: string
          section_id: string | null
          sequence: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution?: string | null
          created_at?: string
          deleted_at?: string | null
          full_text?: string | null
          id?: string
          label?: string | null
          program_id: string
          section_id?: string | null
          sequence: number
          updated_at?: string
        }
        Update: {
          attribution?: string | null
          created_at?: string
          deleted_at?: string | null
          full_text?: string | null
          id?: string
          label?: string | null
          program_id?: string
          section_id?: string | null
          sequence?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "content_units_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_content_units_section"
            columns: ["section_id", "program_id"]
            isOneToOne: false
            referencedRelation: "material_sections"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      day_completions: {
        Row: {
          completed_at: string
          created_at: string
          day_number: number
          deleted_at: string | null
          id: string
          participant_id: string
          plan_id: string
          track_id: string
          undone_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at: string
          created_at?: string
          day_number: number
          deleted_at?: string | null
          id?: string
          participant_id: string
          plan_id: string
          track_id: string
          undone_at?: string | null
          updated_at?: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          id?: string
          participant_id?: string
          plan_id?: string
          track_id?: string
          undone_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_completions_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_completions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_completions_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      day_openings: {
        Row: {
          created_at: string
          day_number: number
          deleted_at: string | null
          id: string
          opened_at: string
          participant_id: string
          plan_id: string
          track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_number: number
          deleted_at?: string | null
          id?: string
          opened_at: string
          participant_id: string
          plan_id: string
          track_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          id?: string
          opened_at?: string
          participant_id?: string
          plan_id?: string
          track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_openings_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_openings_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_openings_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      day_template_fields: {
        Row: {
          base_amount: number
          created_at: string
          day_template_id: string
          deleted_at: string | null
          id: string
          sort_order: number
          task_field_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_amount: number
          created_at?: string
          day_template_id: string
          deleted_at?: string | null
          id?: string
          sort_order?: number
          task_field_id: string
          updated_at?: string
        }
        Update: {
          base_amount?: number
          created_at?: string
          day_template_id?: string
          deleted_at?: string | null
          id?: string
          sort_order?: number
          task_field_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_template_fields_day_template_id_fkey"
            columns: ["day_template_id"]
            isOneToOne: false
            referencedRelation: "day_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "day_template_fields_task_field_id_fkey"
            columns: ["task_field_id"]
            isOneToOne: false
            referencedRelation: "task_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      day_templates: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          program_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          program_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          program_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "day_templates_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      deadline_history: {
        Row: {
          created_at: string
          deadline: string
          deleted_at: string | null
          effective_from: string
          id: string
          program_id: string
          track_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deadline: string
          deleted_at?: string | null
          effective_from: string
          id?: string
          program_id: string
          track_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          deadline?: string
          deleted_at?: string | null
          effective_from?: string
          id?: string
          program_id?: string
          track_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deadline_history_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_deadline_history_track"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      deduction_criteria: {
        Row: {
          created_at: string
          deduction_value: number
          deleted_at: string | null
          description: string | null
          id: string
          label: string
          program_id: string
          question_id: string | null
          sort_order: number
          updated_at: string
          zeroes_question: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deduction_value: number
          deleted_at?: string | null
          description?: string | null
          id?: string
          label: string
          program_id: string
          question_id?: string | null
          sort_order?: number
          updated_at?: string
          zeroes_question?: boolean
        }
        Update: {
          created_at?: string
          deduction_value?: number
          deleted_at?: string | null
          description?: string | null
          id?: string
          label?: string
          program_id?: string
          question_id?: string | null
          sort_order?: number
          updated_at?: string
          zeroes_question?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "deduction_criteria_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deduction_criteria_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_answers: {
        Row: {
          created_at: string
          deleted_at: string | null
          evaluated_at: string
          evaluation_id: string
          id: string
          opened: number[]
          question_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          evaluated_at?: string
          evaluation_id: string
          id?: string
          opened?: number[]
          question_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          evaluated_at?: string
          evaluation_id?: string
          id?: string
          opened?: number[]
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_answers_evaluation_id_fkey"
            columns: ["evaluation_id"]
            isOneToOne: false
            referencedRelation: "judge_evaluations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_deductions: {
        Row: {
          created_at: string
          criterion_id: string
          deleted_at: string | null
          evaluation_answer_id: string
          id: string
          times: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criterion_id: string
          deleted_at?: string | null
          evaluation_answer_id: string
          id?: string
          times?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          criterion_id?: string
          deleted_at?: string | null
          evaluation_answer_id?: string
          id?: string
          times?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_deductions_criterion_id_fkey"
            columns: ["criterion_id"]
            isOneToOne: false
            referencedRelation: "deduction_criteria"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_deductions_evaluation_answer_id_fkey"
            columns: ["evaluation_answer_id"]
            isOneToOne: false
            referencedRelation: "evaluation_answers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_eligibility: {
        Row: {
          computed_at: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: boolean | null
          decision_reason: string | null
          decision_source: string | null
          deleted_at: string | null
          eligible: boolean
          exam_id: string
          id: string
          participant_id: string
          percent: number
          prerequisite_passed: boolean
          track_id: string | null
          units: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          computed_at: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: boolean | null
          decision_reason?: string | null
          decision_source?: string | null
          deleted_at?: string | null
          eligible: boolean
          exam_id: string
          id?: string
          participant_id: string
          percent: number
          prerequisite_passed: boolean
          track_id?: string | null
          units: number
          updated_at?: string
        }
        Update: {
          computed_at?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: boolean | null
          decision_reason?: string | null
          decision_source?: string | null
          deleted_at?: string | null
          eligible?: boolean
          exam_id?: string
          id?: string
          participant_id?: string
          percent?: number
          prerequisite_passed?: boolean
          track_id?: string | null
          units?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_eligibility_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_eligibility_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_eligibility_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_results: {
        Row: {
          created_at: string
          deleted_at: string | null
          exam_id: string
          full_name: string
          id: string
          outcome: string
          participant_id: string
          percent: number | null
          place: number | null
          prize_label: string | null
          prize_value: string | null
          registration_no: number | null
          tiebreak_id: string | null
          track_id: string
          track_result_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          exam_id: string
          full_name: string
          id?: string
          outcome: string
          participant_id: string
          percent?: number | null
          place?: number | null
          prize_label?: string | null
          prize_value?: string | null
          registration_no?: number | null
          tiebreak_id?: string | null
          track_id: string
          track_result_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          exam_id?: string
          full_name?: string
          id?: string
          outcome?: string
          participant_id?: string
          percent?: number | null
          place?: number | null
          prize_label?: string | null
          prize_value?: string | null
          registration_no?: number | null
          tiebreak_id?: string | null
          track_id?: string
          track_result_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_results_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_results_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_results_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_results_track_result_id_fkey"
            columns: ["track_result_id"]
            isOneToOne: false
            referencedRelation: "exam_track_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_exam_results_tiebreak"
            columns: ["tiebreak_id"]
            isOneToOne: false
            referencedRelation: "exam_tiebreaks"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sessions: {
        Row: {
          closed_at: string | null
          created_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          location: string
          name: string
          opened_at: string | null
          scheduled_at: string
          status: Database["public"]["Enums"]["session_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          exam_id: string
          id?: string
          location?: string
          name: string
          opened_at?: string | null
          scheduled_at: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          deleted_at?: string | null
          exam_id?: string
          id?: string
          location?: string
          name?: string
          opened_at?: string | null
          scheduled_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sessions_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_tiebreaks: {
        Row: {
          created_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          ordered_ids: string[]
          participant_ids: string[]
          percent: number
          raw_scores: string
          reason: string
          recorded_by: string
          track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          exam_id: string
          id?: string
          ordered_ids: string[]
          participant_ids: string[]
          percent: number
          raw_scores?: string
          reason: string
          recorded_by: string
          track_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          exam_id?: string
          id?: string
          ordered_ids?: string[]
          participant_ids?: string[]
          percent?: number
          raw_scores?: string
          reason?: string
          recorded_by?: string
          track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_tiebreaks_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_tiebreaks_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_track_results: {
        Row: {
          approved_at: string
          approved_by: string
          award_percentage: number
          created_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          pass_percentage: number
          places: NonNullable<Json>
          prizes_block_id: string | null
          published_at: string | null
          published_by: string | null
          track_id: string
          updated_at: string
          withdraw_reason: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by: string
          award_percentage: number
          created_at?: string
          deleted_at?: string | null
          exam_id: string
          id?: string
          pass_percentage: number
          places?: NonNullable<Json>
          prizes_block_id?: string | null
          published_at?: string | null
          published_by?: string | null
          track_id: string
          updated_at?: string
          withdraw_reason?: string | null
        }
        Update: {
          approved_at?: string
          approved_by?: string
          award_percentage?: number
          created_at?: string
          deleted_at?: string | null
          exam_id?: string
          id?: string
          pass_percentage?: number
          places?: NonNullable<Json>
          prizes_block_id?: string | null
          published_at?: string | null
          published_by?: string | null
          track_id?: string
          updated_at?: string
          withdraw_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_track_results_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_track_results_prizes_block_id_fkey"
            columns: ["prizes_block_id"]
            isOneToOne: false
            referencedRelation: "page_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_track_results_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      exams: {
        Row: {
          award_percentage: number | null
          closes_at: string | null
          created_at: string
          deleted_at: string | null
          difficulty_easy_pct: number | null
          difficulty_hard_pct: number | null
          difficulty_medium_pct: number | null
          eligibility_at: string | null
          entry_percentage: number | null
          exam_type: Database["public"]["Enums"]["exam_type"]
          id: string
          judge_count: number | null
          max_attempts: number | null
          max_skips: number | null
          name: string
          opens_at: string | null
          pass_percentage: number
          prerequisite_exam_id: string | null
          program_id: string
          question_count: number
          scope_from_pct: number | null
          scope_to_pct: number | null
          seconds_per_question: number | null
          sorted_at: string | null
          stage: Database["public"]["Enums"]["exam_stage"]
          track_id: string | null
          track_question_counts: Json
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          award_percentage?: number | null
          closes_at?: string | null
          created_at?: string
          deleted_at?: string | null
          difficulty_easy_pct?: number | null
          difficulty_hard_pct?: number | null
          difficulty_medium_pct?: number | null
          eligibility_at?: string | null
          entry_percentage?: number | null
          exam_type: Database["public"]["Enums"]["exam_type"]
          id?: string
          judge_count?: number | null
          max_attempts?: number | null
          max_skips?: number | null
          name: string
          opens_at?: string | null
          pass_percentage: number
          prerequisite_exam_id?: string | null
          program_id: string
          question_count: number
          scope_from_pct?: number | null
          scope_to_pct?: number | null
          seconds_per_question?: number | null
          sorted_at?: string | null
          stage: Database["public"]["Enums"]["exam_stage"]
          track_id?: string | null
          track_question_counts?: Json
          updated_at?: string
        }
        Update: {
          award_percentage?: number | null
          closes_at?: string | null
          created_at?: string
          deleted_at?: string | null
          difficulty_easy_pct?: number | null
          difficulty_hard_pct?: number | null
          difficulty_medium_pct?: number | null
          eligibility_at?: string | null
          entry_percentage?: number | null
          exam_type?: Database["public"]["Enums"]["exam_type"]
          id?: string
          judge_count?: number | null
          max_attempts?: number | null
          max_skips?: number | null
          name?: string
          opens_at?: string | null
          pass_percentage?: number
          prerequisite_exam_id?: string | null
          program_id?: string
          question_count?: number
          scope_from_pct?: number | null
          scope_to_pct?: number | null
          seconds_per_question?: number | null
          sorted_at?: string | null
          stage?: Database["public"]["Enums"]["exam_stage"]
          track_id?: string | null
          track_question_counts?: Json
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exams_track_id_program_id_fkey"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "fk_exams_prerequisite"
            columns: ["prerequisite_exam_id", "program_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      field_counts: {
        Row: {
          count: number
          created_at: string
          day_number: number
          deleted_at: string | null
          id: string
          participant_id: string
          plan_id: string
          task_field_id: string
          track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          created_at?: string
          day_number: number
          deleted_at?: string | null
          id?: string
          participant_id: string
          plan_id: string
          task_field_id: string
          track_id: string
          updated_at?: string
        }
        Update: {
          count?: number
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          id?: string
          participant_id?: string
          plan_id?: string
          task_field_id?: string
          track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_counts_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_counts_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_counts_task_field_id_fkey"
            columns: ["task_field_id"]
            isOneToOne: false
            referencedRelation: "task_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_counts_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      field_marks: {
        Row: {
          created_at: string
          day_number: number
          deleted_at: string | null
          id: string
          marked_at: string
          participant_id: string
          plan_id: string
          task_field_id: string
          track_id: string
          undone_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_number: number
          deleted_at?: string | null
          id?: string
          marked_at: string
          participant_id: string
          plan_id: string
          task_field_id: string
          track_id: string
          undone_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          id?: string
          marked_at?: string
          participant_id?: string
          plan_id?: string
          task_field_id?: string
          track_id?: string
          undone_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "field_marks_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_marks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_marks_task_field_id_fkey"
            columns: ["task_field_id"]
            isOneToOne: false
            referencedRelation: "task_fields"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "field_marks_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      group_link_responses: {
        Row: {
          answer: string | null
          answered_at: string | null
          click_count: number
          created_at: string
          deleted_at: string | null
          first_clicked_at: string | null
          first_seen_at: string
          id: string
          last_clicked_at: string | null
          participant_id: string
          remind_after: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          click_count?: number
          created_at?: string
          deleted_at?: string | null
          first_clicked_at?: string | null
          first_seen_at?: string
          id?: string
          last_clicked_at?: string | null
          participant_id: string
          remind_after?: string | null
          updated_at?: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          click_count?: number
          created_at?: string
          deleted_at?: string | null
          first_clicked_at?: string | null
          first_seen_at?: string
          id?: string
          last_clicked_at?: string | null
          participant_id?: string
          remind_after?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_link_responses_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      guide_updates: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          entry_date: string
          id: string
          program_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          entry_date: string
          id?: string
          program_id: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          entry_date?: string
          id?: string
          program_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guide_updates_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      help_entries: {
        Row: {
          answer: string
          category: string
          created_at: string
          deleted_at: string | null
          id: string
          program_id: string
          question: string
          sort_order: number
          status: Database["public"]["Enums"]["publish_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          program_id: string
          question: string
          sort_order?: number
          status?: Database["public"]["Enums"]["publish_status"]
          updated_at?: string
        }
        Update: {
          answer?: string
          category?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          program_id?: string
          question?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["publish_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "help_entries_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      judge_evaluations: {
        Row: {
          approved_at: string | null
          created_at: string
          deleted_at: string | null
          id: string
          judge_id: string
          participant_id: string
          session_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          judge_id: string
          participant_id: string
          session_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          judge_id?: string
          participant_id?: string
          session_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "judge_evaluations_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "judge_evaluations_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      material_sections: {
        Row: {
          audio_url: string | null
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          program_id: string
          sort_order: number
          unit_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          program_id: string
          sort_order: number
          unit_count: number
          updated_at?: string
        }
        Update: {
          audio_url?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          program_id?: string
          sort_order?: number
          unit_count?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "material_sections_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_kinds: {
        Row: {
          code: string
          created_at: string
          deleted_at: string | null
          id: string
          label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          label: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          label?: string
          updated_at?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          kind: string
          payload: NonNullable<Json>
          pushed_at: string | null
          read_at: string | null
          recipient_id: string
          ref_key: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind: string
          payload?: NonNullable<Json>
          pushed_at?: string | null
          read_at?: string | null
          recipient_id: string
          ref_key?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          kind?: string
          payload?: NonNullable<Json>
          pushed_at?: string | null
          read_at?: string | null
          recipient_id?: string
          ref_key?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_kind_fkey"
            columns: ["kind"]
            isOneToOne: false
            referencedRelation: "notification_kinds"
            referencedColumns: ["code"]
          },
        ]
      }
      page_blocks: {
        Row: {
          block_type: Database["public"]["Enums"]["block_type"]
          content: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          id: string
          program_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          block_type: Database["public"]["Enums"]["block_type"]
          content?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          id?: string
          program_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          block_type?: Database["public"]["Enums"]["block_type"]
          content?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          id?: string
          program_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "page_blocks_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          baseline_percentage: number | null
          created_at: string
          credited_at: string | null
          credited_units: number | null
          deleted_at: string | null
          id: string
          joined_at: string
          judge_from: string
          program_id: string
          registration_no: number | null
          status: Database["public"]["Enums"]["participant_status"]
          track_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          baseline_percentage?: number | null
          created_at?: string
          credited_at?: string | null
          credited_units?: number | null
          deleted_at?: string | null
          id?: string
          joined_at?: string
          judge_from?: string
          program_id: string
          registration_no?: number | null
          status?: Database["public"]["Enums"]["participant_status"]
          track_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          baseline_percentage?: number | null
          created_at?: string
          credited_at?: string | null
          credited_units?: number | null
          deleted_at?: string | null
          id?: string
          joined_at?: string
          judge_from?: string
          program_id?: string
          registration_no?: number | null
          status?: Database["public"]["Enums"]["participant_status"]
          track_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fk_participants_track_program"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "participants_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_import_mappings: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          mapping: NonNullable<Json>
          name: string
          program_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          mapping: NonNullable<Json>
          name: string
          program_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          mapping?: NonNullable<Json>
          name?: string
          program_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_import_mappings_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_values: {
        Row: {
          amount: number | null
          created_at: string
          day_number: number
          deleted_at: string | null
          from_sequence: number | null
          id: string
          plan_id: string
          repetition: number | null
          task_field_id: string
          to_sequence: number | null
          updated_at: string
          value: number | null
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          day_number: number
          deleted_at?: string | null
          from_sequence?: number | null
          id?: string
          plan_id: string
          repetition?: number | null
          task_field_id: string
          to_sequence?: number | null
          updated_at?: string
          value?: number | null
        }
        Update: {
          amount?: number | null
          created_at?: string
          day_number?: number
          deleted_at?: string | null
          from_sequence?: number | null
          id?: string
          plan_id?: string
          repetition?: number | null
          task_field_id?: string
          to_sequence?: number | null
          updated_at?: string
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_values_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_values_task_field_id_fkey"
            columns: ["task_field_id"]
            isOneToOne: false
            referencedRelation: "task_fields"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_versions: {
        Row: {
          created_at: string
          created_by: string | null
          deleted_at: string | null
          id: string
          note: string
          plan_id: string
          snapshot: NonNullable<Json>
          updated_at: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          note: string
          plan_id: string
          snapshot: NonNullable<Json>
          updated_at?: string
          version_number: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          deleted_at?: string | null
          id?: string
          note?: string
          plan_id?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_versions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          day_count: number
          deleted_at: string | null
          id: string
          name: string
          program_id: string
          track_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_count?: number
          deleted_at?: string | null
          id?: string
          name: string
          program_id: string
          track_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_count?: number
          deleted_at?: string | null
          id?: string
          name?: string
          program_id?: string
          track_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_plans_track_program"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "plans_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_identities: {
        Row: {
          created_at: string
          deleted_at: string | null
          guardian_phone: string | null
          id: string
          national_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          guardian_phone?: string | null
          id?: string
          national_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          guardian_phone?: string | null
          id?: string
          national_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          birth_date: string | null
          created_at: string
          deleted_at: string | null
          family_name: string | null
          father_name: string | null
          first_name: string | null
          full_name: string
          gender: Database["public"]["Enums"]["gender"] | null
          grandfather_name: string | null
          id: string
          nationality: string | null
          phone: string | null
          phone_secondary: string | null
          purge_after: string | null
          terms_accepted_at: string | null
          terms_version: string | null
          updated_at: string
          user_id: string
          fn_profile_is_complete: boolean | null
        }
        ComputedFields: "fn_profile_is_complete"
        Insert: {
          birth_date?: string | null
          created_at?: string
          deleted_at?: string | null
          family_name?: string | null
          father_name?: string | null
          first_name?: string | null
          full_name: string
          gender?: Database["public"]["Enums"]["gender"] | null
          grandfather_name?: string | null
          id?: string
          nationality?: string | null
          phone?: string | null
          phone_secondary?: string | null
          purge_after?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          birth_date?: string | null
          created_at?: string
          deleted_at?: string | null
          family_name?: string | null
          father_name?: string | null
          first_name?: string | null
          full_name?: string
          gender?: Database["public"]["Enums"]["gender"] | null
          grandfather_name?: string | null
          id?: string
          nationality?: string | null
          phone?: string | null
          phone_secondary?: string | null
          purge_after?: string | null
          terms_accepted_at?: string | null
          terms_version?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      program_group_links: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          image_path: string | null
          link: string
          name: string
          program_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          link: string
          name: string
          program_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_path?: string | null
          link?: string
          name?: string
          program_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_group_links_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      program_schedule: {
        Row: {
          created_at: string
          deleted_at: string | null
          ends_on: string | null
          id: string
          note: string
          program_id: string
          starts_on: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          ends_on?: string | null
          id?: string
          note?: string
          program_id: string
          starts_on: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          ends_on?: string | null
          id?: string
          note?: string
          program_id?: string
          starts_on?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "program_schedule_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      programs: {
        Row: {
          allowed_gender: Database["public"]["Enums"]["gender"] | null
          award_percentage: number | null
          capacity: number | null
          carry_on_transfer: boolean
          compensation_enabled: boolean
          contact: string
          created_at: string
          credit_enabled: boolean
          daily_limit: number
          deleted_at: string | null
          due_from: string
          id: string
          kind: Database["public"]["Enums"]["program_kind"]
          min_age: number | null
          name: string
          participant_label: string
          passing_percentage: number | null
          progress_measure: Database["public"]["Enums"]["progress_measure"]
          registration_closes_at: string | null
          registration_opens_at: string | null
          registration_prefix: string | null
          require_identity: boolean
          require_saudi_phone: boolean
          section_id: string
          section_label: string | null
          slug: string
          sort_order: number
          start_date: string | null
          status: Database["public"]["Enums"]["program_status"]
          summary: string
          unit_few: string | null
          unit_many: string | null
          unit_one: string | null
          unit_singular: string | null
          unit_two: string | null
          updated_at: string
          work_days: number[]
        }
        ComputedFields: never
        Insert: {
          allowed_gender?: Database["public"]["Enums"]["gender"] | null
          award_percentage?: number | null
          capacity?: number | null
          carry_on_transfer?: boolean
          compensation_enabled?: boolean
          contact?: string
          created_at?: string
          credit_enabled?: boolean
          daily_limit?: number
          deleted_at?: string | null
          due_from?: string
          id?: string
          kind?: Database["public"]["Enums"]["program_kind"]
          min_age?: number | null
          name: string
          participant_label?: string
          passing_percentage?: number | null
          progress_measure?: Database["public"]["Enums"]["progress_measure"]
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          registration_prefix?: string | null
          require_identity?: boolean
          require_saudi_phone?: boolean
          section_id: string
          section_label?: string | null
          slug: string
          sort_order?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["program_status"]
          summary?: string
          unit_few?: string | null
          unit_many?: string | null
          unit_one?: string | null
          unit_singular?: string | null
          unit_two?: string | null
          updated_at?: string
          work_days?: number[]
        }
        Update: {
          allowed_gender?: Database["public"]["Enums"]["gender"] | null
          award_percentage?: number | null
          capacity?: number | null
          carry_on_transfer?: boolean
          compensation_enabled?: boolean
          contact?: string
          created_at?: string
          credit_enabled?: boolean
          daily_limit?: number
          deleted_at?: string | null
          due_from?: string
          id?: string
          kind?: Database["public"]["Enums"]["program_kind"]
          min_age?: number | null
          name?: string
          participant_label?: string
          passing_percentage?: number | null
          progress_measure?: Database["public"]["Enums"]["progress_measure"]
          registration_closes_at?: string | null
          registration_opens_at?: string | null
          registration_prefix?: string | null
          require_identity?: boolean
          require_saudi_phone?: boolean
          section_id?: string
          section_label?: string | null
          slug?: string
          sort_order?: number
          start_date?: string | null
          status?: Database["public"]["Enums"]["program_status"]
          summary?: string
          unit_few?: string | null
          unit_many?: string | null
          unit_one?: string | null
          unit_singular?: string | null
          unit_two?: string | null
          updated_at?: string
          work_days?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "programs_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          deleted_at: string | null
          device: string
          endpoint: string
          failing_since: string | null
          id: string
          last_success_at: string | null
          p256dh: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          deleted_at?: string | null
          device: string
          endpoint: string
          failing_since?: string | null
          id?: string
          last_success_at?: string | null
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          deleted_at?: string | null
          device?: string
          endpoint?: string
          failing_since?: string | null
          id?: string
          last_success_at?: string | null
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      question_options: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          is_correct: boolean
          question_id: string
          sort_order: number
          text: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_correct?: boolean
          question_id: string
          sort_order?: number
          text: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_correct?: boolean
          question_id?: string
          sort_order?: number
          text?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_options_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_patterns: {
        Row: {
          created_at: string
          deleted_at: string | null
          difficulty: Database["public"]["Enums"]["question_difficulty"]
          id: string
          name: string
          opening_deduction: number | null
          program_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          difficulty: Database["public"]["Enums"]["question_difficulty"]
          id?: string
          name: string
          opening_deduction?: number | null
          program_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          difficulty?: Database["public"]["Enums"]["question_difficulty"]
          id?: string
          name?: string
          opening_deduction?: number | null
          program_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_patterns_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          content_unit_id: string
          correct_answer_text: string
          created_at: string
          deleted_at: string | null
          id: string
          opening_words: string | null
          parent_question_id: string | null
          pattern_id: string | null
          program_id: string
          question_type: Database["public"]["Enums"]["question_type"]
          score: number
          text: string
          track_id: string | null
          unit_sequences: number[] | null
          updated_at: string
          usage: Database["public"]["Enums"]["question_usage"]
        }
        ComputedFields: never
        Insert: {
          content_unit_id: string
          correct_answer_text?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          opening_words?: string | null
          parent_question_id?: string | null
          pattern_id?: string | null
          program_id: string
          question_type: Database["public"]["Enums"]["question_type"]
          score?: number
          text: string
          track_id?: string | null
          unit_sequences?: number[] | null
          updated_at?: string
          usage?: Database["public"]["Enums"]["question_usage"]
        }
        Update: {
          content_unit_id?: string
          correct_answer_text?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          opening_words?: string | null
          parent_question_id?: string | null
          pattern_id?: string | null
          program_id?: string
          question_type?: Database["public"]["Enums"]["question_type"]
          score?: number
          text?: string
          track_id?: string | null
          unit_sequences?: number[] | null
          updated_at?: string
          usage?: Database["public"]["Enums"]["question_usage"]
        }
        Relationships: [
          {
            foreignKeyName: "fk_questions_parent"
            columns: ["parent_question_id", "program_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "fk_questions_pattern"
            columns: ["pattern_id", "program_id"]
            isOneToOne: false
            referencedRelation: "question_patterns"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "questions_content_unit_id_program_id_fkey"
            columns: ["content_unit_id", "program_id"]
            isOneToOne: false
            referencedRelation: "content_units"
            referencedColumns: ["id", "program_id"]
          },
          {
            foreignKeyName: "questions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_track_id_program_id_fkey"
            columns: ["track_id", "program_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id", "program_id"]
          },
        ]
      }
      rate_limit_events: {
        Row: {
          bucket: string
          created_at: string
          deleted_at: string | null
          id: string
          occurred_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          occurred_at?: string
          updated_at?: string
        }
        Update: {
          bucket?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          occurred_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      remote_answers: {
        Row: {
          answered_at: string | null
          attempt_id: string
          created_at: string
          deleted_at: string | null
          id: string
          is_skipped: boolean
          marks: Json
          opened: number[]
          question_id: string
          selected_option_ids: string[]
          text_opened_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          attempt_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_skipped?: boolean
          marks?: Json
          opened?: number[]
          question_id: string
          selected_option_ids?: string[]
          text_opened_at?: string | null
          updated_at?: string
        }
        Update: {
          answered_at?: string | null
          attempt_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_skipped?: boolean
          marks?: Json
          opened?: number[]
          question_id?: string
          selected_option_ids?: string[]
          text_opened_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "remote_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "remote_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
        ]
      }
      remote_attempts: {
        Row: {
          attempt_no: number
          created_at: string
          current_index: number
          current_started_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          participant_id: string
          question_ids: string[]
          skips_used: number
          started_at: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_no: number
          created_at?: string
          current_index?: number
          current_started_at?: string
          deleted_at?: string | null
          exam_id: string
          id?: string
          participant_id: string
          question_ids: string[]
          skips_used?: number
          started_at?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          attempt_no?: number
          created_at?: string
          current_index?: number
          current_started_at?: string
          deleted_at?: string | null
          exam_id?: string
          id?: string
          participant_id?: string
          question_ids?: string[]
          skips_used?: number
          started_at?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "remote_attempts_exam_id_fkey"
            columns: ["exam_id"]
            isOneToOne: false
            referencedRelation: "exams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "remote_attempts_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
        ]
      }
      retroactive_entries: {
        Row: {
          created_at: string
          deleted_at: string | null
          entered_at: string
          entered_by: string
          evaluation_id: string
          id: string
          reason: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          entered_at?: string
          entered_by: string
          evaluation_id: string
          id?: string
          reason: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          entered_at?: string
          entered_by?: string
          evaluation_id?: string
          id?: string
          reason?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "retroactive_entries_evaluation_id_fkey"
            columns: ["evaluation_id"]
            isOneToOne: false
            referencedRelation: "judge_evaluations"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          permission_code: string
          role_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          permission_code: string
          role_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          permission_code?: string
          role_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      roles: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          is_system: boolean
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          is_system?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      sections: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          name: string
          parent_id: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          name?: string
          parent_id?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sections_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "sections"
            referencedColumns: ["id"]
          },
        ]
      }
      session_judges: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          session_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          session_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          session_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_judges_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      session_participants: {
        Row: {
          absent_at: string | null
          absent_by: string | null
          absent_reason: string | null
          created_at: string
          deleted_at: string | null
          id: string
          participant_id: string
          question_ids: string[]
          session_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          absent_at?: string | null
          absent_by?: string | null
          absent_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          participant_id: string
          question_ids?: string[]
          session_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          absent_at?: string | null
          absent_by?: string | null
          absent_reason?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          participant_id?: string
          question_ids?: string[]
          session_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_participants_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_participants_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "exam_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string
          id: string
          key: string
          scope_program_id: string | null
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description: string
          id?: string
          key: string
          scope_program_id?: string | null
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string
          id?: string
          key?: string
          scope_program_id?: string | null
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      storage_purge_queue: {
        Row: {
          bucket: string
          created_at: string
          deleted_at: string | null
          id: string
          path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          path: string
          updated_at?: string
        }
        Update: {
          bucket?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          path?: string
          updated_at?: string
        }
        Relationships: []
      }
      task_fields: {
        Row: {
          count_unit: string | null
          created_at: string
          default_repetition: number | null
          deleted_at: string | null
          id: string
          is_base: boolean
          is_constrained: boolean
          is_material_linked: boolean
          is_required: boolean
          kind: Database["public"]["Enums"]["field_kind"]
          label: string
          program_id: string
          sort_order: number
          text_display: Database["public"]["Enums"]["unit_text_display"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          count_unit?: string | null
          created_at?: string
          default_repetition?: number | null
          deleted_at?: string | null
          id?: string
          is_base?: boolean
          is_constrained?: boolean
          is_material_linked?: boolean
          is_required?: boolean
          kind: Database["public"]["Enums"]["field_kind"]
          label: string
          program_id: string
          sort_order?: number
          text_display?: Database["public"]["Enums"]["unit_text_display"]
          updated_at?: string
        }
        Update: {
          count_unit?: string | null
          created_at?: string
          default_repetition?: number | null
          deleted_at?: string | null
          id?: string
          is_base?: boolean
          is_constrained?: boolean
          is_material_linked?: boolean
          is_required?: boolean
          kind?: Database["public"]["Enums"]["field_kind"]
          label?: string
          program_id?: string
          sort_order?: number
          text_display?: Database["public"]["Enums"]["unit_text_display"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_fields_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      track_change_requests: {
        Row: {
          baseline_percentage: number
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_by_label: string | null
          deleted_at: string | null
          direction: Database["public"]["Enums"]["change_direction"]
          from_track_id: string
          id: string
          participant_id: string
          reason: string
          status: Database["public"]["Enums"]["request_status"]
          to_track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baseline_percentage: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_label?: string | null
          deleted_at?: string | null
          direction: Database["public"]["Enums"]["change_direction"]
          from_track_id: string
          id?: string
          participant_id: string
          reason: string
          status?: Database["public"]["Enums"]["request_status"]
          to_track_id: string
          updated_at?: string
        }
        Update: {
          baseline_percentage?: number
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_label?: string | null
          deleted_at?: string | null
          direction?: Database["public"]["Enums"]["change_direction"]
          from_track_id?: string
          id?: string
          participant_id?: string
          reason?: string
          status?: Database["public"]["Enums"]["request_status"]
          to_track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "track_change_requests_from_track_id_fkey"
            columns: ["from_track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "track_change_requests_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "track_change_requests_to_track_id_fkey"
            columns: ["to_track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      track_content_ranges: {
        Row: {
          created_at: string
          deleted_at: string | null
          from_sequence: number
          id: string
          sort_order: number
          to_sequence: number
          track_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          from_sequence: number
          id?: string
          sort_order?: number
          to_sequence: number
          track_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          from_sequence?: number
          id?: string
          sort_order?: number
          to_sequence?: number
          track_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "track_content_ranges_track_id_fkey"
            columns: ["track_id"]
            isOneToOne: false
            referencedRelation: "tracks"
            referencedColumns: ["id"]
          },
        ]
      }
      tracks: {
        Row: {
          capacity: number | null
          compensation_enabled: boolean | null
          created_at: string
          credit_enabled: boolean | null
          daily_limit: number | null
          deleted_at: string | null
          description: string
          due_from: string | null
          exceptions_overridden: boolean
          id: string
          material_url: string | null
          max_age: number | null
          min_age: number | null
          name: string
          program_id: string
          progress_measure:
            | Database["public"]["Enums"]["progress_measure"]
            | null
          sort_order: number
          start_date: string | null
          start_date_overridden: boolean
          updated_at: string
          work_days: number[] | null
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          compensation_enabled?: boolean | null
          created_at?: string
          credit_enabled?: boolean | null
          daily_limit?: number | null
          deleted_at?: string | null
          description?: string
          due_from?: string | null
          exceptions_overridden?: boolean
          id?: string
          material_url?: string | null
          max_age?: number | null
          min_age?: number | null
          name: string
          program_id: string
          progress_measure?:
            | Database["public"]["Enums"]["progress_measure"]
            | null
          sort_order?: number
          start_date?: string | null
          start_date_overridden?: boolean
          updated_at?: string
          work_days?: number[] | null
        }
        Update: {
          capacity?: number | null
          compensation_enabled?: boolean | null
          created_at?: string
          credit_enabled?: boolean | null
          daily_limit?: number | null
          deleted_at?: string | null
          description?: string
          due_from?: string | null
          exceptions_overridden?: boolean
          id?: string
          material_url?: string | null
          max_age?: number | null
          min_age?: number | null
          name?: string
          program_id?: string
          progress_measure?:
            | Database["public"]["Enums"]["progress_measure"]
            | null
          sort_order?: number
          start_date?: string | null
          start_date_overridden?: boolean
          updated_at?: string
          work_days?: number[] | null
        }
        Relationships: [
          {
            foreignKeyName: "tracks_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          deleted_at: string | null
          id: string
          role_id: string
          scope_program_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          role_id: string
          scope_program_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          id?: string
          role_id?: string
          scope_program_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_user_roles_scope_program"
            columns: ["scope_program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "roles"
            referencedColumns: ["id"]
          },
        ]
      }
      voices: {
        Row: {
          body: string
          closed_at: string | null
          context: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          id: string
          image_bytes: number | null
          image_path: string | null
          kind: string
          participant_id: string | null
          program_id: string | null
          replied_at: string | null
          replied_by: string | null
          replied_by_label: string | null
          reply: string | null
          reply_seen_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          closed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_bytes?: number | null
          image_path?: string | null
          kind: string
          participant_id?: string | null
          program_id?: string | null
          replied_at?: string | null
          replied_by?: string | null
          replied_by_label?: string | null
          reply?: string | null
          reply_seen_at?: string | null
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          closed_at?: string | null
          context?: NonNullable<Json>
          created_at?: string
          deleted_at?: string | null
          id?: string
          image_bytes?: number | null
          image_path?: string | null
          kind?: string
          participant_id?: string | null
          program_id?: string | null
          replied_at?: string | null
          replied_by?: string | null
          replied_by_label?: string | null
          reply?: string | null
          reply_seen_at?: string | null
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voices_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voices_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      fn_account_by_identity: {
        Args: { p_national_id: string }
        Returns: string
      }
      fn_account_email: { Args: { p_user_id: string }; Returns: string }
      fn_account_fit_change: {
        Args: {
          p_new_birth: string
          p_new_gender: Database["public"]["Enums"]["gender"]
          p_old_birth: string
          p_old_gender: Database["public"]["Enums"]["gender"]
          p_user_id: string
        }
        Returns: {
          kind: string
          message: string
        }[]
      }
      fn_account_fit_core: {
        Args: {
          p_birth: string
          p_gender: Database["public"]["Enums"]["gender"]
          p_user_id: string
        }
        Returns: {
          kind: string
          message: string
          scope: string
        }[]
      }
      fn_account_fit_issues: {
        Args: {
          p_birth: string
          p_gender: Database["public"]["Enums"]["gender"]
          p_user_id: string
        }
        Returns: {
          kind: string
          message: string
        }[]
      }
      fn_accounts_list: {
        Args: {
          p_desc?: boolean
          p_duplicate?: string
          p_limit?: number
          p_name_words?: string[]
          p_offset?: number
          p_phone?: string
          p_program?: string
          p_sort?: string
          p_status?: string
          p_user_id?: string
        }
        Returns: {
          created_at: string
          deleted_at: string
          full_name: string
          has_program: boolean
          id: string
          phone: string
          programs: string[]
          purge_after: string
          same_identity: string[]
          same_phone: string[]
          total: number
          user_id: string
        }[]
      }
      fn_activity_bucket: {
        Args: { p_at: string; p_bucket: string }
        Returns: string
      }
      fn_activity_heatmap: {
        Args: {
          p_audience: string
          p_from: string
          p_program?: string
          p_to: string
          p_track?: string
        }
        Returns: {
          average: number
          hour: number
          weekday: number
        }[]
      }
      fn_activity_rollup: { Args: Record<PropertyKey, never>; Returns: number }
      fn_activity_stats: {
        Args: {
          p_audience: string
          p_bucket: string
          p_from: string
          p_program?: string
          p_to: string
          p_track?: string
        }
        Returns: {
          active: number
          period_start: string
          signed_in: number
        }[]
      }
      fn_activity_touch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fn_admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: undefined
      }
      fn_admin_recital_guard: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: string
      }
      fn_admin_record_recital: {
        Args: {
          p_booking_id: string
          p_from_day: number
          p_reason: string
          p_to_day: number
        }
        Returns: string
      }
      fn_admin_undo_recital: {
        Args: { p_reason: string; p_recital_id: string }
        Returns: undefined
      }
      fn_admin_update_profile: {
        Args: {
          p_confirmed?: string
          p_data: Json
          p_seen_updated_at: string
          p_user_id: string
        }
        Returns: undefined
      }
      fn_admission_list_answer_ok: {
        Args: { p_answer: string; p_options: string[] }
        Returns: boolean
      }
      fn_admission_option_counts: {
        Args: { p_program_id: string }
        Returns: {
          answered: number
          option: string
          ordinal: number
          question_id: string
        }[]
      }
      fn_admission_options_valid: {
        Args: { p_options: string[] }
        Returns: boolean
      }
      fn_admission_other_answers: {
        Args: { p_program_id: string }
        Returns: {
          answered: number
          question_id: string
          text: string
        }[]
      }
      fn_age_fits: {
        Args: { p_age: number; p_max: number; p_min: number }
        Returns: boolean
      }
      fn_age_years: { Args: { p_birth: string }; Returns: number }
      fn_announce_trial: { Args: { p_exam_id: string }; Returns: number }
      fn_answer_blocks: { Args: { p_text: string }; Returns: number }
      fn_answer_correct: {
        Args: { p_question_id: string; p_selected: string[] }
        Returns: boolean
      }
      fn_answer_question: {
        Args: {
          p_attempt_id: string
          p_option_ids: string[]
          p_question_id: string
        }
        Returns: Json
      }
      fn_apply_sorting: {
        Args: { p_exam_id: string; p_overrides?: Json }
        Returns: {
          not_qualified: number
          qualified: number
        }[]
      }
      fn_approve_track_results: {
        Args: { p_exam_id: string; p_track_id: string }
        Returns: number
      }
      fn_ar_digits: { Args: { p_value: string }; Returns: string }
      fn_archive_booking_slot: {
        Args: { p_slot_id: string }
        Returns: undefined
      }
      fn_archive_booking_type: {
        Args: { p_type_id: string }
        Returns: undefined
      }
      fn_archive_track: { Args: { p_track_id: string }; Returns: number }
      fn_archive_voice: { Args: { p_id: string }; Returns: undefined }
      fn_ask_config: {
        Args: Record<PropertyKey, never>
        Returns: {
          enabled: boolean
          model: string
        }[]
      }
      fn_ask_count: {
        Args: { p_audience: string; p_outcome: string; p_program_id: string }
        Returns: undefined
      }
      fn_ask_overview: {
        Args: { p_program_id: string }
        Returns: {
          asked_24h: number
          open_blocked: number
          open_flagged: number
          open_unanswered: number
        }[]
      }
      fn_ask_report: {
        Args: {
          p_answer?: string
          p_audience: string
          p_kind: string
          p_program_id: string
          p_question: string
        }
        Returns: string
      }
      fn_ask_resolve: {
        Args: { p_answer: string; p_question: string; p_report_id: string }
        Returns: string
      }
      fn_ask_sources: {
        Args: { p_program_id: string }
        Returns: {
          answer: string
          question: string
        }[]
      }
      fn_ask_usage: {
        Args: { p_program_id: string }
        Returns: {
          first_day: string
          last_7: number
          outcome: string
          student_total: number
          today: number
          total: number
        }[]
      }
      fn_attach_voice_image: {
        Args: { p_path: string; p_voice_id: string }
        Returns: undefined
      }
      fn_attempt_deadline: { Args: { p_attempt_id: string }; Returns: string }
      fn_attempt_done: { Args: { p_attempt_id: string }; Returns: boolean }
      fn_attempt_score: {
        Args: { p_attempt_id: string }
        Returns: {
          max_score: number
          percent: number
          score: number
        }[]
      }
      fn_attempt_state: {
        Args: { p_attempt_id: string; p_index?: number }
        Returns: Json
      }
      fn_attention_items: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          kind: string
          program_id: string
          program_name: string
        }[]
      }
      fn_audit_field_change: {
        Args: {
          p_action: string
          p_after: Json
          p_before: Json
          p_entity: string
          p_flags: Json
          p_hidden: string[]
          p_owner: string
          p_table: string
        }
        Returns: undefined
      }
      fn_auth_showcase: { Args: Record<PropertyKey, never>; Returns: Json }
      fn_bank_coverage: {
        Args: { p_program_id: string }
        Returns: {
          available: number
          easy_available: number
          easy_needed: number
          exam_id: string
          exam_name: string
          hard_available: number
          hard_needed: number
          medium_available: number
          medium_needed: number
          needed: number
          orphans: number
          scope_units: number
          track_id: string
          track_name: string
          untagged: number
        }[]
      }
      fn_book_slot: {
        Args: {
          p_from?: number
          p_participant_id: string
          p_slot_id: string
          p_to?: number
        }
        Returns: string
      }
      fn_booking_duties: {
        Args: { p_booking_id: string }
        Returns: {
          day_number: number
          ord_from: number
          ord_to: number
          recital_id: string
          this_booking: boolean
          track_id: string
          units: number
        }[]
      }
      fn_booking_eligible: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: boolean
      }
      fn_booking_lock: {
        Args: { p_participant_id: string; p_slot_id: string; p_type_id: string }
        Returns: undefined
      }
      fn_booking_place: {
        Args: {
          p_exclude?: string
          p_from: number
          p_participant_id: string
          p_slot_id: string
          p_to: number
        }
        Returns: string
      }
      fn_booking_reciter_candidates: {
        Args: { p_program_id: string }
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      fn_booking_slot_counts: {
        Args: { p_program_id: string }
        Returns: {
          booked: number
          slot_id: string
        }[]
      }
      fn_booking_slot_reciters: {
        Args: { p_program_id: string }
        Returns: {
          executor_no: number
          full_name: string
          slot_id: string
          user_id: string
        }[]
      }
      fn_bootstrap_admin: {
        Args: { p_full_name: string; p_phone: string; p_user_id: string }
        Returns: string
      }
      fn_can_grant_role: {
        Args: {
          p_program_id?: string
          p_role_id: string
          p_target_user: string
        }
        Returns: boolean
      }
      fn_can_read_recitals: { Args: { p_slot_id: string }; Returns: boolean }
      fn_cancel_booking: { Args: { p_booking_id: string }; Returns: undefined }
      fn_carry_units: {
        Args: { p_participant_id: string; p_to_track_id: string }
        Returns: number
      }
      fn_change_booking_range: {
        Args: { p_booking_id: string; p_from: number; p_to: number }
        Returns: undefined
      }
      fn_close_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fn_close_session_if_complete: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      fn_complete_day_at: {
        Args: {
          p_at: string
          p_day: number
          p_participant_id: string
          p_plan_id: string
          p_track_id: string
        }
        Returns: boolean
      }
      fn_compute_eligibility: {
        Args: { p_exam_id: string; p_limit?: number; p_offset: number }
        Returns: {
          computed: number
          total: number
        }[]
      }
      fn_count_repetition: {
        Args: {
          p_day: number
          p_delta: number
          p_field_id: string
          p_participant_id: string
        }
        Returns: number
      }
      fn_count_repetition_at: {
        Args: {
          p_at: string
          p_day: number
          p_delta: number
          p_field_id: string
          p_participant_id: string
        }
        Returns: number
      }
      fn_create_plan: {
        Args: { p_copy?: boolean; p_program_id: string; p_track_id: string }
        Returns: string
      }
      fn_credit_span: {
        Args: { p_plan_id: string; p_units: number }
        Returns: number
      }
      fn_credited_days_at: {
        Args: {
          p_at: string
          p_participant_id: string
          p_plan_id: string
          p_track_id: string
        }
        Returns: number
      }
      fn_customize_engine_setting: {
        Args: { p_key: string; p_track_id: string }
        Returns: undefined
      }
      fn_cut_at: {
        Args: { p_date: string; p_program_id: string; p_track_id: string }
        Returns: string
      }
      fn_dashboard_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          participants: number
          programs: number
          published: number
          role_holders: number
        }[]
      }
      fn_day_tasks: {
        Args: { p_day?: number; p_participant_id: string }
        Returns: {
          amount: number
          count: number
          count_unit: string
          day_number: number
          is_material_linked: boolean
          is_required: boolean
          kind: Database["public"]["Enums"]["field_kind"]
          label: string
          marked_at: string
          ord_from: number
          ord_to: number
          repetition: number
          sort_order: number
          task_field_id: string
          value: number
        }[]
      }
      fn_day_template_program_id: {
        Args: { p_template_id: string }
        Returns: string
      }
      fn_deadline_at: {
        Args: { p_date: string; p_program_id: string; p_track_id: string }
        Returns: string
      }
      fn_decide_track_change: {
        Args: { p_decision: string; p_program_id: string; p_request_id: string }
        Returns: undefined
      }
      fn_delete_account: { Args: { p_user_id: string }; Returns: undefined }
      fn_deleted_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          deleted_at: string
          full_name: string
          is_staff: boolean
          purge_after: string
          user_id: string
        }[]
      }
      fn_difficulty_quotas: {
        Args: { p_easy: number; p_hard: number; p_medium: number; p_n: number }
        Returns: number[]
      }
      fn_distribute_participants: {
        Args: { p_exam_id: string; p_limit?: number }
        Returns: {
          assigned: number
          remaining: number
        }[]
      }
      fn_done_days_at: {
        Args: {
          p_at: string
          p_participant_id: string
          p_plan_id: string
          p_track_id: string
        }
        Returns: number
      }
      fn_draw_fits: {
        Args: { p_book: boolean; p_id: string }
        Returns: boolean
      }
      fn_draw_oral: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: string[]
      }
      fn_draw_paper: {
        Args: {
          p_exam_id: string
          p_exclude: string[]
          p_least_seen: boolean
          p_like: string
          p_n: number
          p_participant_id: string
        }
        Returns: string[]
      }
      fn_due_days_at: {
        Args: {
          p_at: string
          p_base: number
          p_day_count: number
          p_program_id: string
          p_start: string
          p_track_id: string
        }
        Returns: number
      }
      fn_eligibility_eval: {
        Args: { p_at: string; p_exam_id: string; p_participant_id: string }
        Returns: {
          eligible: boolean
          percent: number
          prerequisite_passed: boolean
          units: number
        }[]
      }
      fn_eligibility_scope: {
        Args: { p_exam_id: string }
        Returns: {
          n: number
          participant_id: string
        }[]
      }
      fn_eligibility_status: {
        Args: { p_exam_id: string }
        Returns: {
          computed: number
          oldest: string
          ready: boolean
          total: number
        }[]
      }
      fn_engine_access: {
        Args: { p_participant_id: string; p_write: boolean }
        Returns: undefined
      }
      fn_engine_lock: { Args: { p_participant_id: string }; Returns: undefined }
      fn_engine_require_day: {
        Args: {
          p_at: string
          p_day: number
          p_done_ok: boolean
          p_participant_id: string
        }
        Returns: Json
      }
      fn_engine_scope_check: {
        Args: { p_program_id: string; p_track_id: string }
        Returns: undefined
      }
      fn_engine_settings: {
        Args: { p_program_id: string; p_track_id?: string }
        Returns: {
          compensation_enabled: boolean
          credit_enabled: boolean
          daily_limit: number
          due_from: string
          exceptions: string[]
          progress_measure: Database["public"]["Enums"]["progress_measure"]
          start_date: string
          work_days: number[]
        }[]
      }
      fn_evaluation_judge: {
        Args: { p_judge_id: string; p_session_id: string }
        Returns: string
      }
      fn_evaluation_total: {
        Args: { p_evaluation_id: string }
        Returns: number
      }
      fn_exam_best: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: {
          attempts: number
          best_percent: number
          passed: boolean
        }[]
      }
      fn_exam_criteria: {
        Args: { p_exam_id: string }
        Returns: {
          description: string
          id: string
          label: string
        }[]
      }
      fn_exam_gate: { Args: { p_exam_id: string }; Returns: string[] }
      fn_exam_judge_candidates: {
        Args: { p_program_id: string }
        Returns: {
          full_name: string
          user_id: string
        }[]
      }
      fn_exam_lock_state: {
        Args: { p_program_id: string }
        Returns: {
          exam_id: string
          locked: boolean
        }[]
      }
      fn_exam_participant: { Args: { p_exam_id: string }; Returns: string }
      fn_exam_pool: {
        Args: {
          p_exam_id: string
          p_exclude: string[]
          p_participant_id: string
        }
        Returns: string[]
      }
      fn_exam_results: {
        Args: { p_exam_id: string }
        Returns: {
          attempts: number
          best_percent: number
          full_name: string
          open_attempt: boolean
          participant_id: string
          passed: boolean
          registration_no: number
          texts_opened: number
          track_id: string
        }[]
      }
      fn_exam_seen: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: {
          n: number
          question_id: string
        }[]
      }
      fn_exam_started: { Args: { p_exam_id: string }; Returns: boolean }
      fn_export_accounts: {
        Args: {
          p_desc?: boolean
          p_duplicate?: string
          p_name_words?: string[]
          p_phone?: string
          p_program?: string
          p_sort?: string
          p_status?: string
          p_user_id?: string
        }
        Returns: Json
      }
      fn_export_results: {
        Args: { p_exam_id: string }
        Returns: {
          full_name: string
          guardian_phone: string
          outcome: string
          percent: number
          phone: string
          place: number
          prize_label: string
          prize_value: string
          published: boolean
          registration_no: number
          track_name: string
        }[]
      }
      fn_final_eligibility: {
        Args: { p_exam_id: string }
        Returns: {
          eligible: boolean
          full_name: string
          participant_id: string
          percent: number
          prerequisite_passed: boolean
          registration_no: number
          status: Database["public"]["Enums"]["participant_status"]
          track_id: string
        }[]
      }
      fn_final_scores: {
        Args: { p_exam_id: string; p_track_id?: string }
        Returns: {
          absent: boolean
          approved: number
          final_score: number
          full_name: string
          judges: number
          max_score: number
          participant_id: string
          percent: number
          registration_no: number
          session_name: string
          track_id: string
        }[]
      }
      fn_follows_plan: {
        Args: { p_status: Database["public"]["Enums"]["participant_status"] }
        Returns: boolean
      }
      fn_group_answer: {
        Args: { p_answer: string; p_participant_id: string }
        Returns: undefined
      }
      fn_group_click: { Args: { p_participant_id: string }; Returns: string }
      fn_group_nudge: {
        Args: { p_participant_id: string }
        Returns: {
          clicked: boolean
          image_path: string
          name: string
          program_id: string
        }[]
      }
      fn_group_roster: {
        Args: { p_program_id: string }
        Returns: {
          answered_at: string
          done_days: number
          first_clicked_at: string
          full_name: string
          id: string
          last_active_at: string
          phone: string
          registration_no: number
          remind_after: string
          state: string
          track_id: string
          track_name: string
        }[]
      }
      fn_has_permission: {
        Args: { p_code: string; p_program_id?: string }
        Returns: boolean
      }
      fn_hit_rate_limit: {
        Args: { p_bucket: string; p_max: number; p_seconds: number }
        Returns: boolean
      }
      fn_home_featured: { Args: Record<PropertyKey, never>; Returns: string }
      fn_identity_masked: {
        Args: { p_user_id: string }
        Returns: {
          guardian_phone: string
          is_full: boolean
          national_id: string
        }[]
      }
      fn_import_questions: {
        Args: { p_program_id: string; p_rows: Json }
        Returns: number
      }
      fn_inbox_list: {
        Args: { p_kind?: string; p_program_id?: string; p_status?: string }
        Returns: {
          created_at: string
          has_reply: boolean
          id: string
          kind: string
          program_id: string
          program_name: string
          registration_no: number
          registration_prefix: string
          sender_name: string
          status: string
          title: string
          track_name: string
        }[]
      }
      fn_inherit_engine_setting: {
        Args: { p_key: string; p_track_id: string }
        Returns: undefined
      }
      fn_is_active: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_is_program_day: {
        Args: { p_date: string; p_program_id: string; p_track_id: string }
        Returns: boolean
      }
      fn_is_session_judge: { Args: { p_session_id: string }; Returns: boolean }
      fn_journey_state: { Args: { p_participant_id: string }; Returns: Json }
      fn_journey_state_at: {
        Args: { p_at: string; p_participant_id: string }
        Returns: Json
      }
      fn_judge_approve: {
        Args: {
          p_judge_id?: string
          p_participant_id: string
          p_reason?: string
          p_session_id: string
        }
        Returns: Json
      }
      fn_judge_mark: {
        Args: {
          p_criterion_ids: string[]
          p_judge_id?: string
          p_opened?: number[]
          p_participant_id: string
          p_question_id: string
          p_reason?: string
          p_session_id: string
        }
        Returns: Json
      }
      fn_judge_session: {
        Args: { p_judge_id?: string; p_session_id: string }
        Returns: {
          absent: boolean
          approved: boolean
          evaluated: number
          full_name: string
          participant_id: string
          registration_no: number
          sort_order: number
          total: number
          track_name: string
        }[]
      }
      fn_judge_sessions: {
        Args: Record<PropertyKey, never>
        Returns: {
          approved: number
          exam_name: string
          location: string
          name: string
          participants: number
          scheduled_at: string
          session_id: string
          status: Database["public"]["Enums"]["session_status"]
        }[]
      }
      fn_judge_sheet: {
        Args: {
          p_judge_id?: string
          p_participant_id: string
          p_session_id: string
        }
        Returns: Json
      }
      fn_local_now: { Args: { p_at?: string }; Returns: string }
      fn_mark_absent: {
        Args: {
          p_absent: boolean
          p_participant_id: string
          p_reason: string
          p_session_id: string
        }
        Returns: undefined
      }
      fn_mark_field: {
        Args: { p_day: number; p_field_id: string; p_participant_id: string }
        Returns: Json
      }
      fn_mark_field_at: {
        Args: {
          p_at: string
          p_day: number
          p_field_id: string
          p_participant_id: string
        }
        Returns: Json
      }
      fn_mark_notifications_seen: { Args: { p_until: string }; Returns: number }
      fn_mark_voices_seen: { Args: Record<PropertyKey, never>; Returns: number }
      fn_move_booking: {
        Args: {
          p_booking_id: string
          p_from?: number
          p_slot_id: string
          p_to?: number
        }
        Returns: string
      }
      fn_move_participant: {
        Args: { p_participant_id: string; p_session_id: string }
        Returns: undefined
      }
      fn_my_attempt_locked: {
        Args: { p_attempt_id: string }
        Returns: {
          attempt_no: number
          created_at: string
          current_index: number
          current_started_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          participant_id: string
          question_ids: string[]
          skips_used: number
          started_at: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "remote_attempts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_my_bookable: {
        Args: { p_participant_id: string }
        Returns: {
          booked: number
          capacity: number
          closes_at: string
          cutoff_hours: number
          description: string
          duration_minutes: number
          for_exam: boolean
          mine: boolean
          mode: Database["public"]["Enums"]["booking_mode"]
          place: string
          quota: number
          range_enabled: boolean
          range_max_units: number
          slot_id: string
          starts_at: string
          type_id: string
          type_name: string
          used: number
        }[]
      }
      fn_my_booking_row: {
        Args: { p_booking_id: string }
        Returns: {
          closes_at: string
          id: string
          participant_id: string
          slot_id: string
          type_id: string
        }[]
      }
      fn_my_bookings: {
        Args: { p_participant_id: string }
        Returns: {
          booking_id: string
          closes_at: string
          duration_minutes: number
          from_sequence: number
          mode: Database["public"]["Enums"]["booking_mode"]
          place: string
          queue: number
          range_enabled: boolean
          reception: Database["public"]["Enums"]["booking_reception"]
          recital_closes_at: string
          recital_enabled: boolean
          recitals: Json
          slot_id: string
          starts_at: string
          to_sequence: number
          type_id: string
          type_name: string
          unit_count: number
        }[]
      }
      fn_my_calendar: {
        Args: { p_from: string; p_participant_id: string; p_to: string }
        Returns: {
          calendar_date: string
          deadline: string
          is_program_day: boolean
        }[]
      }
      fn_my_duties: {
        Args: Record<PropertyKey, never>
        Returns: {
          contact: string
          day_count: number
          done_days: number
          due_days: number
          follows_plan: boolean
          last_marked_at: string
          participant_id: string
          program_id: string
          program_name: string
          program_status: Database["public"]["Enums"]["program_status"]
          progress_pct: number
          proposed_track: string
          status: Database["public"]["Enums"]["participant_status"]
          track_name: string
        }[]
      }
      fn_my_eligibility: {
        Args: { p_participant_id: string }
        Returns: {
          decided: boolean
          eligible: boolean
          entry_percentage: number
          exam_id: string
          exam_name: string
          percent: number
          prerequisite_name: string
          prerequisite_passed: boolean
        }[]
      }
      fn_my_exams: {
        Args: { p_participant_id: string }
        Returns: {
          attempts: number
          best_percent: number
          blockers: string[]
          closes_at: string
          entry_percentage: number
          exam_id: string
          exam_type: Database["public"]["Enums"]["exam_type"]
          max_attempts: number
          max_skips: number
          name: string
          open_attempt_id: string
          opens_at: string
          pass_percentage: number
          passed: boolean
          question_count: number
          seconds_per_question: number
          stage: Database["public"]["Enums"]["exam_stage"]
        }[]
      }
      fn_my_final: {
        Args: { p_participant_id: string }
        Returns: {
          absent: boolean
          exam_id: string
          exam_name: string
          location: string
          outcome: string
          percent: number
          place: number
          prize_label: string
          prize_value: string
          published: boolean
          qualified: boolean
          scheduled_at: string
          session_name: string
        }[]
      }
      fn_my_has_password: { Args: Record<PropertyKey, never>; Returns: boolean }
      fn_my_milestones: {
        Args: { p_participant_id: string }
        Returns: {
          at: string
          exam_id: string
          exam_type: Database["public"]["Enums"]["exam_type"]
          location: string
          name: string
          stage: Database["public"]["Enums"]["exam_stage"]
        }[]
      }
      fn_my_notifications: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          created_at: string
          decision: string
          edited_at: string
          id: string
          kind: string
          participant_id: string
          program_name: string
          source: string
          title: string
          track_name: string
          unread: boolean
        }[]
      }
      fn_my_notifications_unseen: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      fn_my_participant: { Args: { p_program_id: string }; Returns: string }
      fn_my_permissions: {
        Args: Record<PropertyKey, never>
        Returns: {
          permission_code: string
          scope_program_id: string
        }[]
      }
      fn_my_plan: {
        Args: { p_participant_id: string }
        Returns: {
          compensated: boolean
          completed_on: string
          credited: boolean
          day_number: number
          expected_date: string
          scheduled_date: string
          stumbled: boolean
          tasks: Json
        }[]
      }
      fn_my_stats: {
        Args: { p_participant_id: string }
        Returns: {
          compensated_days: number
          on_time: number
          reps: number
          streak: number
          stumbled_days: number
        }[]
      }
      fn_my_tracks_for_age: {
        Args: { p_program_id: string }
        Returns: string[]
      }
      fn_my_trial_locked: {
        Args: { p_attempt_id: string }
        Returns: {
          attempt_no: number
          created_at: string
          current_index: number
          current_started_at: string
          deleted_at: string | null
          exam_id: string
          id: string
          participant_id: string
          question_ids: string[]
          skips_used: number
          started_at: string
          submitted_at: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "remote_attempts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_my_voices: {
        Args: Record<PropertyKey, never>
        Returns: {
          body: string
          created_at: string
          id: string
          image_path: string
          kind: string
          replied_at: string
          reply: string
          reply_unseen: boolean
          status: string
          team: string
          title: string
        }[]
      }
      fn_my_voices_unseen: { Args: Record<PropertyKey, never>; Returns: number }
      fn_non_arabic_names: { Args: Record<PropertyKey, never>; Returns: number }
      fn_open_next_day: { Args: { p_participant_id: string }; Returns: Json }
      fn_open_next_day_at: {
        Args: { p_at: string; p_participant_id: string }
        Returns: Json
      }
      fn_oral_question_count: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: number
      }
      fn_override_exam_settings: {
        Args: { p_changes: Json; p_exam_id: string; p_reason: string }
        Returns: undefined
      }
      fn_override_pattern: {
        Args: { p_changes: Json; p_pattern_id: string; p_reason: string }
        Returns: undefined
      }
      fn_participant_duties: {
        Args: { p_participant_id: string }
        Returns: {
          day_number: number
          ord_from: number
          ord_to: number
          plan_id: string
          track_id: string
          units: number
        }[]
      }
      fn_participant_engine: {
        Args: { p_participant_id: string }
        Returns: Record<string, unknown>
      }
      fn_participant_record: {
        Args: { p_participant_id: string }
        Returns: {
          done_days: number
          first_completed_at: string
          is_current: boolean
          last_completed_at: string
          track_id: string
          track_name: string
        }[]
      }
      fn_patterns_locked: { Args: { p_program_id: string }; Returns: boolean }
      fn_pending_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          invited_at: string
        }[]
      }
      fn_plan_credit_through: { Args: { p_plan_id: string }; Returns: number }
      fn_plan_issues: {
        Args: { p_plan_id: string }
        Returns: {
          day_number: number
          message: string
          severity: string
          task_field_id: string
          track_id: string
        }[]
      }
      fn_plan_locked_through: { Args: { p_plan_id: string }; Returns: number }
      fn_plan_program_id: { Args: { p_plan_id: string }; Returns: string }
      fn_plan_snapshot: { Args: { p_plan_id: string }; Returns: Json }
      fn_plan_tracks: { Args: { p_plan_id: string }; Returns: string[] }
      fn_profile_is_complete: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["profiles"]["Row"],
            Database["public"]["Tables"]["profiles"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      fn_program_days_through: {
        Args: {
          p_date: string
          p_program_id: string
          p_start: string
          p_track_id: string
        }
        Returns: number
      }
      fn_program_late: {
        Args: { p_at?: string; p_program_id: string }
        Returns: {
          done_days: number
          due_days: number
          full_name: string
          id: string
          last_done_at: string
          late_days: number
          phone: string
          registration_no: number
          track_id: string
          track_name: string
        }[]
      }
      fn_program_missing: { Args: { p_program_id: string }; Returns: string[] }
      fn_program_participants: {
        Args: { p_limit?: number; p_offset?: number; p_program_id: string }
        Returns: {
          baseline_percentage: number
          compensated_days: number
          credited_days: number
          day_count: number
          done_days: number
          due_days: number
          full_name: string
          id: string
          joined_at: string
          prior_done_days: number
          registration_no: number
          status: Database["public"]["Enums"]["participant_status"]
          stumbled_days: number
          total: number
          track_id: string
        }[]
      }
      fn_program_readiness: {
        Args: { p_program_id: string }
        Returns: {
          content_units: number
          missing: string[]
          participants: number
          public_blocks: number
          published: boolean
          task_fields: number
          tracks: number
          tracks_with_parts: number
          tracks_with_plan: number
        }[]
      }
      fn_programs_publish_state: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_write: boolean
          id: string
          kind: Database["public"]["Enums"]["program_kind"]
          missing: string[]
          name: string
          registration_state: string
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["program_status"]
        }[]
      }
      fn_progress_at: {
        Args: { p_at: string; p_participant_id: string }
        Returns: {
          day_count: number
          done_days: number
          percent: number
          reach_sequence: number
          share_size: number
          units: number
        }[]
      }
      fn_progress_at_unchecked: {
        Args: { p_at: string; p_participant_id: string }
        Returns: {
          day_count: number
          done_days: number
          percent: number
          reach_sequence: number
          share_size: number
          units: number
        }[]
      }
      fn_public_exams: {
        Args: { p_program_id: string }
        Returns: {
          award_percentage: number
          entry_percentage: number
          exam_type: string
          id: string
          max_attempts: number
          name: string
          pass_percentage: number
          prerequisite_name: string
          question_count: number
          seconds_per_question: number
          stage: string
          track_id: string
          track_question_counts: Json
        }[]
      }
      fn_public_track_sections: {
        Args: { p_program_id: string }
        Returns: {
          audio_url: string
          section_name: string
          sort_order: number
          track_id: string
          units: number
        }[]
      }
      fn_public_tracks: {
        Args: { p_program_id: string }
        Returns: {
          capacity: number
          description: string
          id: string
          name: string
          taken: number
          units: number
        }[]
      }
      fn_publish_results: {
        Args: { p_exam_id: string; p_track_id?: string }
        Returns: number
      }
      fn_purge_account: { Args: { p_user_id: string }; Returns: undefined }
      fn_push_claim: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          created_at: string
          decision: string
          deliver: boolean
          id: string
          kind: string
          recipient_id: string
          track_name: string
        }[]
      }
      fn_push_endpoint_allowed: {
        Args: { p_endpoint: string }
        Returns: boolean
      }
      fn_push_is_mine: { Args: { p_endpoint: string }; Returns: boolean }
      fn_push_kick: { Args: Record<PropertyKey, never>; Returns: undefined }
      fn_push_prune: { Args: { p_days?: number }; Returns: number }
      fn_push_report: {
        Args: { p_id: string; p_outcome: string }
        Returns: undefined
      }
      fn_push_requeue: { Args: { p_ids: string[] }; Returns: number }
      fn_push_subscribe: {
        Args: {
          p_auth: string
          p_device: string
          p_endpoint: string
          p_p256dh: string
        }
        Returns: undefined
      }
      fn_push_sweep: { Args: Record<PropertyKey, never>; Returns: undefined }
      fn_push_targets: {
        Args: { p_users: string[] }
        Returns: {
          auth: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }[]
      }
      fn_push_unsubscribe: { Args: { p_endpoint: string }; Returns: number }
      fn_push_unsubscribe_all: {
        Args: { p_keep_endpoint?: string }
        Returns: undefined
      }
      fn_question_hadiths: {
        Args: {
          p_opening_deduction: number
          p_opening_words: string
          p_text: string
        }
        Returns: number
      }
      fn_question_points: {
        Args: {
          p_deductions: number
          p_forgotten: number
          p_hadiths: number
          p_opened: number
          p_opening_deduction: number
          p_score: number
        }
        Returns: number
      }
      fn_question_text: {
        Args: { p_attempt_id: string; p_question_id: string }
        Returns: string
      }
      fn_quick_setup: {
        Args: {
          p_day_count: number
          p_fields: Json
          p_lines: string[]
          p_program_id: string
        }
        Returns: Json
      }
      fn_rate_limit: {
        Args: { p_bucket: string; p_setting_prefix: string }
        Returns: boolean
      }
      fn_rate_limit_clear: { Args: { p_bucket: string }; Returns: undefined }
      fn_recital_insert: {
        Args: { p_booking_id: string; p_from_day: number; p_to_day: number }
        Returns: string
      }
      fn_recital_material: { Args: { p_slot_id: string }; Returns: Json }
      fn_recital_signature: {
        Args: {
          p_from_day: number
          p_participant_id: string
          p_plan_id: string
          p_to_day: number
        }
        Returns: string
      }
      fn_recital_window: {
        Args: { p_slot_id: string }
        Returns: Record<string, unknown>
      }
      fn_reciter_roster: {
        Args: { p_slot_id: string }
        Returns: {
          booked_track_id: string
          booking_id: string
          executor: number
          from_sequence: number
          full_name: string
          mine: boolean
          queue: number
          registration_no: number
          to_sequence: number
          track_name: string
          unit_count: number
        }[]
      }
      fn_reciter_slots: {
        Args: Record<PropertyKey, never>
        Returns: {
          booked: number
          closes_at: string
          duration_minutes: number
          executor_no: number
          opens_at: string
          place: string
          reception: Database["public"]["Enums"]["booking_reception"]
          recited: number
          slot_id: string
          starts_at: string
          type_name: string
        }[]
      }
      fn_record_recital: {
        Args: { p_booking_id: string; p_from_day: number; p_to_day: number }
        Returns: string
      }
      fn_record_tiebreak: {
        Args: {
          p_exam_id: string
          p_ordered: string[]
          p_percent: number
          p_raw?: string
          p_reason: string
          p_track_id: string
        }
        Returns: string
      }
      fn_redraw_oral: {
        Args: { p_participant_id: string; p_session_id: string }
        Returns: undefined
      }
      fn_register: {
        Args: { p_answers?: Json; p_program_id: string; p_track_id: string }
        Returns: string
      }
      fn_registration_blockers: {
        Args: { p_program_id: string }
        Returns: string[]
      }
      fn_registration_needs: {
        Args: { p_program_id: string }
        Returns: {
          code: string
          message: string
        }[]
      }
      fn_registration_state: { Args: { p_program_id: string }; Returns: string }
      fn_remind_trial: { Args: { p_exam_id: string }; Returns: number }
      fn_remove_custom_plan: { Args: { p_plan_id: string }; Returns: undefined }
      fn_reopen_evaluation: {
        Args: {
          p_judge_id: string
          p_participant_id: string
          p_reason: string
          p_session_id: string
        }
        Returns: undefined
      }
      fn_replace_oral_question: {
        Args: {
          p_participant_id: string
          p_question_id: string
          p_session_id: string
        }
        Returns: undefined
      }
      fn_reply_voice: {
        Args: { p_close?: boolean; p_id: string; p_reply: string }
        Returns: undefined
      }
      fn_restore_plan_version: {
        Args: { p_version_id: string }
        Returns: number
      }
      fn_results_lock_key: {
        Args: { p_exam_id: string; p_track_id: string }
        Returns: number
      }
      fn_results_locked: {
        Args: { p_exam_id: string; p_participant_id: string }
        Returns: boolean
      }
      fn_results_overview: {
        Args: { p_exam_id: string }
        Returns: {
          absent: number
          approved_at: string
          changed_prizes: boolean
          pending: number
          places: number
          prizes_problem: string
          published_at: string
          qualified: number
          scored: number
          ties: number
          track_id: string
          track_name: string
          unassigned: number
        }[]
      }
      fn_role_is_system: { Args: { p_role_id: string }; Returns: boolean }
      fn_save_booking_slot: {
        Args: {
          p_capacity: number
          p_duration_minutes: number
          p_executors: number
          p_id: string
          p_place: string
          p_starts_at: string
          p_type_id: string
        }
        Returns: string
      }
      fn_save_booking_type: {
        Args: {
          p_cutoff_hours: number
          p_description: string
          p_executors: number
          p_id: string
          p_mode: Database["public"]["Enums"]["booking_mode"]
          p_name: string
          p_program_id: string
          p_quota: number
          p_range_enabled: boolean
          p_range_max_units: number
          p_reception?: Database["public"]["Enums"]["booking_reception"]
          p_recital_edit_hours?: number
          p_recital_enabled?: boolean
          p_track_ids: string[]
          p_visible: boolean
        }
        Returns: string
      }
      fn_save_plan: {
        Args: {
          p_base_version?: number
          p_note?: string
          p_payload: Json
          p_plan_id: string
        }
        Returns: number
      }
      fn_save_question: {
        Args: { p_program_id: string; p_q: Json; p_question_id: string }
        Returns: string
      }
      fn_seal_exam: { Args: { p_exam_id: string }; Returns: number }
      fn_seal_expired_attempts: { Args: { p_exam_id: string }; Returns: number }
      fn_session_evaluations: {
        Args: { p_session_id: string }
        Returns: {
          approved: boolean
          evaluated: number
          judge_id: string
          judge_name: string
          participant_id: string
          retroactive: boolean
          score: number
          total: number
        }[]
      }
      fn_session_judge_count: {
        Args: { p_session_id: string }
        Returns: number
      }
      fn_session_program: { Args: { p_session_id: string }; Returns: string }
      fn_set_booking_type_exam: {
        Args: { p_exam_id: string; p_type_id: string }
        Returns: undefined
      }
      fn_set_engine_setting: {
        Args: {
          p_key: string
          p_program_id: string
          p_track_id: string
          p_value: Json
        }
        Returns: undefined
      }
      fn_set_group_link: {
        Args: {
          p_image_path: string
          p_link: string
          p_name: string
          p_program_id: string
        }
        Returns: undefined
      }
      fn_set_material_sections: {
        Args: { p_expected?: string[]; p_program_id: string; p_sections: Json }
        Returns: undefined
      }
      fn_set_qualification: {
        Args: {
          p_exam_id: string
          p_participant_id: string
          p_qualified: boolean
          p_reason: string
        }
        Returns: undefined
      }
      fn_set_session_judge: {
        Args: {
          p_assign: boolean
          p_reason?: string
          p_session_id: string
          p_user_id: string
        }
        Returns: undefined
      }
      fn_set_slot_reciter: {
        Args: { p_executor_no: number; p_slot_id: string; p_user_id: string }
        Returns: undefined
      }
      fn_set_unit_labels: {
        Args: { p_labels: string[]; p_program_id: string; p_start: number }
        Returns: number
      }
      fn_set_unit_texts: {
        Args: { p_program_id: string; p_rows: Json; p_set_label?: boolean }
        Returns: number
      }
      fn_set_voice_status: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      fn_settle_commitment_at: {
        Args: { p_participant_id: string; p_until: string }
        Returns: number
      }
      fn_settle_scope: {
        Args: { p_program_id: string; p_track_id: string }
        Returns: number
      }
      fn_skip_question: {
        Args: { p_attempt_id: string; p_question_id: string }
        Returns: Json
      }
      fn_slot_queue: {
        Args: { p_slot_id: string }
        Returns: {
          booking_id: string
          executor: number
          participant_id: string
          queue: number
        }[]
      }
      fn_slot_recitals: {
        Args: { p_slot_id: string }
        Returns: {
          booking_id: string
          from_day: number
          plan_changed: boolean
          recital_id: string
          recorded_at: string
          recorded_by: string
          recorder_name: string
          to_day: number
          units: number
        }[]
      }
      fn_slot_reciter_no: { Args: { p_slot_id: string }; Returns: number }
      fn_slot_roster: {
        Args: { p_slot_id: string }
        Returns: {
          booked_at: string
          booked_track_id: string
          booking_id: string
          executor: number
          from_sequence: number
          full_name: string
          participant_id: string
          queue: number
          registration_no: number
          to_sequence: number
          track_changed: boolean
          track_name: string
          unit_count: number
        }[]
      }
      fn_standings_unchecked: {
        Args: { p_exam_id: string; p_track_id: string }
        Returns: {
          approved: number
          assigned: boolean
          base_rank: number
          candidate: boolean
          full_name: string
          needs_tiebreak: boolean
          outcome: string
          participant_id: string
          percent: number
          place: number
          prize_label: string
          prize_value: string
          registration_no: number
          session_name: string
          tie_size: number
          tiebreak_id: string
        }[]
      }
      fn_start_attempt: { Args: { p_exam_id: string }; Returns: string }
      fn_storage_purge_done: {
        Args: { p_bucket: string; p_paths: string[] }
        Returns: undefined
      }
      fn_storage_purge_pending: {
        Args: Record<PropertyKey, never>
        Returns: {
          bucket: string
          path: string
        }[]
      }
      fn_submit_attempt: { Args: { p_attempt_id: string }; Returns: Json }
      fn_submit_voice: {
        Args: {
          p_body: string
          p_context?: Json
          p_kind: string
          p_participant_id?: string
          p_title: string
        }
        Returns: string
      }
      fn_temp_password_allowed: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      fn_temp_password_issue: {
        Args: { p_expires_at: string; p_user_id: string }
        Returns: string
      }
      fn_temp_password_target: {
        Args: { p_user_id: string }
        Returns: {
          account_state: string
          email: string
          full_name: string
          guardian_phone: string
          has_google: boolean
          has_password: boolean
          is_staff: boolean
          phone: string
        }[]
      }
      fn_temp_password_void_expired: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      fn_track_change_carry_preview: {
        Args: { p_request_id: string }
        Returns: {
          carry: boolean
          credited_days: number
          credited_units: number
          day_count: number
        }[]
      }
      fn_track_has_plan: { Args: { p_track_id: string }; Returns: boolean }
      fn_track_ordinal_of: {
        Args: { p_sequence: number; p_track_id: string }
        Returns: number
      }
      fn_track_ordinal_span: {
        Args: { p_from: number; p_to: number; p_track_id: string }
        Returns: {
          from_sequence: number
          part_order: number
          to_sequence: number
        }[]
      }
      fn_track_plan: { Args: { p_track_id: string }; Returns: string }
      fn_track_prizes: {
        Args: { p_exam_id: string; p_track_id: string }
        Returns: {
          block_id: string
          places: Json
          problem: string
        }[]
      }
      fn_track_program_id: { Args: { p_track_id: string }; Returns: string }
      fn_track_standings: {
        Args: { p_exam_id: string; p_track_id: string }
        Returns: {
          approved: number
          assigned: boolean
          base_rank: number
          candidate: boolean
          full_name: string
          needs_tiebreak: boolean
          outcome: string
          participant_id: string
          percent: number
          place: number
          prize_label: string
          prize_value: string
          registration_no: number
          session_name: string
          tie_size: number
          tiebreak_id: string
        }[]
      }
      fn_track_unit_at: {
        Args: { p_ordinal: number; p_track_id: string }
        Returns: number
      }
      fn_track_unit_count: { Args: { p_track_id: string }; Returns: number }
      fn_track_usage: {
        Args: { p_program_id: string }
        Returns: {
          live_participants: number
          plans: number
          track_id: string
        }[]
      }
      fn_trial_finish: { Args: { p_attempt_id: string }; Returns: Json }
      fn_trial_mark: {
        Args: {
          p_attempt_id: string
          p_criterion_ids: string[]
          p_opened: number[]
          p_question_id: string
        }
        Returns: Json
      }
      fn_trial_reminder_days: { Args: never; Returns: number }
      fn_trial_result: { Args: { p_attempt_id: string }; Returns: Json }
      fn_trial_state: {
        Args: { p_attempt_id: string; p_index?: number }
        Returns: Json
      }
      fn_trial_stats: { Args: { p_exam_id: string }; Returns: Json }
      fn_undo_mark: {
        Args: { p_day: number; p_field_id: string; p_participant_id: string }
        Returns: Json
      }
      fn_undo_mark_at: {
        Args: {
          p_at: string
          p_day: number
          p_field_id: string
          p_participant_id: string
        }
        Returns: Json
      }
      fn_undo_recital: { Args: { p_recital_id: string }; Returns: undefined }
      fn_unpublish_results: {
        Args: { p_exam_id: string; p_reason: string; p_track_id: string }
        Returns: undefined
      }
      fn_voice_detail: {
        Args: { p_id: string }
        Returns: {
          body: string
          closed_at: string
          context: Json
          created_at: string
          id: string
          image_path: string
          kind: string
          program_id: string
          program_name: string
          registration_no: number
          registration_prefix: string
          replied_at: string
          replied_by_label: string
          reply: string
          reply_seen: boolean
          sender_name: string
          sender_phone: string
          status: string
          title: string
          track_name: string
        }[]
      }
      fn_voice_guard: {
        Args: { p_id: string }
        Returns: {
          body: string
          closed_at: string | null
          context: NonNullable<Json>
          created_at: string
          deleted_at: string | null
          id: string
          image_bytes: number | null
          image_path: string | null
          kind: string
          participant_id: string | null
          program_id: string | null
          replied_at: string | null
          replied_by: string | null
          replied_by_label: string | null
          reply: string | null
          reply_seen_at: string | null
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "voices"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      fn_withdraw_participation: {
        Args: { p_participant_id: string }
        Returns: undefined
      }
      fn_withdraw_track_results: {
        Args: { p_exam_id: string; p_reason: string; p_track_id: string }
        Returns: undefined
      }
      fn_write_audit: {
        Args: {
          p_action: string
          p_after?: Json
          p_before?: Json
          p_entity_id?: string
          p_entity_table: string
        }
        Returns: string
      }
    }
    Enums: {
      admission_kind: "text" | "choice" | "consent" | "list"
      block_type:
        | "header"
        | "free_text"
        | "image"
        | "tracks"
        | "faq"
        | "registration"
        | "hero"
        | "countdown"
        | "stats"
        | "timeline"
        | "prizes"
        | "terms"
        | "cta"
      booking_mode: "in_person" | "remote"
      booking_reception: "queued" | "first_come"
      change_direction: "up" | "down"
      commitment_status: "completed" | "exempt" | "stumbled"
      exam_stage: "interim" | "final"
      exam_type: "remote" | "oral" | "trial"
      field_kind: "ranged" | "counted" | "explicit"
      gender: "male" | "female"
      notification_status: "pending" | "sent" | "failed" | "read"
      participant_status:
        | "registered"
        | "memorizing"
        | "qualified"
        | "not_qualified"
        | "passed"
        | "not_passed"
      program_kind: "competition" | "weekly_followup" | "remote_memorization"
      program_status: "draft" | "published" | "closed"
      progress_measure: "units" | "days"
      publish_status: "draft" | "published"
      question_difficulty: "easy" | "medium" | "hard"
      question_type: "single" | "multiple" | "true_false" | "open"
      question_usage: "remote" | "oral" | "both"
      request_status: "pending" | "approved" | "rejected"
      session_status: "scheduled" | "in_progress" | "closed"
      unit_text_display: "shown" | "on_demand" | "hidden"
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
      admission_kind: ["text", "choice", "consent", "list"],
      block_type: [
        "header",
        "free_text",
        "image",
        "tracks",
        "faq",
        "registration",
        "hero",
        "countdown",
        "stats",
        "timeline",
        "prizes",
        "terms",
        "cta",
      ],
      booking_mode: ["in_person", "remote"],
      booking_reception: ["queued", "first_come"],
      change_direction: ["up", "down"],
      commitment_status: ["completed", "exempt", "stumbled"],
      exam_stage: ["interim", "final"],
      exam_type: ["remote", "oral", "trial"],
      field_kind: ["ranged", "counted", "explicit"],
      gender: ["male", "female"],
      notification_status: ["pending", "sent", "failed", "read"],
      participant_status: [
        "registered",
        "memorizing",
        "qualified",
        "not_qualified",
        "passed",
        "not_passed",
      ],
      program_kind: ["competition", "weekly_followup", "remote_memorization"],
      program_status: ["draft", "published", "closed"],
      progress_measure: ["units", "days"],
      publish_status: ["draft", "published"],
      question_difficulty: ["easy", "medium", "hard"],
      question_type: ["single", "multiple", "true_false", "open"],
      question_usage: ["remote", "oral", "both"],
      request_status: ["pending", "approved", "rejected"],
      session_status: ["scheduled", "in_progress", "closed"],
      unit_text_display: ["shown", "on_demand", "hidden"],
    },
  },
} as const
