import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { MemberProfile } from '../types/dashboard'

export interface AuthContextValue {
  session: Session | null
  profile: MemberProfile | null
  loading: boolean
  configured: boolean
  error: string
  profileRealtimeError: string
  signIn: (username: string, securityCode: string) => Promise<void>
  signOut: () => Promise<void>
}

interface AuthState {
  session: Session | null
  profile: MemberProfile | null
  loading: boolean
  error: string
}

export const AuthContext = createContext<AuthContextValue | null>(null)
export type { AuthState }
