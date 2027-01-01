// Hand-authored to match supabase/migrations/20260721000001_initial_schema.sql.
// Regenerate with `supabase gen types typescript` once a project is linked,
// keeping this file's shape as the source of truth in the meantime.

// Mirrors the language_code enum. 'en'/'es' have translation files at
// launch; the rest are reserved so a new locale JSON file is all that's
// needed later, no schema change. 'hi-Latn'/'zh-Latn' are the Latin-script
// (romanized/Pinyin) variants of Hindi/Mandarin.
export type LanguageCode =
  | "en" | "es" | "fr" | "de" | "nl"
  | "zh" | "zh-Latn"
  | "ar" | "pt"
  | "hi" | "hi-Latn"
  | "ru" | "ja" | "ko" | "it" | "tr"
  | "bn" | "ur" | "id" | "vi" | "fa" | "sw" | "th" | "pl";
export type CommitteeRole = "chair" | "delegate" | "observer";
export type SessionMode =
  | "gsl"
  | "moderated_caucus"
  | "unmoderated_caucus"
  | "voting_procedure"
  | "suspended"
  | "not_started";
export type ListType = "gsl" | "moderated_caucus";
export type SpeakerStatus = "waiting" | "speaking" | "done" | "withdrawn";
export type MotionType =
  | "point_of_order"
  | "point_of_personal_privilege"
  | "point_of_inquiry"
  | "open_gsl"
  | "close_gsl"
  | "extend_gsl"
  | "moderated_caucus"
  | "unmoderated_caucus"
  | "introduce_draft_resolution"
  | "introduce_amendment"
  | "vote_on_resolution"
  | "vote_on_amendment"
  | "other";
export type MotionStatus = "pending" | "approved" | "rejected" | "in_vote" | "closed";
export type VoteValue = "for" | "against" | "abstain";
export type RequestType = "bathroom" | "point_of_information" | "chair_assistance" | "other";
export type RequestStatus = "pending" | "approved" | "held" | "denied";
export type DocType = "resolution" | "amendment" | "position_paper" | "other";
export type InviteStatus = "pending" | "claimed" | "revoked";
export type RegistrationStatus = "pending" | "assigned" | "declined";
export type NoteStatus = "sent" | "held";
export type SubmissionKind = "working_paper" | "draft_resolution" | "amendment";
export type SubmissionStatus = "submitted" | "approved" | "returned" | "introduced";
export type FeedbackAbout = "chair" | "committee" | "conference";

/** conferences.rules. Every key is optional; lib/rules.ts fills the defaults. */
export interface ConferenceRules {
  quorum?: number;
  simple_majority?: number;
  substantive_majority?: number;
  motion_order?: MotionType[];
  /** "voting": share of those voting yes or no (THIMUN, WorldMUN, NMUN). "present": share of delegations present (UNA-USA). */
  majority_base?: "voting" | "present";
  /** Name of the preset the secretariat started from, for display only. */
  preset?: string;
}

export interface RegistrationForm {
  id: string;
  name: string;
  note: string | null;
  start_date: string | null;
  end_date: string | null;
  open: boolean;
  committees: { id: string; name: string }[];
}

export interface CommitteeDisplay {
  name: string;
  mode: SessionMode | null;
  topic: string | null;
  mode_started_at: string | null;
  paused_at: string | null;
  total_time_seconds: number | null;
  speaking_time_seconds: number | null;
  /** The speaking delegation (a country), never a person's name. */
  speaking: string | null;
  speaking_called_at: string | null;
  waiting_count: number;
  upcoming: (string | null)[];
}

export interface JoinCodeInfo {
  role: CommitteeRole;
  committee: string;
  conference: string;
  /** Matrix delegations nobody holds yet. */
  delegations: string[];
  has_matrix: boolean;
}

/** How a closed vote came out. `method` says how the chair counted it. */
export interface VoteTally {
  for: number;
  against: number;
  abstain: number;
  needed: number;
  voting: number;
  method?: "devices" | "placards" | "roll_call";
}

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          auth_user_id: string | null;
          display_name: string;
          email: string;
          preferred_interface_language: LanguageCode;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["users"]["Row"]> & {
          display_name: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["users"]["Row"]>;
        Relationships: [];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          contact_email: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["organizations"]["Row"]> & {
          name: string;
          slug: string;
        };
        Update: Partial<Database["public"]["Tables"]["organizations"]["Row"]>;
        Relationships: [];
      };
      org_admins: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["org_admins"]["Row"]> & {
          organization_id: string;
          user_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["org_admins"]["Row"]>;
        Relationships: [];
      };
      conferences: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          start_date: string | null;
          end_date: string | null;
          venue_name: string | null;
          status: string;
          created_at: string;
          rules: ConferenceRules;
          registration_open: boolean;
          registration_note: string | null;
          awards_published: boolean;
          /** IANA zone, e.g. America/Montevideo. "Today" for attendance follows it. */
          timezone: string;
        };
        Insert: Partial<Database["public"]["Tables"]["conferences"]["Row"]> & {
          organization_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["conferences"]["Row"]>;
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          conference_id: string;
          name: string;
          floor: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["rooms"]["Row"]> & {
          conference_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["rooms"]["Row"]>;
        Relationships: [];
      };
      committees: {
        Row: {
          id: string;
          conference_id: string;
          name: string;
          capacity: number | null;
          room_id: string | null;
          interface_language: LanguageCode;
          status: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["committees"]["Row"]> & {
          conference_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["committees"]["Row"]>;
        Relationships: [];
      };
      committee_members: {
        Row: {
          id: string;
          committee_id: string;
          user_id: string | null;
          role: CommitteeRole;
          delegation: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["committee_members"]["Row"]> & {
          committee_id: string;
          role: CommitteeRole;
        };
        Update: Partial<Database["public"]["Tables"]["committee_members"]["Row"]>;
        Relationships: [];
      };
      invites: {
        Row: {
          id: string;
          committee_id: string;
          email: string | null;
          role: CommitteeRole;
          delegation: string | null;
          status: InviteStatus;
          invite_code: string | null;
          created_by: string | null;
          created_at: string;
          claimed_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["invites"]["Row"]> & {
          committee_id: string;
          role: CommitteeRole;
        };
        Update: Partial<Database["public"]["Tables"]["invites"]["Row"]>;
        Relationships: [];
      };
      schedule_items: {
        Row: {
          id: string;
          conference_id: string;
          title: string;
          description: string | null;
          start_time: string | null;
          end_time: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_items"]["Row"]> & {
          conference_id: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_items"]["Row"]>;
        Relationships: [];
      };
      sessions: {
        Row: {
          id: string;
          committee_id: string;
          mode: SessionMode;
          topic: string | null;
          speaking_time_seconds: number | null;
          total_time_seconds: number | null;
          status: string;
          started_at: string;
          mode_started_at: string;
          /** When the chair paused the clock; null while it runs. */
          paused_at: string | null;
          ended_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["sessions"]["Row"]> & {
          committee_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["sessions"]["Row"]>;
        Relationships: [];
      };
      speakers_list: {
        Row: {
          id: string;
          committee_id: string;
          session_id: string;
          delegate_id: string | null;
          list_type: ListType;
          status: SpeakerStatus;
          joined_at: string;
          called_at: string | null;
          finished_at: string | null;
          delegation: string | null;
          position: number | null;
        };
        Insert: Partial<Database["public"]["Tables"]["speakers_list"]["Row"]> & {
          committee_id: string;
          session_id: string;
          list_type: ListType;
        };
        Update: Partial<Database["public"]["Tables"]["speakers_list"]["Row"]>;
        Relationships: [];
      };
      motions: {
        Row: {
          id: string;
          committee_id: string;
          delegate_id: string | null;
          motion_type: MotionType;
          params: Record<string, unknown> | null;
          status: MotionStatus;
          created_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
          result: "passed" | "failed" | null;
          vote_tally: VoteTally | null;
          delegation: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["motions"]["Row"]> & {
          committee_id: string;
          motion_type: MotionType;
        };
        Update: Partial<Database["public"]["Tables"]["motions"]["Row"]>;
        Relationships: [];
      };
      votes: {
        Row: {
          id: string;
          motion_id: string;
          delegate_id: string | null;
          value: VoteValue;
          cast_at: string;
          delegation: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["votes"]["Row"]> & {
          motion_id: string;
          value: VoteValue;
        };
        Update: Partial<Database["public"]["Tables"]["votes"]["Row"]>;
        Relationships: [];
      };
      requests: {
        Row: {
          id: string;
          committee_id: string;
          delegate_id: string | null;
          type: RequestType;
          status: RequestStatus;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["requests"]["Row"]> & {
          committee_id: string;
          type: RequestType;
        };
        Update: Partial<Database["public"]["Tables"]["requests"]["Row"]>;
        Relationships: [];
      };
      attendance: {
        Row: {
          id: string;
          committee_id: string;
          delegate_id: string | null;
          session_date: string;
          present: boolean;
          present_and_voting: boolean;
          delegation: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["attendance"]["Row"]> & {
          committee_id: string;
          session_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["attendance"]["Row"]>;
        Relationships: [];
      };
      documents: {
        Row: {
          id: string;
          committee_id: string;
          uploaded_by: string | null;
          title: string;
          doc_type: DocType;
          drive_file_id: string;
          drive_link: string;
          version: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["documents"]["Row"]> & {
          committee_id: string;
          title: string;
          doc_type: DocType;
          drive_file_id: string;
          drive_link: string;
        };
        Update: Partial<Database["public"]["Tables"]["documents"]["Row"]>;
        Relationships: [];
      };
      drive_links: {
        Row: {
          id: string;
          committee_id: string;
          chair_id: string | null;
          drive_folder_id: string;
          oauth_refresh_token_encrypted: string;
          connected_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["drive_links"]["Row"]> & {
          committee_id: string;
          drive_folder_id: string;
          oauth_refresh_token_encrypted: string;
        };
        Update: Partial<Database["public"]["Tables"]["drive_links"]["Row"]>;
        Relationships: [];
      };
      announcements: {
        Row: {
          id: string;
          conference_id: string;
          committee_id: string | null;
          body: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["announcements"]["Row"]> & {
          conference_id: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["announcements"]["Row"]>;
        Relationships: [];
      };
      committee_topics: {
        Row: {
          id: string;
          committee_id: string;
          position: number;
          title: string;
          description: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["committee_topics"]["Row"]> & {
          committee_id: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["committee_topics"]["Row"]>;
        Relationships: [];
      };
      delegations: {
        Row: {
          id: string;
          committee_id: string;
          name: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["delegations"]["Row"]> & {
          committee_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["delegations"]["Row"]>;
        Relationships: [];
      };
      registrations: {
        Row: {
          id: string;
          conference_id: string;
          name: string;
          email: string;
          school: string | null;
          committee_preferences: string[];
          delegation_preferences: string | null;
          experience: string | null;
          status: RegistrationStatus;
          assigned_committee_id: string | null;
          assigned_delegation: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["registrations"]["Row"]> & {
          conference_id: string;
          name: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["registrations"]["Row"]>;
        Relationships: [];
      };
      notes: {
        Row: {
          id: string;
          committee_id: string;
          from_user_id: string;
          to_user_id: string | null;
          body: string;
          status: NoteStatus;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["notes"]["Row"]> & {
          committee_id: string;
          from_user_id: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["notes"]["Row"]>;
        Relationships: [];
      };
      submissions: {
        Row: {
          id: string;
          committee_id: string;
          submitted_by: string;
          kind: SubmissionKind;
          title: string;
          body: string | null;
          link: string | null;
          sponsors: string[];
          signatories: string[];
          status: SubmissionStatus;
          chair_comment: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["submissions"]["Row"]> & {
          committee_id: string;
          submitted_by: string;
          kind: SubmissionKind;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["submissions"]["Row"]>;
        Relationships: [];
      };
      awards: {
        Row: {
          id: string;
          committee_id: string;
          title: string;
          user_id: string | null;
          delegation: string | null;
          citation: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["awards"]["Row"]> & {
          committee_id: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["awards"]["Row"]>;
        Relationships: [];
      };
      feedback: {
        Row: {
          id: string;
          committee_id: string;
          from_user_id: string;
          about: FeedbackAbout;
          rating: number;
          comment: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["feedback"]["Row"]> & {
          committee_id: string;
          from_user_id: string;
          about: FeedbackAbout;
          rating: number;
        };
        Update: Partial<Database["public"]["Tables"]["feedback"]["Row"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_organization: {
        Args: {
          org_name: string;
          org_slug: string;
          org_contact_email?: string | null;
        };
        Returns: Database["public"]["Tables"]["organizations"]["Row"];
      };
      registration_form: {
        Args: { conf_id: string };
        Returns: RegistrationForm | null;
      };
      submit_registration: {
        Args: {
          conf_id: string;
          p_name: string;
          p_email: string;
          p_school?: string | null;
          p_committees?: string[];
          p_countries?: string | null;
          p_experience?: string | null;
        };
        Returns: "ok" | "closed" | "invalid" | "duplicate" | "busy";
      };
      committee_display: {
        Args: { comm_id: string };
        Returns: CommitteeDisplay | null;
      };
      join_code_info: {
        Args: { p_code: string };
        Returns: JoinCodeInfo | null;
      };
      claim_join_code: {
        Args: { p_code: string; p_delegation?: string | null };
        Returns: string;
      };
      ensure_my_profile: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      claim_my_invites: {
        Args: Record<string, never>;
        Returns: number;
      };
      conference_member_emails: {
        Args: { conf_id: string };
        Returns: { user_id: string; email: string }[];
      };
      give_floor: {
        Args: { p_entry: string };
        Returns: undefined;
      };
      export_my_data: {
        Args: Record<string, never>;
        Returns: Record<string, unknown>;
      };
      delete_my_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      delete_conference: {
        Args: { p_conference: string; p_confirm: string };
        Returns: undefined;
      };
      conference_feedback: {
        Args: { p_conference: string };
        Returns: { committee_id: string; about: FeedbackAbout; rating: number; comment: string | null; created_at: string }[];
      };
      set_session_paused: {
        Args: { sess: string; pause: boolean };
        Returns: undefined;
      };
      committee_has_drive: {
        Args: { comm_id: string };
        Returns: boolean;
      };
      is_org_admin_of_conference: {
        Args: { conf_id: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
