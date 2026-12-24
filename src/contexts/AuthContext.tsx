import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthState } from './auth-context'
import { AuthContext } from './auth-context'
import { getAuthEmailForUsername } from '../services/auth'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { subscribeToRealtimeChanges } from '../services/realtime'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(() => ({
    session: null,
    profile: null,
    loading: isSupabaseConfigured,
    error: '',
  }))
  const [profileRealtimeError, setProfileRealtimeError] = useState('')

  useEffect(() => {
    if (!supabase) return

    let mounted = true
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setAuthState((current) => {
        if (!nextSession) {
          setProfileRealtimeError('')
          return { session: null, profile: null, loading: false, error: '' }
        }
        const sameUser = current.session?.user.id === nextSession.user.id
        return {
          session: nextSession,
          profile: sameUser ? current.profile : null,
          loading: sameUser ? current.loading : true,
          error: '',
        }
      })
    })

    void supabase.auth
      .getSession()
      .then(({ data: result, error: sessionError }) => {
        if (!mounted) return
        setAuthState((current) => {
          const sameUser = current.session?.user.id === result.session?.user.id
          return {
            session: result.session,
            profile: sameUser ? current.profile : null,
            loading: Boolean(result.session),
            error: sessionError?.message ?? '',
          }
        })
      })
      .catch((sessionError: unknown) => {
        if (!mounted) return
        setAuthState((current) => ({
          ...current,
          loading: false,
          error:
            sessionError instanceof Error
              ? sessionError.message
              : 'Unable to restore your sign-in session.',
        }))
      })

    return () => {
      mounted = false
      data.subscription.unsubscribe()
    }
  }, [])

  const session = authState.session

  useEffect(() => {
    const client = supabase
    if (!client || !session) return

    let mounted = true
    let requestId = 0
    setProfileRealtimeError('')

    const refreshProfile = async () => {
      const currentRequestId = ++requestId
      try {
        const { data: profile, error: profileError } = await client
          .from('profiles')
          .select(
            'id, x_username, display_name, gumberbear_answer, role, is_approved, last_seen_at',
          )
          .eq('id', session.user.id)
          .maybeSingle()
        if (profileError) throw profileError
        if (!mounted || currentRequestId !== requestId) return
        if (!profile) {
          setAuthState((current) =>
            current.session?.user.id !== session.user.id
              ? current
              : {
                  ...current,
                  profile: null,
                  loading: false,
                  error: 'This login is not linked to an approved team profile.',
                },
          )
          return
        }
        setProfileRealtimeError('')
        setAuthState((current) =>
          current.session?.user.id !== session.user.id
            ? current
            : { ...current, profile, loading: false, error: '' },
        )
      } catch (profileError: unknown) {
        if (!mounted || currentRequestId !== requestId) return
        const message =
          profileError instanceof Error
            ? profileError.message
            : 'Unable to load your team profile.'
        if (currentRequestId === 1) {
          setAuthState((current) =>
            current.session?.user.id !== session.user.id
              ? current
              : {
                  ...current,
                  profile: null,
                  loading: false,
                  error: message,
                },
          )
        } else {
          setProfileRealtimeError(message)
        }
      }
    }

    void refreshProfile()
    const unsubscribe = subscribeToRealtimeChanges(
      `auth-profile-${session.user.id}`,
      ['profiles'],
      () => void refreshProfile(),
      (status, error) => {
        if (!mounted) return
        setProfileRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') void refreshProfile()
      },
      { table: 'profiles', column: 'id', value: session.user.id },
    )

    return () => {
      mounted = false
      requestId += 1
      unsubscribe()
    }
  }, [session])

  const signIn = useCallback(async (username: string, securityCode: string) => {
    if (!supabase) throw new Error('Supabase is not configured for this application.')
    if (!securityCode.trim()) throw new Error('Enter your security code.')

    const email = getAuthEmailForUsername(username)
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: securityCode,
    })
    if (signInError) throw signInError

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, is_approved')
      .eq('id', data.user.id)
      .maybeSingle()

    if (profileError || !profile) {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
      if (profileError) throw profileError
      throw new Error('This login is not linked to a team profile.')
    }

    if (profile.role === 'member' && !profile.is_approved) {
      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError
      throw new Error(
        'Your voter account is awaiting admin approval. You can sign in after it is approved.',
      )
    }
  }, [])

  const signOut = useCallback(async () => {
    if (!supabase) return
    if (authState.profile) {
      await supabase
        .from('profiles')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('id', authState.profile.id)
    }
    const { error: signOutError } = await supabase.auth.signOut()
    if (signOutError) throw signOutError
  }, [authState.profile])

  const value = useMemo(
    () => ({
      ...authState,
      configured: isSupabaseConfigured,
      profileRealtimeError,
      signIn,
      signOut,
    }),
    [authState, profileRealtimeError, signIn, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
