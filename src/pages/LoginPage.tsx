import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import LoginHeader from '../components/layout/LoginHeader'
import FantasyBackground from '../components/shared/FantasyBackground'
import VerificationCard from '../components/ui/VerificationCard'
import { useAuth } from '../contexts/useAuth'

export default function LoginPage() {
  const navigate = useNavigate()
  const { loading, session, profile } = useAuth()

  useEffect(() => {
    if (!loading && session && profile) navigate('/dashboard', { replace: true })
  }, [loading, session, profile, navigate])

  return (
    <main className="lumi-portal">
      <FantasyBackground />
      <div className="portal-grid">
        <LoginHeader />
        <VerificationCard />
      </div>
    </main>
  )
}
