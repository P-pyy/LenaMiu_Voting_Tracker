import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import LoginPage from './pages/LoginPage'
import AdminLoginPage from './pages/AdminLoginPage'
import DashboardPage from './pages/DashboardPage'
import AdminPage from './pages/AdminPage'
import LeaderboardPage from './pages/LeaderboardPage'
import VoteResultsPage from './pages/VoteResultsPage'
import AccountSubmissionPage from './pages/AccountSubmissionPage'
import { RequireAdmin, RequireAuth } from './routes/ProtectedRoutes'

const BulkInboxGeneratorPage = lazy(() => import('./pages/BulkInboxGeneratorPage'))

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/dashboard/history" element={<DashboardPage />} />
            <Route path="/dashboard/leaderboard" element={<LeaderboardPage />} />
            <Route path="/dashboard/results" element={<VoteResultsPage />} />
            <Route
              path="/dashboard/submit-accounts"
              element={<AccountSubmissionPage />}
            />
            <Route element={<RequireAdmin />}>
              <Route path="/dashboard/admin" element={<AdminPage />} />
              <Route
                path="/dashboard/admin/bulk-inbox-generator"
                element={
                  <Suspense
                    fallback={
                      <main className="auth-route-message" role="status">
                        Loading Email Generator…
                      </main>
                    }
                  >
                    <BulkInboxGeneratorPage />
                  </Suspense>
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<LoginPage />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
