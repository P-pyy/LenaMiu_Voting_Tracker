import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import VerificationCard from '../components/ui/VerificationCard'

export default function AdminLoginPage() {
  return (
    <main className="dashboard-shell admin-login-shell">
      <DashboardSidebar />
      <section className="admin-login-main">
        <VerificationCard mode="admin" />
      </section>
    </main>
  )
}
