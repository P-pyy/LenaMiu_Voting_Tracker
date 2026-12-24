import {
  BarChart3,
  LayoutDashboard,
  LogOut,
  MailPlus,
  Menu,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/useAuth'

export default function DashboardSidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  const { profile, profileRealtimeError, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const isAdmin =
    location.pathname === '/dashboard/admin' || location.pathname === '/admin/login'
  const isLeaderboard = location.pathname === '/dashboard/leaderboard'
  const isBulkInboxGenerator =
    location.pathname === '/dashboard/admin/bulk-inbox-generator'
  const isResults = location.pathname === '/dashboard/results'
  const isAdminPanel = location.pathname === '/dashboard/admin'
  const isAdminArea = isAdmin || isLeaderboard || isBulkInboxGenerator || isResults

  const goDashboard = () => {
    setOpen(false)
    navigate('/dashboard')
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

  return (
    <>
      <button
        className="dashboard-menu-button"
        type="button"
        aria-label={open ? 'Close dashboard menu' : 'Open dashboard menu'}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>

      <aside className={open ? 'dashboard-sidebar is-open' : 'dashboard-sidebar'}>
        <button className="sidebar-brand" type="button" onClick={goDashboard}>
          <img src="/images/mascots/LenaMiu_Partylist_logo.png" alt="LenaMiu Partylist" />
        </button>

        <div className="sidebar-member">
          <img
            className="sidebar-mascot"
            src="/images/mascots/lumi-main.png"
            alt="LUMI mascot"
          />
          <strong>
            {profile?.display_name ?? `@${profile?.x_username ?? 'Member'}`}
          </strong>
          <span>{profile?.role === 'admin' ? 'Admin' : 'Team member'}</span>
        </div>

        <nav className="sidebar-nav" aria-label="Dashboard navigation">
          <button
            className={isAdminArea ? 'sidebar-link' : 'sidebar-link is-active'}
            type="button"
            aria-current={isAdminArea ? undefined : 'page'}
            onClick={goDashboard}
          >
            <LayoutDashboard size={18} aria-hidden="true" />
            <span>Dashboard</span>
          </button>
          <button
            className={isResults ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isResults ? 'page' : undefined}
            onClick={() => {
              setOpen(false)
              navigate('/dashboard/results')
            }}
          >
            <BarChart3 size={18} aria-hidden="true" />
            <span>View Results</span>
          </button>
          <button
            className={isLeaderboard ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isLeaderboard ? 'page' : undefined}
            onClick={goLeaderboard}
          >
            <Trophy size={18} aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
          <button
            className={isAdmin ? 'sidebar-link is-active' : 'sidebar-link'}
            type="button"
            aria-current={isAdmin ? 'page' : undefined}
            onClick={goAdmin}
          >
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Admin</span>
          </button>
          {profile?.role === 'admin' && (isAdminPanel || isBulkInboxGenerator) && (
            <button
              className={isBulkInboxGenerator ? 'sidebar-link is-active' : 'sidebar-link'}
              type="button"
              aria-current={isBulkInboxGenerator ? 'page' : undefined}
              onClick={goBulkInboxGenerator}
            >
              <MailPlus size={18} aria-hidden="true" />
              <span>Email Generator</span>
            </button>
          )}
        </nav>
        <button
          className="sidebar-link sidebar-logout"
          type="button"
          onClick={() => {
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
          }}
        >
          <LogOut size={18} aria-hidden="true" />
          <span>Logout</span>
        </button>
        {logoutError && (
          <p className="sidebar-error" role="alert">
            {logoutError}
          </p>
        )}
        {profileRealtimeError && (
          <p className="sidebar-error" role="alert">
            Live profile updates are unavailable: {profileRealtimeError}
          </p>
        )}
      </aside>
    </>
  )
}
