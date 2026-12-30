export type AccountPlatform = 'tbo' | 'line'
export type AccountReviewStatus = 'pending' | 'active' | 'rejected'
export type AccountRemovalReason =
  'wrong_password' | 'already_voted' | 'error_account' | 'verification_code_required'
export type AccountSubmissionStatus = 'pending' | 'approved' | 'rejected'
export type MemberRole = 'member' | 'admin'
export type VoterRegistrationStatus = 'pending' | 'verified'

export const accountRemovalReasons: Record<
  AccountPlatform,
  readonly { value: AccountRemovalReason; label: string }[]
> = {
  tbo: [
    { value: 'wrong_password', label: 'Wrong password' },
    { value: 'already_voted', label: 'Already voted' },
  ],
  line: [
    { value: 'wrong_password', label: 'Wrong password' },
    { value: 'error_account', label: 'Error account' },
    { value: 'verification_code_required', label: 'Need a verification code' },
  ],
}

export const accountRemovalReasonLabels: Record<AccountRemovalReason, string> = {
  wrong_password: 'Wrong password',
  already_voted: 'Already voted',
  error_account: 'Error account',
  verification_code_required: 'Need a verification code',
}

export interface VotingAccount {
  id: string
  email: string
  platform: AccountPlatform
  review_status: AccountReviewStatus
  vote_completed: boolean
  notes: string
  created_at: string
}

export type VotingAccountListItem = Pick<
  VotingAccount,
  'id' | 'email' | 'platform' | 'review_status' | 'vote_completed'
>

export interface RemovedVotingAccount {
  id: string
  account_id: string
  email: string
  platform: AccountPlatform
  removed_by_username: string
  reason: AccountRemovalReason
  removed_at: string
}

export interface VotingAccountTotals {
  total_accounts: number
  tbo_votes_completed: number
  tbo_accounts_submitted: number
  line_accounts_submitted: number
}

export interface VotingAccountSummary extends VotingAccountTotals {
  line_votes_completed: number
  remaining_votes: number
}

export interface AccountSubmissionRequest {
  id: string
  submitted_by: string
  email: string
  platform: AccountPlatform
  notes: string
  status: AccountSubmissionStatus
  created_at: string
  reviewed_by: string | null
  reviewed_at: string | null
  voting_account_id: string | null
  submitter_name?: string
}

export interface AccountSubmissionBatch {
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

export interface MemberProfile {
  id: string
  x_username: string
  display_name: string
  gumberbear_answer: string
  role: MemberRole
  is_approved: boolean
}

export interface VoterRegistrationRequest {
  id: string
  x_username: string
  gumberbear_answer: string
  status: VoterRegistrationStatus
  auth_user_id: string | null
  created_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export type PendingVoterRegistration = Pick<
  VoterRegistrationRequest,
  'id' | 'x_username' | 'gumberbear_answer' | 'created_at'
>

export interface ApprovedVoterAccount {
  id: string
  x_username: string
  display_name: string
  created_at: string
}
