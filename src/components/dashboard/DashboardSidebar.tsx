import {
  BarChart3,
  History,
  LayoutDashboard,
  LogOut,
  MailPlus,
  Menu,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/useAuth'
import { useLanguage } from '../../contexts/LanguageContext'
import LanguageSelector from '../shared/LanguageSelector'

interface DashboardSidebarProps {
  variant?: 'default' | 'email-generator'
}

export default function DashboardSidebar({ variant = 'default' }: DashboardSidebarProps) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const location = useLocation()
  const { profile, profileRealtimeError, signOut } = useAuth()
  const isEmailGeneratorVariant = variant === 'email-generator'
  const [open, setOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const isAdmin =
    location.pathname === '/dashboard/admin' || location.pathname === '/admin/login'
  const isLeaderboard = location.pathname === '/dashboard/leaderboard'
  const isBulkInboxGenerator =
    location.pathname === '/dashboard/admin/bulk-inbox-generator'
  const isResults = location.pathname === '/dashboard/results'
  const isHistory = location.pathname === '/dashboard/history'
  const isAccountSubmission = location.pathname === '/dashboard/submit-accounts'
  const isAdminPanel = location.pathname === '/dashboard/admin'
  const isAdminArea =
    isAdmin || isLeaderboard || isBulkInboxGenerator || isResults || isAccountSubmission

  const goDashboard = () => {
    setOpen(false)
    navigate('/dashboard')
  }

  const goResults = () => {
    setOpen(false)
    navigate('/dashboard/results')
  }

  const goHistory = () => {
    setOpen(false)
    navigate('/dashboard/history')
  }

  const goAccountSubmission = () => {
    setOpen(false)
    navigate('/dashboard/submit-accounts')
  }

  const goAdmin = () => {
    setOpen(false)
    navigate('/admin/login')
  }

  const goLeaderboard = () => {
    setOpen(false)
    navigate('/dashboard/leaderboard')
  }

  const goBulkInboxGenerator = () => {
    setOpen(false)
    navigate('/dashboard/admin/bulk-inbox-generator')
  }

  const signOutAndRedirect = () => {
    setOpen(false)
    setLogoutError('')
    void signOut()
      .then(() => navigate('/'))
      .catch((signOutFailure: unknown) => {
        setLogoutError(
          signOutFailure instanceof Error
            ? signOutFailure.message
            : 'Unable to sign out.',
        )
      })
  }

  const sidebarIcon = (asset: string, fallback: ReactNode) =>
    isEmailGeneratorVariant ? (
      <img
        className="sidebar-design-icon"
        src={`/images/email-generator/${asset}.svg`}
        alt=""
      />
    ) : (
      fallback
    )

  return (
    <>
      <header className="dashboard-mobile-header">
        <div className="dashboard-mobile-member">
          <img
            src={
              isEmailGeneratorVariant
                ? '/images/email-generator/lumi-tea-mascot.png'
                : '/images/mascots/lumi-main.png'
            }
            alt=""
          />
          <div>
            <strong>
              {profile?.display_name ?? `@${profile?.x_username ?? 'Member'}`}
            </strong>
            <span>{profile?.role === 'admin' ? t('Admin') : t('Member')}</span>
          </div>
        </div>
        {!isAdmin && !isEmailGeneratorVariant && (
          <button
            className={
              isAccountSubmission
                ? 'dashboard-mobile-submit is-active'
                : 'dashboard-mobile-submit'
            }
            type="button"
            aria-label={t('Submit Accounts')}
            aria-current={isAccountSubmission ? 'page' : undefined}
            onClick={goAccountSubmission}
          >
            <MailPlus size={15} aria-hidden="true" />
            <span>{t('Submit')}</span>
          </button>
        )}
        <button
          className="dashboard-mobile-logout"
          type="button"
          aria-label={t('Log out from Dashboard')}
          title={t('Logout')}
          onClick={signOutAndRedirect}
        >
          <LogOut size={16} aria-hidden="true" />
        </button>
        {logoutError && (
          <p className="dashboard-mobile-error" role="alert">
            {t(logoutError)}
          </p>
        )}
      </header>

      <button
        className="dashboard-menu-button"
        type="button"
        aria-label={t(open ? 'Close dashboard menu' : 'Open dashboard menu')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>

      <aside
        className={[
          'dashboard-sidebar',
          open && 'is-open',
          isEmailGeneratorVariant && 'email-generator-sidebar',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <button className="sidebar-brand" type="button" onClick={goDashboard}>
          <img
            src={
              isEmailGeneratorVariant
                ? '/images/email-generator/partylist-logo.png'
                : '/images/mascots/LenaMiu_Partylist_logo.png'
            }
            alt={t('LenaMiu Partylist')}
          />
        </button>
        {!isEmailGeneratorVariant && (
          <div className="sidebar-language-selector">
            <LanguageSelector />
          </div>
        )}

        <div className="sidebar-member">
          <img
            className="sidebar-mascot"
            src={
              isEmailGeneratorVariant
                ? '/images/email-generator/lumi-tea-mascot.png'
                : '/images/mascots/lumi-main.png'
            }
            alt={t('LUMI mascot')}
          />
          <strong>
            {isEmailGeneratorVariant && profile?.x_username
              ? `@${profile.x_username}`
              : (profile?.display_name ?? `@${profile?.x_username ?? 'Member'}`)}
          </strong>
          <span>{profile?.role === 'admin' ? t('Admin') : t('Team member')}</span>
        </div>

        <nav className="sidebar-nav" aria-label={t('Dashboard navigation')}>
          <button
            className={
              isAdminArea || isHistory ? 'sidebar-link' : 'sidebar-link is-active'
            }
            type="button"
            aria-current={isAdminArea || isHistory ? undefined : 'page'}
            onClick={goDashboard}
          >
            {sidebarIcon(
              'nav-dashboard',
              <LayoutDashboard size={18} aria-hidden="true" />,
            )}
            <span>{t('Dashboard')}</span>
          </button>
          {!isAdmin && !isEmailGeneratorVariant && (
            <button
              className={isHistory ? 'sidebar-link is-active' : 'sidebar-link'}
              type="button"
              aria-current={isHistory ? 'page' : undefined}
              onClick={goHistory}
            >
              {sidebarIcon('nav-dashboard', <History size={18} aria-hidden="true" />)}
              <span>{t('Voting History')}</span>
            </button>
          )}
          <button
            className={isResults ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isResults ? 'page' : undefined}
            onClick={goResults}
          >
            {sidebarIcon('nav-results', <BarChart3 size={18} aria-hidden="true" />)}
            <span>{t('View Results')}</span>
          </button>
          <button
            className={isLeaderboard ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isLeaderboard ? 'page' : undefined}
            onClick={goLeaderboard}
          >
            {sidebarIcon('nav-leaderboard', <Trophy size={18} aria-hidden="true" />)}
            <span>{t('Leaderboard')}</span>
          </button>
          {!isAdmin && !isEmailGeneratorVariant && (
            <button
              className={isAccountSubmission ? 'sidebar-link is-active' : 'sidebar-link'}
              type="button"
              aria-current={isAccountSubmission ? 'page' : undefined}
              onClick={goAccountSubmission}
            >
              {sidebarIcon(
                'nav-email-generator',
                <MailPlus size={18} aria-hidden="true" />,
              )}
              <span>{t('Submit Accounts')}</span>
            </button>
          )}
          <button
            className={isAdmin ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isAdmin ? 'page' : undefined}
            onClick={goAdmin}
          >
            {sidebarIcon('nav-admin', <ShieldCheck size={18} aria-hidden="true" />)}
            <span>{t('Admin')}</span>
          </button>
          {profile?.role === 'admin' && (isAdminPanel || isBulkInboxGenerator) && (
            <button
              className={isBulkInboxGenerator ? 'sidebar-link is-active' : 'sidebar-link'}
              type="button"
              aria-current={isBulkInboxGenerator ? 'page' : undefined}
              onClick={goBulkInboxGenerator}
            >
              {sidebarIcon(
                'nav-email-generator',
                <MailPlus size={18} aria-hidden="true" />,
              )}
              <span>{t('Email Generator')}</span>
            </button>
          )}
        </nav>
        <button
          className="sidebar-link sidebar-logout"
          type="button"
          onClick={signOutAndRedirect}
        >
          {sidebarIcon('logout', <LogOut size={18} aria-hidden="true" />)}
          <span>{t('Logout')}</span>
        </button>
        {logoutError && (
          <p className="sidebar-error" role="alert">
            {t(logoutError)}
          </p>
        )}
        {profileRealtimeError && (
          <p className="sidebar-error" role="alert">
            {t('Live profile updates are unavailable: {error}', {
              error: t(profileRealtimeError),
            })}
          </p>
        )}
      </aside>

      <nav className="dashboard-mobile-nav" aria-label={t('Mobile primary navigation')}>
        <button
          className={
            !isAdminArea && !isLeaderboard && !isResults && !isAccountSubmission
              ? 'is-active'
              : ''
          }
          type="button"
          aria-label={t('Open Dashboard')}
          aria-current={
            !isAdminArea && !isLeaderboard && !isResults && !isAccountSubmission
              ? 'page'
              : undefined
          }
          onClick={goDashboard}
        >
          <LayoutDashboard size={16} aria-hidden="true" />
          <span>{t('Dashboard')}</span>
        </button>
        <button
          className={isResults ? 'is-active' : ''}
          type="button"
          aria-label={t('Open Results')}
          aria-current={isResults ? 'page' : undefined}
          onClick={goResults}
        >
          <BarChart3 size={16} aria-hidden="true" />
          <span>{t('Results')}</span>
        </button>
        <button
          className={isLeaderboard ? 'is-active' : ''}
          type="button"
          aria-label={t('Open Leaderboard')}
          aria-current={isLeaderboard ? 'page' : undefined}
          onClick={goLeaderboard}
        >
          <Trophy size={16} aria-hidden="true" />
          <span>{t('Leaderboard')}</span>
        </button>
        <button
          className={isAdmin || isBulkInboxGenerator ? 'is-active' : ''}
          type="button"
          aria-label={t('Open Admin')}
          aria-current={isAdmin || isBulkInboxGenerator ? 'page' : undefined}
          onClick={goAdmin}
        >
          <ShieldCheck size={16} aria-hidden="true" />
          <span>{t('Admin')}</span>
        </button>
      </nav>
    </>
  )
}
