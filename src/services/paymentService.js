import apiClient from '../utils/apiClient'
import * as mockStore from '../mock/paymentsData'

// Toggle mock mode via VITE_USE_MOCK_PAYMENTS=true in .env if backend is not running yet
const USE_MOCK = import.meta.env.VITE_USE_MOCK_PAYMENTS === 'true'

export const getPayment = async (userId, centerId, month, year) => {
    if (USE_MOCK) {
        return mockStore.getMockBill(userId, centerId, month, year)
    }
    const res = await apiClient.get('/payments', { params: { userId, centerId, month, year } })
    return res?.data
}

export const getPaymentCount = async (centerId, month = '', userId = null) => {
    if (USE_MOCK) {
        const submissions = await mockStore.getMockSubmissions({ userId, centerId, status: 'pending' })
        const verifyingAmount = submissions.reduce((sum, s) => sum + (Number(s.amount) || 0), 0)
        return { verifyingAmount }
    }
    const res = await apiClient.get('/payments/count', { params: { centerId, month } })
    return res?.data || {}
}

export const getPaymentInfo = async (userId, centerId) => {
    if (USE_MOCK) {
        const [billInfo, upiConfig] = await Promise.all([
            mockStore.getMockPendingBillInfo(userId, centerId),
            mockStore.getMockUpiConfig(centerId),
        ])
        return {
            ...billInfo,
            center: upiConfig,
        }
    }
    const res = await apiClient.get('/payments/bill-info', { params: { userId, centerId } })
    return res?.data
}

export const submitPayment = async (payload) => {
    if (USE_MOCK) {
        return mockStore.submitMockPayment(payload)
    }
    const res = await apiClient.post('/payments/submit', payload)
    return res?.data
}

export const getSubmissions = async (params) => {
    if (USE_MOCK) {
        return mockStore.getMockSubmissions(params)
    }
    const res = await apiClient.get('/payments/submissions', { params })
    return res?.data
}

export const confirmSubmission = async (txnId, reviewerName, paymentId = null) => {
    if (USE_MOCK) {
        return mockStore.confirmMockSubmission(txnId, reviewerName)
    }
    const url = paymentId
        ? `/payments/${paymentId}/transactions/${txnId}/confirm`
        : `/payments/submissions/${txnId}/confirm`
    const res = await apiClient.post(url)
    return res?.data
}

export const rejectSubmission = async (txnId, reason, reviewerName, paymentId = null) => {
    if (USE_MOCK) {
        return mockStore.rejectMockSubmission(txnId, reason, reviewerName)
    }
    const url = paymentId
        ? `/payments/${paymentId}/transactions/${txnId}/reject`
        : `/payments/submissions/${txnId}/reject`
    const res = await apiClient.post(url, { reason })
    return res?.data
}

export const getCenterUpiConfig = async (centerId) => {
    if (USE_MOCK) {
        return mockStore.getMockUpiConfig(centerId)
    }
    const res = await apiClient.get(`/tiffin-centers/${centerId}/upi-config`)
    return res?.data
}

export const updateCenterUpiConfig = async (centerId, updates) => {
    if (USE_MOCK) {
        return mockStore.updateMockUpiConfig(updates)
    }
    const res = await apiClient.put(`/tiffin-centers/${centerId}/upi-config`, updates)
    return res?.data
}

export const getCenterLedger = async (centerId) => {
    if (USE_MOCK) {
        return mockStore.getMockCenterLedger(centerId)
    }
    const res = await apiClient.get(`/payments/center/${centerId}`)
    return res?.data
}

export const getPaymentsByCenter = async (centerId) => {
    if (USE_MOCK) {
        return mockStore.getMockCenterLedger(centerId)
    }
    const res = await apiClient.get(`/payments/center/${centerId}`)
    return res?.data
}

export const recordPayment = async (payload) => {
    const res = await apiClient.post('/payments', payload)
    return res?.data
}

export const getTransactions = async (paymentId) => {
    const res = await apiClient.get(`/payments/${paymentId}/transactions`)
    return res?.data
}

export const calculateTotalDue = async (userId, centerId, month, year) => {
    const payment = await getPayment(userId, centerId, month, year)
    return payment?.totalDue || 0
}
