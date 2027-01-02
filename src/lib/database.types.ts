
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
            "agreement_links": {
                  Row: {
                    "agreement_id": string,"company_id": string,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"method": string,"revoked_at": string | null,"template_url": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreement_id": string,"company_id": string,"created_at"?: string,"created_by"?: string | null,"expires_at": string,"id"?: string,"method": string,"revoked_at"?: string | null,"template_url": string,"token_hash": string
                  }
                  Update: {
                    "agreement_id"?: string,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"method"?: string,"revoked_at"?: string | null,"template_url"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreement_links_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "agreements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreement_links_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"agreement_templates": {
                  Row: {
                    "company_id": string,"created_at": string,"created_by": string | null,"fields": NonNullable<Json>,"file_sha256": string,"id": string,"kind": string,"name": string,"pages": NonNullable<Json>,"retired_at": string | null,"storage_path": string,"updated_at": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"created_by"?: string | null,"fields"?: NonNullable<Json>,"file_sha256": string,"id"?: string,"kind"?: string,"name": string,"pages": NonNullable<Json>,"retired_at"?: string | null,"storage_path": string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"created_by"?: string | null,"fields"?: NonNullable<Json>,"file_sha256"?: string,"id"?: string,"kind"?: string,"name"?: string,"pages"?: NonNullable<Json>,"retired_at"?: string | null,"storage_path"?: string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreement_templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"agreements": {
                  Row: {
                    "cancelled_at": string | null,"company_id": string,"created_at": string,"created_by": string | null,"decline_reason": string | null,"declined_at": string | null,"effective_date": string,"file_path": string | null,"file_sha256": string | null,"id": string,"kind": string,"owner_device": string | null,"owner_ip": string | null,"owner_signature": string | null,"owner_signed_at": string | null,"owner_signed_name": string | null,"owner_title": string | null,"owner_user_id": string | null,"rate_bp": number | null,"rep_device": string | null,"rep_email": string | null,"rep_ip": string | null,"rep_method": string | null,"rep_name": string | null,"rep_signature": string | null,"rep_signed_at": string | null,"rep_signed_name": string | null,"source": string,"status": string,"template_id": string | null,"template_sha256": string | null,"tier_id": string | null,"tier_name": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"decline_reason"?: string | null,"declined_at"?: string | null,"effective_date": string,"file_path"?: string | null,"file_sha256"?: string | null,"id"?: string,"kind"?: string,"owner_device"?: string | null,"owner_ip"?: string | null,"owner_signature"?: string | null,"owner_signed_at"?: string | null,"owner_signed_name"?: string | null,"owner_title"?: string | null,"owner_user_id"?: string | null,"rate_bp"?: number | null,"rep_device"?: string | null,"rep_email"?: string | null,"rep_ip"?: string | null,"rep_method"?: string | null,"rep_name"?: string | null,"rep_signature"?: string | null,"rep_signed_at"?: string | null,"rep_signed_name"?: string | null,"source"?: string,"status": string,"template_id"?: string | null,"template_sha256"?: string | null,"tier_id"?: string | null,"tier_name"?: string | null,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"decline_reason"?: string | null,"declined_at"?: string | null,"effective_date"?: string,"file_path"?: string | null,"file_sha256"?: string | null,"id"?: string,"kind"?: string,"owner_device"?: string | null,"owner_ip"?: string | null,"owner_signature"?: string | null,"owner_signed_at"?: string | null,"owner_signed_name"?: string | null,"owner_title"?: string | null,"owner_user_id"?: string | null,"rate_bp"?: number | null,"rep_device"?: string | null,"rep_email"?: string | null,"rep_ip"?: string | null,"rep_method"?: string | null,"rep_name"?: string | null,"rep_signature"?: string | null,"rep_signed_at"?: string | null,"rep_signed_name"?: string | null,"source"?: string,"status"?: string,"template_id"?: string | null,"template_sha256"?: string | null,"tier_id"?: string | null,"tier_name"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agreements_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agreements_template_id_company_id_fkey"
      columns: ["template_id","company_id"]
isOneToOne: false
      referencedRelation: "agreement_templates"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "agreements_tier_id_company_id_fkey"
      columns: ["tier_id","company_id"]
isOneToOne: false
      referencedRelation: "sales_tiers"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"companies": {
                  Row: {
                    "address": string | null,"created_at": string,"crew_text": string | null,"email": string | null,"id": string,"leader_text": string | null,"legal_name": string | null,"license_number": string | null,"logo_path": string | null,"logo_public_url": string | null,"name": string,"phone": string | null,"push_kinds": (string)[],"settings": NonNullable<Json>,"time_zone": string | null,"updated_at": string,"warranty_slug": string | null,"warranty_url": string | null,"worker_leaders_allowed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"crew_text"?: string | null,"email"?: string | null,"id"?: string,"leader_text"?: string | null,"legal_name"?: string | null,"license_number"?: string | null,"logo_path"?: string | null,"logo_public_url"?: string | null,"name": string,"phone"?: string | null,"push_kinds"?: (string)[],"settings"?: NonNullable<Json>,"time_zone"?: string | null,"updated_at"?: string,"warranty_slug"?: string | null,"warranty_url"?: string | null,"worker_leaders_allowed"?: boolean
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"crew_text"?: string | null,"email"?: string | null,"id"?: string,"leader_text"?: string | null,"legal_name"?: string | null,"license_number"?: string | null,"logo_path"?: string | null,"logo_public_url"?: string | null,"name"?: string,"phone"?: string | null,"push_kinds"?: (string)[],"settings"?: NonNullable<Json>,"time_zone"?: string | null,"updated_at"?: string,"warranty_slug"?: string | null,"warranty_url"?: string | null,"worker_leaders_allowed"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"company_holidays": {
                  Row: {
                    "company_id": string,"created_at": string,"day": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"day": string,"id"?: string,"name": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"day"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_holidays_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_settings": {
                  Row: {
                    "company_id": string,"training_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"training_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"training_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_settings_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"company_warranties": {
                  Row: {
                    "company_id": string,"created_at": string,"created_by": string | null,"file_url": string,"id": string,"pages": NonNullable<Json>,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"created_by"?: string | null,"file_url": string,"id"?: string,"pages": NonNullable<Json>,"storage_path": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"created_by"?: string | null,"file_url"?: string,"id"?: string,"pages"?: NonNullable<Json>,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_warranties_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "business_name": string | null,"company_id": string,"created_at": string,"created_by": string | null,"display_name": string | null,"email": string | null,"first_name": string | null,"id": string,"kind": string,"last_name": string | null,"notes": string | null,"phone": string | null,"search_text": string | null,"source": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "business_name"?: string | null,"company_id": string,"created_at"?: string,"created_by"?: string | null,"display_name"?: never,"email"?: string | null,"first_name"?: string | null,"id"?: string,"kind"?: string,"last_name"?: string | null,"notes"?: string | null,"phone"?: string | null,"search_text"?: never,"source"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "business_name"?: string | null,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"display_name"?: never,"email"?: string | null,"first_name"?: string | null,"id"?: string,"kind"?: string,"last_name"?: string | null,"notes"?: string | null,"phone"?: string | null,"search_text"?: never,"source"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"contract_templates": {
                  Row: {
                    "applies_to": string,"company_id": string,"created_at": string,"created_by": string | null,"fields": NonNullable<Json>,"file_sha256": string,"id": string,"name": string,"pages": NonNullable<Json>,"position": number,"retired_at": string | null,"storage_path": string,"updated_at": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to"?: string,"company_id": string,"created_at"?: string,"created_by"?: string | null,"fields"?: NonNullable<Json>,"file_sha256": string,"id"?: string,"name": string,"pages": NonNullable<Json>,"position"?: number,"retired_at"?: string | null,"storage_path": string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Update: {
                    "applies_to"?: string,"company_id"?: string,"created_at"?: string,"created_by"?: string | null,"fields"?: NonNullable<Json>,"file_sha256"?: string,"id"?: string,"name"?: string,"pages"?: NonNullable<Json>,"position"?: number,"retired_at"?: string | null,"storage_path"?: string,"updated_at"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contract_templates_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_members": {
                  Row: {
                    "company_id": string,"created_at": string,"crew_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"crew_id": string,"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"crew_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_members_company_id_user_id_fkey"
      columns: ["company_id","user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "crew_members_crew_id_company_id_fkey"
      columns: ["crew_id","company_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"crew_reminders": {
                  Row: {
                    "company_id": string,"created_at": string,"days_before": number,"id": string,"send_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"days_before": number,"id"?: string,"send_time": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"days_before"?: number,"id"?: string,"send_time"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_reminders_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"crew_worker_members": {
                  Row: {
                    "company_id": string,"created_at": string,"crew_id": string,"worker_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"crew_id": string,"worker_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"crew_id"?: string,"worker_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_worker_members_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crew_worker_members_crew_id_company_id_fkey"
      columns: ["crew_id","company_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "crew_worker_members_worker_id_company_id_fkey"
      columns: ["worker_id","company_id"]
isOneToOne: false
      referencedRelation: "crew_workers"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"crew_workers": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string | null,"id": string,"name": string,"phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"email"?: string | null,"id"?: string,"name": string,"phone"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string,"phone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crew_workers_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"crews": {
                  Row: {
                    "archived_at": string | null,"company_id": string,"created_at": string,"id": string,"leader_user_id": string | null,"leader_worker_id": string | null,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"leader_user_id"?: string | null,"leader_worker_id"?: string | null,"name": string
                  }
                  Update: {
                    "archived_at"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"leader_user_id"?: string | null,"leader_worker_id"?: string | null,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crews_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crews_leader_fkey"
      columns: ["id","leader_user_id"]
isOneToOne: false
      referencedRelation: "crew_members"
      referencedColumns: ["crew_id","user_id"]
    },{
      foreignKeyName: "crews_leader_worker_fkey"
      columns: ["id","leader_worker_id"]
isOneToOne: false
      referencedRelation: "crew_worker_members"
      referencedColumns: ["crew_id","worker_id"]
    }
                  ]
                },"customer_document_links": {
                  Row: {
                    "company_id": string,"created_at": string,"created_by": string | null,"document_id": string,"expires_at": string,"id": string,"method": string | null,"pdf_url": string,"purpose": string,"revoked_at": string | null,"signer": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"created_by"?: string | null,"document_id": string,"expires_at": string,"id"?: string,"method"?: string | null,"pdf_url": string,"purpose": string,"revoked_at"?: string | null,"signer"?: string | null,"token_hash": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"created_by"?: string | null,"document_id"?: string,"expires_at"?: string,"id"?: string,"method"?: string | null,"pdf_url"?: string,"purpose"?: string,"revoked_at"?: string | null,"signer"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_document_links_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_document_links_document_id_company_id_fkey"
      columns: ["document_id","company_id"]
isOneToOne: false
      referencedRelation: "customer_documents"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"customer_document_marks": {
                  Row: {
                    "company_id": string,"document_id": string,"field_id": string,"id": string,"image": string,"kind": string,"placed_at": string,"signer": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"document_id": string,"field_id": string,"id"?: string,"image": string,"kind": string,"placed_at": string,"signer": string
                  }
                  Update: {
                    "company_id"?: string,"document_id"?: string,"field_id"?: string,"id"?: string,"image"?: string,"kind"?: string,"placed_at"?: string,"signer"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_document_marks_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_document_marks_document_id_company_id_fkey"
      columns: ["document_id","company_id"]
isOneToOne: false
      referencedRelation: "customer_documents"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"customer_document_parts": {
                  Row: {
                    "company_id": string,"document_id": string,"name": string,"position": number,"template_id": string,"template_sha256": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"document_id": string,"name": string,"position": number,"template_id": string,"template_sha256": string
                  }
                  Update: {
                    "company_id"?: string,"document_id"?: string,"name"?: string,"position"?: number,"template_id"?: string,"template_sha256"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_document_parts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_document_parts_document_id_company_id_fkey"
      columns: ["document_id","company_id"]
isOneToOne: false
      referencedRelation: "customer_documents"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "customer_document_parts_template_id_company_id_fkey"
      columns: ["template_id","company_id"]
isOneToOne: false
      referencedRelation: "contract_templates"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"customer_document_signatures": {
                  Row: {
                    "company_id": string,"device": string | null,"document_id": string,"id": string,"initials": string | null,"ip": string | null,"method": string,"name": string,"signature": string,"signed_at": string,"signer": string,"title": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"device"?: string | null,"document_id": string,"id"?: string,"initials"?: string | null,"ip"?: string | null,"method": string,"name": string,"signature": string,"signed_at"?: string,"signer": string,"title"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"device"?: string | null,"document_id"?: string,"id"?: string,"initials"?: string | null,"ip"?: string | null,"method"?: string,"name"?: string,"signature"?: string,"signed_at"?: string,"signer"?: string,"title"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_document_signatures_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_document_signatures_document_id_company_id_fkey"
      columns: ["document_id","company_id"]
isOneToOne: false
      referencedRelation: "customer_documents"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"customer_documents": {
                  Row: {
                    "cancel_by": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"company_id": string,"contract_date": string | null,"created_at": string,"created_by": string | null,"details": NonNullable<Json>,"fields": NonNullable<Json>,"file_path": string | null,"file_sha256": string | null,"filled_path": string,"filled_sha256": string,"has_owner2": boolean,"id": string,"job_id": string,"pages": NonNullable<Json>,"rep_user_id": string,"signed_at": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_by"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"company_id": string,"contract_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"details": NonNullable<Json>,"fields": NonNullable<Json>,"file_path"?: string | null,"file_sha256"?: string | null,"filled_path": string,"filled_sha256": string,"has_owner2": boolean,"id": string,"job_id": string,"pages": NonNullable<Json>,"rep_user_id": string,"signed_at"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "cancel_by"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"company_id"?: string,"contract_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"details"?: NonNullable<Json>,"fields"?: NonNullable<Json>,"file_path"?: string | null,"file_sha256"?: string | null,"filled_path"?: string,"filled_sha256"?: string,"has_owner2"?: boolean,"id"?: string,"job_id"?: string,"pages"?: NonNullable<Json>,"rep_user_id"?: string,"signed_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_documents_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_documents_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"integration_credentials": {
                  Row: {
                    "company_id": string,"config": NonNullable<Json>,"provider": string,"secret_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"config"?: NonNullable<Json>,"provider": string,"secret_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"config"?: NonNullable<Json>,"provider"?: string,"secret_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "integration_credentials_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"invitation_sales_tiers": {
                  Row: {
                    "company_id": string,"invitation_id": string,"tier_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"invitation_id": string,"tier_id": string
                  }
                  Update: {
                    "company_id"?: string,"invitation_id"?: string,"tier_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitation_sales_tiers_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitation_sales_tiers_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: true
      referencedRelation: "invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitation_sales_tiers_tier_id_company_id_fkey"
      columns: ["tier_id","company_id"]
isOneToOne: false
      referencedRelation: "sales_tiers"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "company_id": string,"created_at": string,"crew_worker_id": string | null,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"crew_worker_id"?: string | null,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"phone"?: string | null,"role": Database["public"]['Enums']["user_role"],"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"crew_worker_id"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_crew_worker_fkey"
      columns: ["crew_worker_id","company_id"]
isOneToOne: false
      referencedRelation: "crew_workers"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_activity": {
                  Row: {
                    "body": string | null,"company_id": string,"created_at": string,"data": Json | null,"id": string,"job_id": string,"kind": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"company_id": string,"created_at"?: string,"data"?: Json | null,"id"?: string,"job_id": string,"kind"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "body"?: string | null,"company_id"?: string,"created_at"?: string,"data"?: Json | null,"id"?: string,"job_id"?: string,"kind"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_activity_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_activity_job_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_assignments": {
                  Row: {
                    "company_id": string,"job_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"job_id": string,"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"job_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_assignments_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_assignments_job_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "job_assignments_member_fkey"
      columns: ["company_id","user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    }
                  ]
                },"job_contracts": {
                  Row: {
                    "company_id": string,"created_at": string,"deductible_timing": string | null,"estimated_completion": string | null,"estimated_start": string | null,"exclusions": string | null,"job_id": string,"notes": string | null,"owner2_email": string | null,"owner2_name": string | null,"owner2_phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"deductible_timing"?: string | null,"estimated_completion"?: string | null,"estimated_start"?: string | null,"exclusions"?: string | null,"job_id": string,"notes"?: string | null,"owner2_email"?: string | null,"owner2_name"?: string | null,"owner2_phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"deductible_timing"?: string | null,"estimated_completion"?: string | null,"estimated_start"?: string | null,"exclusions"?: string | null,"job_id"?: string,"notes"?: string | null,"owner2_email"?: string | null,"owner2_name"?: string | null,"owner2_phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_contracts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_contracts_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_crews": {
                  Row: {
                    "company_id": string,"created_at": string,"crew_id": string,"job_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"crew_id": string,"job_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"crew_id"?: string,"job_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_crews_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_crews_crew_id_company_id_fkey"
      columns: ["crew_id","company_id"]
isOneToOne: false
      referencedRelation: "crews"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "job_crews_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_files": {
                  Row: {
                    "caption": string | null,"company_id": string,"content_type": string | null,"created_at": string,"file_name": string | null,"id": string,"job_id": string,"kind": string,"size_bytes": number | null,"storage_path": string,"thumb_path": string | null,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"company_id": string,"content_type"?: string | null,"created_at"?: string,"file_name"?: string | null,"id"?: string,"job_id": string,"kind"?: string,"size_bytes"?: number | null,"storage_path": string,"thumb_path"?: string | null,"uploaded_by"?: string | null
                  }
                  Update: {
                    "caption"?: string | null,"company_id"?: string,"content_type"?: string | null,"created_at"?: string,"file_name"?: string | null,"id"?: string,"job_id"?: string,"kind"?: string,"size_bytes"?: number | null,"storage_path"?: string,"thumb_path"?: string | null,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_files_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_files_job_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_inspections": {
                  Row: {
                    "company_id": string,"customer_date": string | null,"final_date": string | null,"final_time": string | null,"inspector_user_id": string | null,"job_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"customer_date"?: string | null,"final_date"?: string | null,"final_time"?: string | null,"inspector_user_id"?: string | null,"job_id": string,"updated_at"?: string
                  }
                  Update: {
                    "company_id"?: string,"customer_date"?: string | null,"final_date"?: string | null,"final_time"?: string | null,"inspector_user_id"?: string | null,"job_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_inspections_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_inspections_company_id_inspector_user_id_fkey"
      columns: ["company_id","inspector_user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "job_inspections_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_scope": {
                  Row: {
                    "amount": number | null,"choice": string | null,"company_id": string,"created_at": string,"detail": string | null,"item_id": string,"job_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"choice"?: string | null,"company_id": string,"created_at"?: string,"detail"?: string | null,"item_id": string,"job_id": string
                  }
                  Update: {
                    "amount"?: number | null,"choice"?: string | null,"company_id"?: string,"created_at"?: string,"detail"?: string | null,"item_id"?: string,"job_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_scope_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_scope_item_id_company_id_fkey"
      columns: ["item_id","company_id"]
isOneToOne: false
      referencedRelation: "scope_items"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "job_scope_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_stages": {
                  Row: {
                    "color": string | null,"company_id": string,"created_at": string,"id": string,"is_archived": boolean,"name": string,"position": number,"system_key": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"company_id": string,"created_at"?: string,"id"?: string,"is_archived"?: boolean,"name": string,"position": number,"system_key"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string | null,"company_id"?: string,"created_at"?: string,"id"?: string,"is_archived"?: boolean,"name"?: string,"position"?: number,"system_key"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_stages_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"job_values": {
                  Row: {
                    "company_id": string,"created_at": string,"estimated_value_cents": number | null,"job_id": string,"updated_at": string,"upgrades_cents": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"estimated_value_cents"?: number | null,"job_id": string,"updated_at"?: string,"upgrades_cents"?: number | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"estimated_value_cents"?: number | null,"job_id"?: string,"updated_at"?: string,"upgrades_cents"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_values_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_values_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"job_visits": {
                  Row: {
                    "arrival_time": string | null,"company_id": string,"created_at": string,"crew_id": string | null,"end_date": string,"id": string,"job_id": string,"notes": string | null,"start_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arrival_time"?: string | null,"company_id": string,"created_at"?: string,"crew_id"?: string | null,"end_date": string,"id"?: string,"job_id": string,"notes"?: string | null,"start_date": string,"updated_at"?: string
                  }
                  Update: {
                    "arrival_time"?: string | null,"company_id"?: string,"created_at"?: string,"crew_id"?: string | null,"end_date"?: string,"id"?: string,"job_id"?: string,"notes"?: string | null,"start_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_visits_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_visits_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "job_visits_job_id_crew_id_fkey"
      columns: ["job_id","crew_id"]
isOneToOne: false
      referencedRelation: "job_crews"
      referencedColumns: ["job_id","crew_id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "adjuster_name": string | null,"adjuster_phone": string | null,"claim_number": string | null,"company_id": string,"contact_id": string,"created_at": string,"created_by": string | null,"date_of_loss": string | null,"deductible_cents": number | null,"id": string,"insurance_carrier": string | null,"is_insurance": boolean,"job_type": string,"lost_reason": string | null,"owner_user_id": string | null,"policy_number": string | null,"property_id": string | null,"stage_id": string,"text_sender_role": Database["public"]['Enums']["user_role"] | null,"text_sender_user_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adjuster_name"?: string | null,"adjuster_phone"?: string | null,"claim_number"?: string | null,"company_id": string,"contact_id": string,"created_at"?: string,"created_by"?: string | null,"date_of_loss"?: string | null,"deductible_cents"?: number | null,"id"?: string,"insurance_carrier"?: string | null,"is_insurance"?: boolean,"job_type"?: string,"lost_reason"?: string | null,"owner_user_id"?: string | null,"policy_number"?: string | null,"property_id"?: string | null,"stage_id": string,"text_sender_role"?: Database["public"]['Enums']["user_role"] | null,"text_sender_user_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "adjuster_name"?: string | null,"adjuster_phone"?: string | null,"claim_number"?: string | null,"company_id"?: string,"contact_id"?: string,"created_at"?: string,"created_by"?: string | null,"date_of_loss"?: string | null,"deductible_cents"?: number | null,"id"?: string,"insurance_carrier"?: string | null,"is_insurance"?: boolean,"job_type"?: string,"lost_reason"?: string | null,"owner_user_id"?: string | null,"policy_number"?: string | null,"property_id"?: string | null,"stage_id"?: string,"text_sender_role"?: Database["public"]['Enums']["user_role"] | null,"text_sender_user_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_contact_fkey"
      columns: ["contact_id","company_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "jobs_owner_member_fkey"
      columns: ["company_id","owner_user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "jobs_property_fkey"
      columns: ["property_id","company_id"]
isOneToOne: false
      referencedRelation: "properties"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "jobs_stage_fkey"
      columns: ["stage_id","company_id"]
isOneToOne: false
      referencedRelation: "job_stages"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "jobs_text_sender_fkey"
      columns: ["company_id","text_sender_user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "company_id": string,"created_at": string,"email": string | null,"full_name": string | null,"id": string,"job_title": string | null,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"job_title"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"job_title"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "agreement_id": string | null,"body": string,"company_id": string,"created_at": string,"dedupe_key": string | null,"id": string,"job_id": string | null,"kind": string,"read_at": string | null,"title": string,"user_id": string,"visit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agreement_id"?: string | null,"body": string,"company_id": string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"job_id"?: string | null,"kind": string,"read_at"?: string | null,"title": string,"user_id": string,"visit_id"?: string | null
                  }
                  Update: {
                    "agreement_id"?: string | null,"body"?: string,"company_id"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"job_id"?: string | null,"kind"?: string,"read_at"?: string | null,"title"?: string,"user_id"?: string,"visit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_agreement_id_fkey"
      columns: ["agreement_id"]
isOneToOne: false
      referencedRelation: "agreements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_company_id_user_id_fkey"
      columns: ["company_id","user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "notifications_job_id_company_id_fkey"
      columns: ["job_id","company_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id","company_id"]
    },{
      foreignKeyName: "notifications_visit_id_job_id_company_id_fkey"
      columns: ["visit_id","job_id","company_id"]
isOneToOne: false
      referencedRelation: "job_visits"
      referencedColumns: ["id","job_id","company_id"]
    }
                  ]
                },"properties": {
                  Row: {
                    "city": string | null,"company_id": string,"contact_id": string,"created_at": string,"id": string,"lat": number | null,"lng": number | null,"state": string | null,"street": string,"updated_at": string,"zip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"company_id": string,"contact_id": string,"created_at"?: string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"state"?: string | null,"street": string,"updated_at"?: string,"zip"?: string | null
                  }
                  Update: {
                    "city"?: string | null,"company_id"?: string,"contact_id"?: string,"created_at"?: string,"id"?: string,"lat"?: number | null,"lng"?: number | null,"state"?: string | null,"street"?: string,"updated_at"?: string,"zip"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "properties_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "properties_contact_fkey"
      columns: ["contact_id","company_id"]
isOneToOne: false
      referencedRelation: "contacts"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"company_id": string,"created_at": string,"device": string | null,"endpoint": string,"id": string,"p256dh": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"company_id": string,"created_at"?: string,"device"?: string | null,"endpoint": string,"id"?: string,"p256dh": string,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"company_id"?: string,"created_at"?: string,"device"?: string | null,"endpoint"?: string,"id"?: string,"p256dh"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_company_id_user_id_fkey"
      columns: ["company_id","user_id"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    }
                  ]
                },"role_permissions": {
                  Row: {
                    "allowed": boolean,"company_id": string,"permission": string,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed"?: boolean,"company_id": string,"permission": string,"role": Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "allowed"?: boolean,"company_id"?: string,"permission"?: string,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "role_permissions_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_rep_tiers": {
                  Row: {
                    "company_id": string,"tier_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"tier_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "company_id"?: string,"tier_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_rep_tiers_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_rep_tiers_company_id_user_id_fkey"
      columns: ["company_id","user_id"]
isOneToOne: true
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "sales_rep_tiers_tier_id_company_id_fkey"
      columns: ["tier_id","company_id"]
isOneToOne: false
      referencedRelation: "sales_tiers"
      referencedColumns: ["id","company_id"]
    }
                  ]
                },"sales_settings": {
                  Row: {
                    "agreements_started_at": string | null,"cancel_days": number,"cancel_skip_saturday": boolean,"company_id": string,"holiday_years": (number)[],"link_days": number,"reps_see_tier": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreements_started_at"?: string | null,"cancel_days"?: number,"cancel_skip_saturday"?: boolean,"company_id": string,"holiday_years"?: (number)[],"link_days"?: number,"reps_see_tier"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "agreements_started_at"?: string | null,"cancel_days"?: number,"cancel_skip_saturday"?: boolean,"company_id"?: string,"holiday_years"?: (number)[],"link_days"?: number,"reps_see_tier"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_settings_company_id_fkey"
      columns: ["company_id"]
isOneToOne: true
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_tiers": {
                  Row: {
                    "company_id": string,"created_at": string,"id": string,"name": string,"rate_bp": number,"retired_at": string | null,"updated_at": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "company_id": string,"created_at"?: string,"id"?: string,"name": string,"rate_bp": number,"retired_at"?: string | null,"updated_at"?: string,"used_at"?: string | null
                  }
                  Update: {
                    "company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"rate_bp"?: number,"retired_at"?: string | null,"updated_at"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_tiers_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"scope_items": {
                  Row: {
                    "choices": (string)[],"company_id": string,"created_at": string,"id": string,"name": string,"number_label": string | null,"position": number,"retired_at": string | null,"section": string,"text_label": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "choices"?: (string)[],"company_id": string,"created_at"?: string,"id"?: string,"name": string,"number_label"?: string | null,"position"?: number,"retired_at"?: string | null,"section": string,"text_label"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "choices"?: (string)[],"company_id"?: string,"created_at"?: string,"id"?: string,"name"?: string,"number_label"?: string | null,"position"?: number,"retired_at"?: string | null,"section"?: string,"text_label"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "scope_items_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    }
                  ]
                },"visit_texts": {
                  Row: {
                    "audience": string,"company_id": string,"id": string,"job_id": string,"opened_at": string,"opened_by": string | null,"visit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience": string,"company_id": string,"id"?: string,"job_id": string,"opened_at"?: string,"opened_by"?: string | null,"visit_id": string
                  }
                  Update: {
                    "audience"?: string,"company_id"?: string,"id"?: string,"job_id"?: string,"opened_at"?: string,"opened_by"?: string | null,"visit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "visit_texts_company_id_fkey"
      columns: ["company_id"]
isOneToOne: false
      referencedRelation: "companies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "visit_texts_company_id_opened_by_fkey"
      columns: ["company_id","opened_by"]
isOneToOne: false
      referencedRelation: "memberships"
      referencedColumns: ["company_id","user_id"]
    },{
      foreignKeyName: "visit_texts_visit_id_job_id_company_id_fkey"
      columns: ["visit_id","job_id","company_id"]
isOneToOne: false
      referencedRelation: "job_visits"
      referencedColumns: ["id","job_id","company_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_invitation_id": string }; Returns: string
                           },
"agreement_fields_ready":
{ Args: { "p_fields": Json }; Returns: boolean
                           },
"agreement_link_lookup":
{ Args: { "p_token": string }; Returns: {
              "agreement_id": string,
"company_id": string,
"created_at": string,
"created_by": string | null,
"expires_at": string,
"id": string,
"method": string,
"revoked_at": string | null,
"template_url": string,
"token_hash": string
            }
                          SetofOptions: {
        from: "*"
        to: "agreement_links"
        isOneToOne: true
        isSetofReturn: false
      } },
"agreement_link_ready":
{ Args: { "p_token": string }; Returns: {
              "cancelled_at": string | null,
"company_id": string,
"created_at": string,
"created_by": string | null,
"decline_reason": string | null,
"declined_at": string | null,
"effective_date": string,
"file_path": string | null,
"file_sha256": string | null,
"id": string,
"kind": string,
"owner_device": string | null,
"owner_ip": string | null,
"owner_signature": string | null,
"owner_signed_at": string | null,
"owner_signed_name": string | null,
"owner_title": string | null,
"owner_user_id": string | null,
"rate_bp": number | null,
"rep_device": string | null,
"rep_email": string | null,
"rep_ip": string | null,
"rep_method": string | null,
"rep_name": string | null,
"rep_signature": string | null,
"rep_signed_at": string | null,
"rep_signed_name": string | null,
"source": string,
"status": string,
"template_id": string | null,
"template_sha256": string | null,
"tier_id": string | null,
"tier_name": string | null,
"title": string,
"updated_at": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "agreements"
        isOneToOne: true
        isSetofReturn: false
      } },
"agreement_notify":
{ Args: { "p_agreement_id": string,"p_body": string,"p_kind": string,"p_title": string,"p_user_ids": (string)[] }; Returns: undefined
                           },
"agreement_object_access":
{ Args: { "p_action": string,"p_name": string }; Returns: boolean
                           },
"agreement_rep_declined":
{ Args: { "p_agreement_id": string,"p_reason": string }; Returns: undefined
                           },
"agreement_rep_signed":
{ Args: { "p_agreement_id": string,"p_device": string,"p_ip": string,"p_method": string,"p_name": string,"p_signature": string }; Returns: undefined
                           },
"agreements_close":
{ Args: { "p_company_id": string,"p_user_id": string }; Returns: undefined
                           },
"assign_rep_tier":
{ Args: { "p_company_id": string,"p_effective_date"?: string,"p_send"?: boolean,"p_tier_id": string,"p_user_id": string }; Returns: string
                           },
"attach_signed_agreement":
{ Args: { "p_company_id": string,"p_effective_date": string,"p_file_path": string,"p_file_sha256": string,"p_title": string,"p_user_id": string }; Returns: string
                           },
"can_access_contact":
{ Args: { "p_contact_id": string }; Returns: boolean
                           },
"can_access_job":
{ Args: { "p_job_id": string }; Returns: boolean
                           },
"can_manage_crews":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"can_schedule_jobs":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"can_see_all_jobs":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"can_see_customer_document":
{ Args: { "p_document_id": string }; Returns: boolean
                           },
"can_see_job_value":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"cancel_agreement":
{ Args: { "p_agreement_id": string }; Returns: undefined
                           },
"cancel_customer_document":
{ Args: { "p_document_id": string }; Returns: undefined
                           },
"contract_cancel_by":
{ Args: { "p_company_id": string,"p_from": string }; Returns: string
                           },
"contract_company_signers":
{ Args: { "p_company_id": string }; Returns: (string)[]
                           },
"contract_document_object":
{ Args: { "p_name": string }; Returns: {
              "company_id": string,"document_id": string
            }[]
                           },
"contract_object_company":
{ Args: { "p_name": string }; Returns: string
                           },
"create_agreement_link":
{ Args: { "p_agreement_id": string,"p_method": string,"p_template_url": string,"p_token_hash": string }; Returns: string
                           },
"create_company":
{ Args: { "p_full_name"?: string,"p_name": string }; Returns: string
                           },
"create_customer_copy_link":
{ Args: { "p_document_id": string,"p_pdf_url": string,"p_token_hash": string }; Returns: string
                           },
"create_customer_document":
{ Args: { "p_details": Json,"p_fields": Json,"p_filled_path": string,"p_filled_sha256": string,"p_has_owner2": boolean,"p_id": string,"p_job_id": string,"p_pages": Json,"p_template_ids": (string)[],"p_title": string }; Returns: undefined
                           },
"create_customer_sign_link":
{ Args: { "p_document_id": string,"p_method": string,"p_pdf_url": string,"p_signer": string,"p_token_hash": string }; Returns: string
                           },
"crew_bookings":
{ Args: { "p_crew_id": string,"p_end": string,"p_except_visit_id"?: string,"p_job_id"?: string,"p_start": string }; Returns: {
              "end_date": string,"job_title": string,"start_date": string
            }[]
                           },
"customer_document_next_signer":
{ Args: { "p_document_id": string }; Returns: string
                           },
"customer_document_notify":
{ Args: { "p_body": string,"p_document_id": string,"p_kind": string,"p_user_ids": (string)[] }; Returns: undefined
                           },
"customer_document_record":
{ Args: { "p_d": Omit<Database["public"]['Tables']["customer_documents"]['Row'], Database["public"]['Tables']["customer_documents"]['ComputedFields']>,"p_device": string,"p_initials": string,"p_ip": string,"p_method": string,"p_name": string,"p_signature": string,"p_signer": string,"p_title": string,"p_user_id": string }; Returns: undefined
                           },
"customer_document_record_marks":
{ Args: { "p_d": Omit<Database["public"]['Tables']["customer_documents"]['Row'], Database["public"]['Tables']["customer_documents"]['ComputedFields']>,"p_marks": Json,"p_signer": string }; Returns: undefined
                           },
"customer_link_lookup":
{ Args: { "p_token": string }; Returns: {
              "company_id": string,
"created_at": string,
"created_by": string | null,
"document_id": string,
"expires_at": string,
"id": string,
"method": string | null,
"pdf_url": string,
"purpose": string,
"revoked_at": string | null,
"signer": string | null,
"token_hash": string
            }
                          SetofOptions: {
        from: "*"
        to: "customer_document_links"
        isOneToOne: true
        isSetofReturn: false
      } },
"decline_agreement":
{ Args: { "p_agreement_id": string,"p_reason"?: string }; Returns: undefined
                           },
"decline_agreement_by_link":
{ Args: { "p_reason"?: string,"p_token": string }; Returns: undefined
                           },
"describe_work":
{ Args: { "p_arrival": string,"p_crew_id": string,"p_end": string,"p_start": string }; Returns: string
                           },
"ensure_company_holidays":
{ Args: { "p_company_id": string,"p_year": number }; Returns: undefined
                           },
"fill_company_holidays":
{ Args: { "p_company_id": string }; Returns: undefined
                           },
"finish_customer_document":
{ Args: { "p_device"?: string,"p_document_id": string,"p_file_path": string,"p_file_sha256": string,"p_initials": string,"p_ip"?: string,"p_name": string,"p_signature": string,"p_title": string }; Returns: undefined
                           },
"get_invitation":
{ Args: { "p_token": string }; Returns: {
              "company_name": string,"email": string,"expired": boolean,"id": string,"role": Database["public"]['Enums']["user_role"]
            }[]
                           },
"give_new_rep_tier":
{ Args: { "p_company_id": string,"p_tier_id": string,"p_user_id": string }; Returns: undefined
                           },
"has_permission":
{ Args: { "p_company_id": string,"p_permission": string }; Returns: boolean
                           },
"has_role":
{ Args: { "p_company_id": string,"p_roles": (Database["public"]['Enums']["user_role"])[] }; Returns: boolean
                           },
"invite_crew_workers":
{ Args: { "p_company_id": string }; Returns: {
              "crew_worker_id": string,"invitation_id": string,"matches": number,"worker_name": string
            }[]
                           },
"is_admin":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"is_assigned_to_job":
{ Args: { "p_job_id": string }; Returns: boolean
                           },
"is_staff":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"job_file_object_access":
{ Args: { "p_for_delete"?: boolean,"p_name": string,"p_owner_id"?: string }; Returns: boolean
                           },
"job_text_senders":
{ Args: { "p_job_id": string }; Returns: string[]
                           },
"log_schedule_change":
{ Args: { "p_body": string,"p_company_id": string,"p_job_id": string }; Returns: undefined
                           },
"matching_crew_workers":
{ Args: { "p_company_id": string,"p_email": string,"p_phone": string }; Returns: string[]
                           },
"my_assigned_contact_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_assigned_property_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_company_ids":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"my_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "company_name": string,"expires_at": string,"id": string,"role": Database["public"]['Enums']["user_role"]
            }[]
                           },
"open_agreement_link":
{ Args: { "p_token": string }; Returns: {
              "company_name": string,"effective_date": string,"expires_at": string,"fields": Json,"method": string,"pages": Json,"rate_bp": number,"rep_name": string,"state": string,"template_url": string,"tier_name": string,"time_zone": string,"title": string
            }[]
                           },
"open_customer_copy_link":
{ Args: { "p_token": string }; Returns: {
              "company_name": string,"company_phone": string,"expires_at": string,"pdf_url": string,"state": string,"title": string
            }[]
                           },
"open_customer_sign_link":
{ Args: { "p_token": string }; Returns: {
              "company_name": string,"company_phone": string,"expires_at": string,"fields": Json,"has_owner2": boolean,"pages": Json,"pdf_url": string,"signer": string,"signer_name": string,"state": string,"time_zone": string,"title": string
            }[]
                           },
"phone_key":
{ Args: { "p_phone": string }; Returns: string
                           },
"ready_contractor_template":
{ Args: { "p_company_id": string }; Returns: {
              "company_id": string,
"created_at": string,
"created_by": string | null,
"fields": NonNullable<Json>,
"file_sha256": string,
"id": string,
"kind": string,
"name": string,
"pages": NonNullable<Json>,
"retired_at": string | null,
"storage_path": string,
"updated_at": string,
"used_at": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "agreement_templates"
        isOneToOne: true
        isSetofReturn: false
      } },
"remove_gone_push_subscriptions":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"sales_reps_see_tier":
{ Args: { "p_company_id": string }; Returns: boolean
                           },
"save_integration_credentials":
{ Args: { "p_company_id": string,"p_config": Json,"p_provider": string,"p_secret"?: string }; Returns: undefined
                           },
"scope_choices_ok":
{ Args: { "p_choices": (string)[] }; Returns: boolean
                           },
"seed_default_job_stages":
{ Args: { "p_company_id": string }; Returns: undefined
                           },
"send_crew_reminders":
{ Args: { "p_now"?: string }; Returns: number
                           },
"send_tier_agreements":
{ Args: { "p_effective_date": string,"p_tier_id": string }; Returns: number
                           },
"sign_agreement_as_owner":
{ Args: { "p_agreement_id": string,"p_device"?: string,"p_file_path": string,"p_file_sha256": string,"p_ip"?: string,"p_name": string,"p_signature": string,"p_signed_at": string,"p_title": string }; Returns: undefined
                           },
"sign_agreement_as_rep":
{ Args: { "p_agreement_id": string,"p_device"?: string,"p_ip"?: string,"p_name": string,"p_signature": string }; Returns: undefined
                           },
"sign_agreement_by_link":
{ Args: { "p_device"?: string,"p_ip"?: string,"p_name": string,"p_signature": string,"p_token": string }; Returns: undefined
                           },
"sign_customer_document_as_rep":
{ Args: { "p_device"?: string,"p_document_id": string,"p_initials": string,"p_ip"?: string,"p_name": string,"p_signature": string }; Returns: undefined
                           },
"sign_customer_document_by_link":
{ Args: { "p_device"?: string,"p_initials": string,"p_ip"?: string,"p_marks": Json,"p_name": string,"p_signature": string,"p_token": string }; Returns: undefined
                           },
"sign_customer_document_in_person":
{ Args: { "p_device"?: string,"p_document_id": string,"p_initials": string,"p_ip"?: string,"p_marks": Json,"p_name": string,"p_signature": string,"p_signer": string }; Returns: undefined
                           },
"start_rep_agreement":
{ Args: { "p_company_id": string,"p_effective_date": string,"p_tier_id": string,"p_user_id": string }; Returns: string
                           },
"us_federal_holidays":
{ Args: { "p_year": number }; Returns: {
              "day": string,"name": string
            }[]
                           },
"visit_leaders":
{ Args: { "p_crew_id": string,"p_job_id": string }; Returns: {
              "crew_id": string,"has_crew": boolean,"user_id": string
            }[]
                           },
"visit_recipients":
{ Args: { "p_crew_id": string,"p_job_id": string }; Returns: string[]
                           },
"warranty_page":
{ Args: { "p_slug": string }; Returns: {
              "company_name": string,"email": string,"file_url": string,"logo_url": string,"pages": Json,"phone": string,"updated_at": string
            }[]
                           }
          }
          Enums: {
            "user_role": "owner"|"admin"|"sales"|"office"|"crew"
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
            "user_role": ["owner", "admin", "sales", "office", "crew"]
          }
        }
} as const
