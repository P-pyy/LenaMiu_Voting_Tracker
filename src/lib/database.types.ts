import type {
  AccountPlatform,
  AccountReviewStatus,
  AccountSubmissionStatus,
  MemberRole,
  VoterRegistrationStatus,
} from '../types/dashboard'

type ProfileRow = {
  id: string
  x_username: string
  display_name: string
  gumberbear_answer: string
  role: MemberRole
  is_approved: boolean
  created_at: string
  last_seen_at: string | null
}

type VotingAccountRow = {
  id: string
  email: string
  platform: AccountPlatform
  review_status: AccountReviewStatus
  vote_completed: boolean
  completed_by: string | null
  completed_at: string | null
  notes: string
  submitted_by: string
  created_at: string
  updated_at: string
}

type VotingAccountTotalsRow = {
  singleton: boolean
  total_accounts: number
  tbo_votes_completed: number
  tbo_accounts_submitted: number
  line_accounts_submitted: number
}

type AccountSubmissionRequestRow = {
  id: string
  submitted_by: string
  submission_batch_id: string
  email: string
  platform: AccountPlatform
  notes: string
  status: AccountSubmissionStatus
  created_at: string
  reviewed_by: string | null
  reviewed_at: string | null
  voting_account_id: string | null
}

type AccountSubmissionBatchRow = {
  submission_batch_id: string
  submitter_name: string
  platform: AccountPlatform
  created_at: string
  total_accounts: number
  pending_accounts: number
  approved_accounts: number
  rejected_accounts: number
  approved_by_admins: string[]
  rejected_by_admins: string[]
  pending_availability_accounts: number
  next_availability_at: string | null
}

type VotingAccountVoteHistoryRow = {
  id: string
  account_id: string
  member_id: string
  platform: AccountPlatform
  completed_at: string
}

type VotingAccountVoteHistoryEmailRow = {
  account_id: string
  completed_at: string
  email: string
}

type VotingAccountSubmissionHistoryRow = {
  account_id: string
  member_id: string
  platform: AccountPlatform
  submitted_at: string
}

type VotingAccountRemovalHistoryRow = {
  id: string
  account_id: string
  email: string
  platform: AccountPlatform
  removed_by: string | null
  removed_by_username: string
  reason:
    'wrong_password' | 'already_voted' | 'error_account' | 'verification_code_required'
  removed_at: string
}

type LeaderboardVoteBaselineRow = {
  x_username: string
  tbo_votes: number
  line_votes: number
}

type LeaderboardSubmissionBaselineRow = {
  x_username: string
  accounts_submitted: number
}

type VoterRegistrationRequestRow = {
  id: string
  x_username: string
  gumberbear_answer: string
  status: VoterRegistrationStatus
  auth_user_id: string | null
  created_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: {
          id: string
          x_username: string
          display_name: string
          gumberbear_answer?: string
          role?: MemberRole
          is_approved?: boolean
          last_seen_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          x_username?: string
          display_name?: string
          gumberbear_answer?: string
          role?: MemberRole
          is_approved?: boolean
          created_at?: string
          last_seen_at?: string | null
        }
        Relationships: []
      }
      voting_accounts: {
        Row: VotingAccountRow
        Insert: {
          id?: string
          email: string
          platform: AccountPlatform
          review_status?: AccountReviewStatus
          vote_completed?: boolean
          completed_by?: string | null
          completed_at?: string | null
          notes?: string
          submitted_by?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          platform?: AccountPlatform
          review_status?: AccountReviewStatus
          vote_completed?: boolean
          completed_by?: string | null
          completed_at?: string | null
          notes?: string
          submitted_by?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      voting_account_submission_requests: {
        Row: AccountSubmissionRequestRow
        Insert: {
          id?: string
          submitted_by: string
          submission_batch_id?: string
          email: string
          platform: AccountPlatform
          notes?: string
          status?: AccountSubmissionStatus
          created_at?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          voting_account_id?: string | null
        }
        Update: {
          id?: string
          submitted_by?: string
          email?: string
          platform?: AccountPlatform
          notes?: string
          status?: AccountSubmissionStatus
          created_at?: string
          reviewed_by?: string | null
          reviewed_at?: string | null
          voting_account_id?: string | null
        }
        Relationships: []
      }
      voting_account_totals: {
        Row: VotingAccountTotalsRow
        Insert: {
          singleton?: boolean
          total_accounts?: number
          tbo_votes_completed?: number
          tbo_accounts_submitted?: number
          line_accounts_submitted?: number
        }
        Update: {
          singleton?: boolean
          total_accounts?: number
          tbo_votes_completed?: number
          tbo_accounts_submitted?: number
          line_accounts_submitted?: number
        }
        Relationships: []
      }
      voting_account_vote_history: {
        Row: VotingAccountVoteHistoryRow
        Insert: {
          id?: string
          account_id: string
          member_id: string
          platform: AccountPlatform
          completed_at: string
        }
        Update: {
          id?: string
          account_id?: string
          member_id?: string
          platform?: AccountPlatform
          completed_at?: string
        }
        Relationships: []
      }
      voting_account_vote_history_emails: {
        Row: VotingAccountVoteHistoryEmailRow
        Insert: {
          account_id: string
          completed_at: string
          email: string
        }
        Update: {
          account_id?: string
          completed_at?: string
          email?: string
        }
        Relationships: []
      }
      voting_account_submission_history: {
        Row: VotingAccountSubmissionHistoryRow
        Insert: {
          account_id: string
          member_id: string
          platform: AccountPlatform
          submitted_at?: string
        }
        Update: {
          account_id?: string
          member_id?: string
          platform?: AccountPlatform
          submitted_at?: string
        }
        Relationships: []
      }
      voting_account_removal_history: {
        Row: VotingAccountRemovalHistoryRow
        Insert: {
          id?: string
          account_id: string
          email: string
          platform: AccountPlatform
          removed_by?: string | null
          removed_by_username: string
          reason: VotingAccountRemovalHistoryRow['reason']
          removed_at?: string
        }
        Update: {
          id?: string
          account_id?: string
          email?: string
          platform?: AccountPlatform
          removed_by?: string | null
          removed_by_username?: string
          reason?: VotingAccountRemovalHistoryRow['reason']
          removed_at?: string
        }
        Relationships: []
      }
      leaderboard_vote_baselines: {
        Row: LeaderboardVoteBaselineRow
        Insert: {
          x_username: string
          tbo_votes?: number
          line_votes?: number
        }
        Update: {
          x_username?: string
          tbo_votes?: number
          line_votes?: number
        }
        Relationships: []
      }
      leaderboard_submission_baselines: {
        Row: LeaderboardSubmissionBaselineRow
        Insert: {
          x_username: string
          accounts_submitted?: number
        }
        Update: {
          x_username?: string
          accounts_submitted?: number
        }
        Relationships: []
      }
      voter_registration_requests: {
        Row: VoterRegistrationRequestRow
        Insert: {
          id?: string
          x_username: string
          gumberbear_answer: string
          status?: VoterRegistrationStatus
          auth_user_id?: string | null
          created_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
        }
        Update: {
          id?: string
          x_username?: string
          gumberbear_answer?: string
          status?: VoterRegistrationStatus
          auth_user_id?: string | null
          created_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      leaderboard_votes: {
        Row: {
          member_id: string | null
          member_name: string | null
          platform: AccountPlatform | null
          completed_at: string | null
          vote_count: number | null
        }
        Relationships: []
      }
      admin_leaderboard_votes: {
        Row: {
          member_id: string | null
          member_name: string | null
          account_id: string | null
          email: string | null
          platform: AccountPlatform | null
          completed_at: string | null
        }
        Relationships: []
      }
      leaderboard_submissions: {
        Row: {
          member_id: string | null
          member_name: string | null
          submitted_at: string | null
          platform: AccountPlatform | null
          account_id: string | null
        }
        Relationships: []
      }
      voting_account_submission_review: {
        Row: AccountSubmissionRequestRow & { submitter_name: string }
        Relationships: []
      }
      personal_voting_history: {
        Row: {
          id: string | null
          platform: AccountPlatform | null
          occurred_at: string | null
          status: string | null
          email: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      mark_vote_completed: {
        Args: { p_account_id: string }
        Returns: undefined
      }
      remove_voting_account: {
        Args: {
          p_account_id: string
          p_reason: VotingAccountRemovalHistoryRow['reason']
        }
        Returns: undefined
      }
      refresh_daily_line_votes: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      get_daily_voting_account_activity: {
        Args: Record<PropertyKey, never>
        Returns: {
          tbo_added_today: number
          tbo_used_today: number
          line_added_today: number
          line_used_today: number
        }[]
      }
      get_all_time_leaderboard_vote_totals: {
        Args: Record<PropertyKey, never>
        Returns: {
          tbo: number
          line: number
        }[]
      }
      get_next_voting_account_availability: {
        Args: Record<PropertyKey, never>
        Returns: string | null
      }
      complete_voter_registration_request: {
        Args: {
          p_request_id: string
          p_auth_user_id: string
          p_reviewer_id: string
        }
        Returns: undefined
      }
      delete_pending_voter_registration_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      submit_voting_account_requests: {
        Args: {
          p_emails: string[]
          p_platform: AccountPlatform
          p_notes: string
        }
        Returns: undefined
      }
      approve_voting_account_request: {
        Args: { p_request_id: string }
        Returns: string
      }
      reject_voting_account_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      approve_voting_account_submission_batch: {
        Args: { p_submission_batch_id: string }
        Returns: number
      }
      reject_voting_account_submission_batch: {
        Args: { p_submission_batch_id: string }
        Returns: number
      }
      list_voting_account_submission_batches: {
        Args: Record<PropertyKey, never>
        Returns: AccountSubmissionBatchRow[]
      }
    }
    Enums: {
      account_platform: AccountPlatform
      account_review_status: AccountReviewStatus
      member_role: MemberRole
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
