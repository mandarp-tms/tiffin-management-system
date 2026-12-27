import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { ROLES } from './utils/constants'
import { PATHS } from './routes'

import ProtectedRoute from './layouts/ProtectedRoute'
import MainLayout from './layouts/MainLayout'

import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import MyTiffinsPage from './pages/MyTiffinsPage'
import ApprovalsPage from './pages/ApprovalsPage'
import ReportsPage from './pages/ReportsPage'
import ModuleListPage from './pages/ModuleListPage'
import MyPaymentsPage from './pages/MyPaymentsPage'
import BillPaymentPage from './pages/BillPaymentPage'
import UsersPage from './pages/UsersPage'
import TiffinCentersPage from './pages/TiffinCentersPage'
import CenterPaymentsPage from './pages/CenterPaymentsPage'
import MyProfilePage from './pages/MyProfilePage'
import ModuleFormPage from './pages/ModuleFormPage'

import { useEffect, useRef } from 'react'
import { Toast } from 'primereact/toast'
import { messaging, onMessage } from './config/firebase'
import { requestNotificationPermission } from './services/pushSetup'

const App = () => {
  const { currentUser } = useAuth()
  const toast = useRef(null)

  useEffect(() => {
    requestNotificationPermission()
  }, [])

  useEffect(() => {
    if (!messaging) return

    try {
      const unsubscribe = onMessage(messaging, (payload) => {
        const { title, body } = payload.notification || {}
        if (toast.current) {
          toast.current.show({
            severity: 'info',
            summary: title,
            detail: body,
            life: 5000
          })
        }

        // Dispatch a custom event so other components (like the notification bell) can update their unseen count
        window.dispatchEvent(new Event('tms_notification_received'))
      })

      return () => {
        if (unsubscribe) unsubscribe()
      }
    } catch (err) {
      console.error('Firebase foreground messaging error:', err)
    }
  }, [])

  return (
    <>
      <Toast ref={toast} position="top-right" />
      <Routes>
        <Route
          path={PATHS.LOGIN}
          element={currentUser ? <Navigate to={PATHS.DASHBOARD} replace /> : <LoginPage />}
        />

        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path={PATHS.DASHBOARD} element={<DashboardPage />} />
            <Route path={PATHS.MY_TIFFINS} element={<MyTiffinsPage />} />
            <Route path={PATHS.APPROVALS} element={<ApprovalsPage />} />
            <Route path={PATHS.REPORTS} element={<ReportsPage />} />
            <Route path={PATHS.PRICING} element={<ModuleListPage moduleId="pricing" />} />
            <Route path={PATHS.MY_PAYMENTS} element={<MyPaymentsPage />} />
            <Route path={PATHS.BILL_PAYMENT} element={<BillPaymentPage />} />
            <Route path={PATHS.CENTER_PAYMENTS} element={<CenterPaymentsPage />} />
            <Route path={PATHS.USERS} element={<UsersPage />} />
            <Route path={PATHS.TIFFIN_CENTERS} element={<TiffinCentersPage />} />
            <Route
              path={PATHS.MY_PROFILE}
              element={currentUser?.role === ROLES.CENTER ? <MyProfilePage /> : <Navigate to={PATHS.DASHBOARD} replace />}
            />

            {/* Dynamic module routes */}
            <Route path={PATHS.MODULE_ADD_PATTERN} element={<ModuleFormPage mode='add' />} />
            <Route path={PATHS.MODULE_EDIT_PATTERN} element={<ModuleFormPage mode='edit' />} />
          </Route>
        </Route>

        <Route
          path='*'
          element={<Navigate to={currentUser ? PATHS.DASHBOARD : PATHS.LOGIN} replace />}
        />
      </Routes>
    </>
  )
}

export default App
