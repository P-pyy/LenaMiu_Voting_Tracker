import { useState } from 'react'
import type { FormEvent } from 'react'
import { Crown, Eye, EyeOff, LockKeyhole, LogIn, Mail, Shield, Star } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/useAuth'
import { submitVoterRegistration } from '../../services/voterRegistrations'

interface VerificationCardProps {
  mode?: 'member' | 'admin'
}

export default function VerificationCard({ mode = 'member' }: VerificationCardProps) {
  const navigate = useNavigate()
  const { signIn, configured, error: authError, session, profile } = useAuth()
  const isAdminLogin = mode === 'admin'
  const [username, setUsername] = useState('')
  const [gumberbearAnswer, setGumberbearAnswer] = useState('')
  const [securityCode, setSecurityCode] = useState('')
  const [isSigningUp, setIsSigningUp] = useState(false)
  const [showCode, setShowCode] = useState(false)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setStatusMessage('')

    if (
      !username.trim() ||
      (isSigningUp && !gumberbearAnswer.trim()) ||
      (!isSigningUp && !securityCode)
    ) {
      setError(
        isSigningUp
          ? 'Enter your X username and Gumberbear answer.'
          : 'Enter your X username and security code.',
      )
      return
    }

    if (!configured) {
      setError(
        'Supabase is not configured. Add the project URL and public key to .env.local.',
      )
      return
    }

    setSubmitting(true)
    try {
      if (isSigningUp) {
        await submitVoterRegistration(username, gumberbearAnswer)
        setGumberbearAnswer('')
        setStatusMessage(
          'Please wait for an admin to verify your account. If approved, the admin will send you a security code to sign in.',
        )
      } else {
        await signIn(username, securityCode)
        setSecurityCode('')
        navigate(isAdminLogin ? '/dashboard/admin' : '/dashboard', {
          replace: true,
        })
      }
    } catch (authFailure: unknown) {
      setError(
        authFailure instanceof Error
          ? authFailure.message
          : isSigningUp
            ? 'Unable to create your voter account.'
            : 'Unable to verify your username and security code.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const feedback = error || authError

  return (
    <section
      className={
        isAdminLogin
          ? 'verification-card admin-login-card'
          : 'verification-card portal-login-card'
      }
      aria-labelledby="verification-title"
    >
      <div
        className={
          isAdminLogin
            ? 'card-heading admin-login-heading'
            : 'card-heading portal-login-heading'
        }
      >
        <span className="verification-card-bow" aria-hidden="true">
          <span />
        </span>
        <div className="verification-card-emblem" aria-hidden="true">
          <Star
            className="verification-card-star verification-card-star-left"
            size={22}
          />
          <span className="verification-card-shield">
            <Shield size={66} strokeWidth={1.8} />
            <Crown size={25} strokeWidth={2.4} />
          </span>
          <Star
            className="verification-card-star verification-card-star-right"
            size={22}
          />
        </div>
        {isAdminLogin ? (
          <h1 id="verification-title">Admin Login</h1>
        ) : (
          <h1 id="verification-title">
            {isSigningUp ? 'Create Voter Account' : 'Login'}
          </h1>
        )}
        {(isAdminLogin || isSigningUp) && (
          <p>
            {isAdminLogin
              ? 'Access your admin panel'
              : 'Register as a voter. An admin must approve your account.'}
          </p>
        )}
        {!isAdminLogin && !isSigningUp && (
          <p>Use the unique security code issued by your admin.</p>
        )}
      </div>

      <form
        className={
          isAdminLogin
            ? 'verification-form admin-login-form'
            : 'verification-form portal-login-form'
        }
        onSubmit={handleSubmit}
        noValidate
      >
        {isAdminLogin && session && profile?.role !== 'admin' && (
          <p className="admin-login-notice" role="status">
            You&apos;re signed in as a team member. Enter an admin account to continue.
          </p>
        )}
        <div className="field-group">
          <label
            className={
              isAdminLogin || !isSigningUp ? 'verification-visually-hidden' : undefined
            }
            htmlFor="username"
          >
            X (Twitter) Username
          </label>
          <div
            className={
              isAdminLogin
                ? 'input-shell admin-login-input-shell'
                : 'input-shell portal-login-input-shell'
            }
          >
            {isAdminLogin ? (
              <Mail className="admin-login-input-icon" size={20} aria-hidden="true" />
            ) : (
              <span aria-hidden="true">@</span>
            )}
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder={isAdminLogin ? 'Enter your X username' : 'Enter your username'}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              aria-describedby={feedback ? 'verification-error' : undefined}
            />
          </div>
        </div>

        {isSigningUp && (
          <div className="field-group">
            <label htmlFor="gumberbear-answer">
              How long have you been a Gumberbear?
            </label>
            <div className="input-shell">
              <input
                id="gumberbear-answer"
                name="gumberbearAnswer"
                type="text"
                autoComplete="off"
                maxLength={160}
                value={gumberbearAnswer}
                onChange={(event) => setGumberbearAnswer(event.target.value)}
                aria-describedby={feedback ? 'verification-error' : undefined}
                required
              />
            </div>
          </div>
        )}

        {!isSigningUp && (
          <div className="field-group">
            <label
              className={
                isAdminLogin || !isSigningUp ? 'verification-visually-hidden' : undefined
              }
              htmlFor="security-code"
            >
              Security Code
            </label>
            <div
              className={
                isAdminLogin
                  ? 'input-shell admin-login-input-shell'
                  : 'input-shell portal-login-input-shell'
              }
            >
              <LockKeyhole className="input-icon" size={17} aria-hidden="true" />
              <input
                id="security-code"
                name="securityCode"
                type={showCode ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder={
                  isAdminLogin
                    ? 'Enter your security code'
                    : 'Enter your owner-issued code'
                }
                value={securityCode}
                onChange={(event) => setSecurityCode(event.target.value)}
                aria-describedby={feedback ? 'verification-error' : undefined}
              />
              <button
                className="visibility-button"
                type="button"
                aria-label={showCode ? 'Hide security code' : 'Show security code'}
                aria-pressed={showCode}
                onClick={() => setShowCode((visible) => !visible)}
              >
                {showCode ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
        )}

        {feedback && (
          <p className="verification-error" id="verification-error" role="alert">
            {feedback}
          </p>
        )}
        {statusMessage && (
          <p className="verification-status-message" role="status">
            {statusMessage}
          </p>
        )}

        <button
          className={
            isAdminLogin
              ? 'verify-button admin-login-submit'
              : 'verify-button portal-login-submit'
          }
          type="submit"
          disabled={submitting}
        >
          {!isSigningUp && <LogIn size={20} aria-hidden="true" />}
          <span>
            {submitting
              ? isSigningUp
                ? 'Verifying…'
                : 'Verifying…'
              : isAdminLogin
                ? 'Login'
                : isSigningUp
                  ? 'Verify Account'
                  : 'Login'}
          </span>
        </button>

        {!isAdminLogin && (
          <p className="authorized-note">
            <LockKeyhole size={13} aria-hidden="true" />
            {isSigningUp
              ? 'Voter access only; admin approval required.'
              : 'Authorized team members only.'}
          </p>
        )}
      </form>
      {!isAdminLogin && (
        <p className="verification-mode-switch">
          {isSigningUp ? 'Already registered?' : 'New voter?'}{' '}
          <button
            type="button"
            onClick={() => {
              setIsSigningUp((current) => !current)
              setError('')
              setStatusMessage('')
              setGumberbearAnswer('')
              setSecurityCode('')
            }}
          >
            {isSigningUp ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      )}
    </section>
  )
}
