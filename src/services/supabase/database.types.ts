
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "account_import_batches": {
                  Row: {
                    "completed_at": string | null,"id": string,"schema_version": number,"source_fingerprint": string,"source_kind": string,"started_at": string,"status": string,"summary": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"id"?: string,"schema_version": number,"source_fingerprint": string,"source_kind": string,"started_at"?: string,"status": string,"summary"?: NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"id"?: string,"schema_version"?: number,"source_fingerprint"?: string,"source_kind"?: string,"started_at"?: string,"status"?: string,"summary"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"account_import_items": {
                  Row: {
                    "batch_id": string,"created_at": string,"domain": string,"id": string,"outcome": string,"payload": NonNullable<Json>,"reason_code": string | null,"source_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"domain": string,"id"?: string,"outcome": string,"payload"?: NonNullable<Json>,"reason_code"?: string | null,"source_key": string,"user_id": string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"domain"?: string,"id"?: string,"outcome"?: string,"payload"?: NonNullable<Json>,"reason_code"?: string | null,"source_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "account_import_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "account_import_batches"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_usage_events": {
                  Row: {
                    "created_at": string,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coin_ledger": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"idempotency_key": string,"metadata": NonNullable<Json>,"reason": string,"source_id": string,"source_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"idempotency_key": string,"metadata"?: NonNullable<Json>,"reason": string,"source_id": string,"source_type": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"metadata"?: NonNullable<Json>,"reason"?: string,"source_id"?: string,"source_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_task_progress": {
                  Row: {
                    "claimed_at": string | null,"completed_at": string | null,"progress_value": number,"status": string,"task_date": string,"task_id": string,"time_zone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"completed_at"?: string | null,"progress_value"?: number,"status": string,"task_date": string,"task_id": string,"time_zone": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "claimed_at"?: string | null,"completed_at"?: string | null,"progress_value"?: number,"status"?: string,"task_date"?: string,"task_id"?: string,"time_zone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"learning_session_events": {
                  Row: {
                    "created_at": string,"event_index": number,"event_key": string,"event_type": string,"id": string,"session_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_index": number,"event_key": string,"event_type": string,"id"?: string,"session_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_index"?: number,"event_key"?: string,"event_type"?: string,"id"?: string,"session_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "learning_session_events_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "learning_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"learning_sessions": {
                  Row: {
                    "active_seconds": number,"context_id": string,"context_type": string,"created_at": string,"ended_at": string | null,"id": string,"last_heartbeat_at": string,"started_at": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_seconds"?: number,"context_id": string,"context_type": string,"created_at"?: string,"ended_at"?: string | null,"id": string,"last_heartbeat_at"?: string,"started_at"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "active_seconds"?: number,"context_id"?: string,"context_type"?: string,"created_at"?: string,"ended_at"?: string | null,"id"?: string,"last_heartbeat_at"?: string,"started_at"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_attempts": {
                  Row: {
                    "attempt_no": number,"client_operation_id": string,"content_revision": string,"correct_count": number,"created_at": string,"duration_seconds": number | null,"finished_at": string,"id": string,"lesson_id": string,"question_count": number,"request_fingerprint": string,"score": number,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt_no": number,"client_operation_id": string,"content_revision": string,"correct_count"?: number,"created_at"?: string,"duration_seconds"?: number | null,"finished_at": string,"id"?: string,"lesson_id": string,"question_count"?: number,"request_fingerprint"?: string,"score": number,"started_at": string,"user_id": string
                  }
                  Update: {
                    "attempt_no"?: number,"client_operation_id"?: string,"content_revision"?: string,"correct_count"?: number,"created_at"?: string,"duration_seconds"?: number | null,"finished_at"?: string,"id"?: string,"lesson_id"?: string,"question_count"?: number,"request_fingerprint"?: string,"score"?: number,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_node_progress": {
                  Row: {
                    "best_score": number | null,"completed_at": string | null,"content_revision": string,"node_id": string,"stars": number,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_score"?: number | null,"completed_at"?: string | null,"content_revision": string,"node_id": string,"stars"?: number,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "best_score"?: number | null,"completed_at"?: string | null,"content_revision"?: string,"node_id"?: string,"stars"?: number,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string,"lesson_id": string,"percentage": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"lesson_id": string,"percentage"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string,"lesson_id"?: string,"percentage"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reward_claims": {
                  Row: {
                    "claim_period": string | null,"claimed_at": string,"id": string,"idempotency_key": string,"metadata": NonNullable<Json>,"reward_id": string,"reward_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_period"?: string | null,"claimed_at"?: string,"id"?: string,"idempotency_key": string,"metadata"?: NonNullable<Json>,"reward_id": string,"reward_type": string,"user_id": string
                  }
                  Update: {
                    "claim_period"?: string | null,"claimed_at"?: string,"id"?: string,"idempotency_key"?: string,"metadata"?: NonNullable<Json>,"reward_id"?: string,"reward_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"roleplay_turn_evidence": {
                  Row: {
                    "created_at": string,"dialogue_id": string,"id": string,"matched": boolean,"session_id": string,"turn_index": number,"used_hint": boolean,"user_id": string,"word_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"dialogue_id": string,"id"?: string,"matched": boolean,"session_id": string,"turn_index": number,"used_hint": boolean,"user_id": string,"word_count": number
                  }
                  Update: {
                    "created_at"?: string,"dialogue_id"?: string,"id"?: string,"matched"?: boolean,"session_id"?: string,"turn_index"?: number,"used_hint"?: boolean,"user_id"?: string,"word_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "roleplay_turn_evidence_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "learning_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"roleplay_turn_hints": {
                  Row: {
                    "dialogue_id": string,"requested_at": string,"session_id": string,"turn_index": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dialogue_id": string,"requested_at"?: string,"session_id": string,"turn_index": number,"user_id": string
                  }
                  Update: {
                    "dialogue_id"?: string,"requested_at"?: string,"session_id"?: string,"turn_index"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "roleplay_turn_hints_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "learning_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"user_achievements": {
                  Row: {
                    "achievement_id": string,"achievement_revision": string,"metadata": NonNullable<Json>,"unlocked_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_id": string,"achievement_revision": string,"metadata"?: NonNullable<Json>,"unlocked_at"?: string,"user_id": string
                  }
                  Update: {
                    "achievement_id"?: string,"achievement_revision"?: string,"metadata"?: NonNullable<Json>,"unlocked_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_activity_days": {
                  Row: {
                    "active_seconds": number,"activity_count": number,"local_date": string,"time_zone": string,"updated_at": string,"user_id": string,"xp_earned": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active_seconds"?: number,"activity_count"?: number,"local_date": string,"time_zone": string,"updated_at"?: string,"user_id": string,"xp_earned"?: number
                  }
                  Update: {
                    "active_seconds"?: number,"activity_count"?: number,"local_date"?: string,"time_zone"?: string,"updated_at"?: string,"user_id"?: string,"xp_earned"?: number
                  }
                  Relationships: [
                    
                  ]
                },"user_content_favorites": {
                  Row: {
                    "content_id": string,"content_revision": string,"content_type": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_id": string,"content_revision": string,"content_type": string,"created_at"?: string,"user_id": string
                  }
                  Update: {
                    "content_id"?: string,"content_revision"?: string,"content_type"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_custom_vocabulary": {
                  Row: {
                    "created_at": string,"emoji": string | null,"english": string,"ipa": string | null,"translation": string,"user_id": string,"word_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"emoji"?: string | null,"english": string,"ipa"?: string | null,"translation": string,"user_id": string,"word_key": string
                  }
                  Update: {
                    "created_at"?: string,"emoji"?: string | null,"english"?: string,"ipa"?: string | null,"translation"?: string,"user_id"?: string,"word_key"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_daily_roleplay_bonus_claims": {
                  Row: {
                    "claimed_at": string,"local_date": string,"time_zone": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string,"local_date": string,"time_zone": string,"user_id": string
                  }
                  Update: {
                    "claimed_at"?: string,"local_date"?: string,"time_zone"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_dialogue_progress": {
                  Row: {
                    "best_score": number | null,"completed_at": string | null,"completion_count": number,"content_revision": string,"dialogue_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_score"?: number | null,"completed_at"?: string | null,"completion_count"?: number,"content_revision": string,"dialogue_id": string,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "best_score"?: number | null,"completed_at"?: string | null,"completion_count"?: number,"content_revision"?: string,"dialogue_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_entitlements": {
                  Row: {
                    "created_at": string,"entitlement_key": string,"id": string,"provider_reference": string | null,"source": string,"status": string,"updated_at": string,"user_id": string,"valid_from": string,"valid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"entitlement_key": string,"id"?: string,"provider_reference"?: string | null,"source": string,"status": string,"updated_at"?: string,"user_id": string,"valid_from": string,"valid_until"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"entitlement_key"?: string,"id"?: string,"provider_reference"?: string | null,"source"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"valid_from"?: string,"valid_until"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_inventory": {
                  Row: {
                    "item_id": string,"quantity": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item_id": string,"quantity"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "item_id"?: string,"quantity"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_operation_receipts": {
                  Row: {
                    "created_at": string,"operation_id": string,"operation_type": string,"result": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"operation_id": string,"operation_type": string,"result": NonNullable<Json>,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"operation_id"?: string,"operation_type"?: string,"result"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_preferences": {
                  Row: {
                    "preferences": NonNullable<Json>,"time_zone": string,"ui_locale": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "preferences"?: NonNullable<Json>,"time_zone"?: string,"ui_locale"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "preferences"?: NonNullable<Json>,"time_zone"?: string,"ui_locale"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_story_progress": {
                  Row: {
                    "completed_at": string | null,"content_revision": string,"last_position": number,"status": string,"story_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"content_revision": string,"last_position"?: number,"status": string,"story_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"content_revision"?: string,"last_position"?: number,"status"?: string,"story_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_streak_state": {
                  Row: {
                    "current_streak": number,"last_active_date": string | null,"longest_streak": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "current_streak"?: number,"last_active_date"?: string | null,"longest_streak"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "current_streak"?: number,"last_active_date"?: string | null,"longest_streak"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_unlocks": {
                  Row: {
                    "source_claim_id": string | null,"unlock_id": string,"unlock_type": string,"unlocked_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "source_claim_id"?: string | null,"unlock_id": string,"unlock_type": string,"unlocked_at"?: string,"user_id": string
                  }
                  Update: {
                    "source_claim_id"?: string | null,"unlock_id"?: string,"unlock_type"?: string,"unlocked_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_unlocks_source_claim_id_fkey"
      columns: ["source_claim_id"]
isOneToOne: false
      referencedRelation: "reward_claims"
      referencedColumns: ["id"]
    }
                  ]
                },"v51_training_challenge_attempts": {
                  Row: {
                    "challenge_type": string,"completed_at": string | null,"expires_at": string,"id": string,"operation_id": string,"question_set": NonNullable<Json>,"result": Json | null,"score": number | null,"started_at": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_type": string,"completed_at"?: string | null,"expires_at": string,"id": string,"operation_id": string,"question_set": NonNullable<Json>,"result"?: Json | null,"score"?: number | null,"started_at"?: string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "challenge_type"?: string,"completed_at"?: string | null,"expires_at"?: string,"id"?: string,"operation_id"?: string,"question_set"?: NonNullable<Json>,"result"?: Json | null,"score"?: number | null,"started_at"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vocabulary_favorites": {
                  Row: {
                    "created_at": string,"user_id": string,"word_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string,"word_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string,"word_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vocabulary_learning_state": {
                  Row: {
                    "content_revision": string,"correct_count": number,"first_seen_at": string | null,"incorrect_count": number,"last_seen_at": string | null,"status": string,"updated_at": string,"user_id": string,"word_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_revision": string,"correct_count"?: number,"first_seen_at"?: string | null,"incorrect_count"?: number,"last_seen_at"?: string | null,"status": string,"updated_at"?: string,"user_id": string,"word_id": string
                  }
                  Update: {
                    "content_revision"?: string,"correct_count"?: number,"first_seen_at"?: string | null,"incorrect_count"?: number,"last_seen_at"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string,"word_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vocabulary_review_events": {
                  Row: {
                    "algorithm_version": string,"client_operation_id": string,"content_revision": string,"created_at": string,"grade": number,"id": string,"reviewed_at": string,"user_id": string,"word_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "algorithm_version": string,"client_operation_id": string,"content_revision": string,"created_at"?: string,"grade": number,"id"?: string,"reviewed_at": string,"user_id": string,"word_id": string
                  }
                  Update: {
                    "algorithm_version"?: string,"client_operation_id"?: string,"content_revision"?: string,"created_at"?: string,"grade"?: number,"id"?: string,"reviewed_at"?: string,"user_id"?: string,"word_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"vocabulary_review_state": {
                  Row: {
                    "algorithm_version": string,"content_revision": string,"ease_factor": number | null,"interval_days": number,"lapse_count": number,"last_reviewed_at": string | null,"learning_active": boolean,"learning_step": number,"learning_step_minutes": number,"next_review_at": string,"previous_interval_days": number,"repetitions": number,"updated_at": string,"user_id": string,"word_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "algorithm_version": string,"content_revision": string,"ease_factor"?: number | null,"interval_days"?: number,"lapse_count"?: number,"last_reviewed_at"?: string | null,"learning_active"?: boolean,"learning_step"?: number,"learning_step_minutes"?: number,"next_review_at": string,"previous_interval_days"?: number,"repetitions"?: number,"updated_at"?: string,"user_id": string,"word_id": string
                  }
                  Update: {
                    "algorithm_version"?: string,"content_revision"?: string,"ease_factor"?: number | null,"interval_days"?: number,"lapse_count"?: number,"last_reviewed_at"?: string | null,"learning_active"?: boolean,"learning_step"?: number,"learning_step_minutes"?: number,"next_review_at"?: string,"previous_interval_days"?: number,"repetitions"?: number,"updated_at"?: string,"user_id"?: string,"word_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"xp_ledger": {
                  Row: {
                    "amount": number,"created_at": string,"id": string,"idempotency_key": string,"metadata": NonNullable<Json>,"reason": string,"source_id": string,"source_type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"id"?: string,"idempotency_key": string,"metadata"?: NonNullable<Json>,"reason": string,"source_id": string,"source_type": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"metadata"?: NonNullable<Json>,"reason"?: string,"source_id"?: string,"source_type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "apply_economy_reward":
{ Args: { "p_claim_period": string,"p_coin_delta": number,"p_idempotency_key": string,"p_inventory_delta": Json,"p_reason": string,"p_reward_id": string,"p_reward_type": string,"p_source_id": string,"p_source_type": string,"p_user_id": string,"p_xp_delta": number }; Returns: Json
                           },
"apply_vocabulary_review":
{ Args: { "p_client_operation_id": string,"p_content_revision": string,"p_grade": number,"p_word_id": string }; Returns: Json
                           },
"claim_v51_daily_task":
{ Args: { "p_operation_id": string,"p_task_id": string,"p_user_id": string }; Returns: Json
                           },
"claim_v51_mystery_chest":
{ Args: { "p_operation_id": string,"p_user_id": string }; Returns: Json
                           },
"consume_ai_request":
{ Args: { "p_daily_limit"?: number,"p_user_id": string }; Returns: boolean
                           },
"create_v51_custom_vocabulary_word":
{ Args: { "p_emoji"?: string,"p_ipa"?: string,"p_operation_id": string,"p_translation": string,"p_user_id": string,"p_word": string }; Returns: Json
                           },
"delete_user_custom_vocabulary":
{ Args: { "p_word_key": string }; Returns: boolean
                           },
"end_learning_session":
{ Args: { "p_session_id": string,"p_user_id": string }; Returns: Json
                           },
"grant_v51_content_completion_reward":
{ Args: { "p_content_id": string,"p_context_type": string,"p_expected_turn_count"?: number,"p_operation_id": string,"p_session_id": string,"p_user_id": string }; Returns: Json
                           },
"grant_v51_lesson_completion_reward":
{ Args: { "p_best_combo": number,"p_combo_bonus": number,"p_correct_count": number,"p_lesson_id": string,"p_operation_id": string,"p_question_count": number,"p_user_id": string }; Returns: Json
                           },
"heartbeat_learning_session":
{ Args: { "p_session_id": string,"p_user_id": string }; Returns: Json
                           },
"import_guest_snapshot":
{ Args: { "p_finalize"?: boolean,"p_items": Json,"p_schema_version": number,"p_source_fingerprint": string }; Returns: Json
                           },
"record_learning_activity":
{ Args: { "p_active_seconds"?: number,"p_activity_type": string,"p_operation_id": string,"p_source_id": string,"p_user_id": string,"p_xp_earned"?: number }; Returns: Json
                           },
"record_learning_session_event":
{ Args: { "p_event_index": number,"p_event_key": string,"p_event_type": string,"p_session_id": string,"p_user_id": string }; Returns: Json
                           },
"record_v51_roleplay_hint":
{ Args: { "p_dialogue_id": string,"p_session_id": string,"p_turn_index": number,"p_user_id": string }; Returns: Json
                           },
"record_v51_roleplay_turn_evidence":
{ Args: { "p_dialogue_id": string,"p_matched": boolean,"p_session_id": string,"p_turn_index": number,"p_user_id": string,"p_word_count": number }; Returns: Json
                           },
"record_v51_speed_challenge_result":
{ Args: { "p_challenge_id": string,"p_score": number,"p_user_id": string }; Returns: Json
                           },
"set_user_content_favorite":
{ Args: { "p_content_id": string,"p_content_revision": string,"p_content_type": string,"p_is_favorite": boolean }; Returns: boolean
                           },
"start_learning_session":
{ Args: { "p_context_id": string,"p_context_type": string,"p_session_id": string,"p_user_id": string }; Returns: Json
                           },
"upsert_user_custom_vocabulary":
{ Args: { "p_emoji"?: string,"p_english": string,"p_ipa"?: string,"p_translation": string,"p_word_key": string }; Returns: Json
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
