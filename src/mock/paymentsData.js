// Mock Data Store for Payments & Submissions
// Uses localStorage so user actions (submitting, confirming, rejecting) persist across refreshes!

const STORAGE_KEYS = {
    UPI_CONFIG: 'tms_mock_upi_config',
    BILLS: 'tms_mock_bills',
    SUBMISSIONS: 'tms_mock_submissions',
    LEDGER: 'tms_mock_ledger',
}

const DEFAULT_UPI_CONFIG = {
    centerId: 1,
    centerName: 'Annapurna Tiffin Center',
    upiId: 'annapurnatiffins@okhdfcbank',
    payeeName: 'Annapurna Tiffin Service',
    phone: '9876543210',
    allowPartialPayments: true,
}

const DEFAULT_BILLS = {
    '3_1_2026_11': {
        userId: 3,
        userName: 'Rahul Sharma',
        centerId: 1,
        periodMonth: 11,
        periodYear: 2026,
        totalDue: 2400,
        amountPaid: 900,
        balanceDue: 1500,
        status: 'partial',
        transactions: [
            {
                id: 1001,
                amount: 900,
                method: 'upi',
                reference: '430512876543',
                paidAt: '2026-11-05T10:15:00Z',
                note: 'Advance installment',
                recordedBy: 'Center Admin',
            },
        ],
    },
    '3_1_2026_10': {
        userId: 3,
        userName: 'Rahul Sharma',
        centerId: 1,
        periodMonth: 10,
        periodYear: 2026,
        totalDue: 2800,
        amountPaid: 2800,
        balanceDue: 0,
        status: 'paid',
        transactions: [
            {
                id: 1000,
                amount: 2800,
                method: 'upi',
                reference: '429817654321',
                paidAt: '2026-10-31T18:00:00Z',
                note: 'Full month settlement',
                recordedBy: 'Center Admin',
            },
        ],
    },
}

const DEFAULT_SUBMISSIONS = [
    {
        id: 101,
        userId: 3,
        userName: 'Rahul Sharma',
        userAvatar: 'RS',
        centerId: 1,
        periodMonth: 11,
        periodYear: 2026,
        amount: 1500,
        utr: '432198765432',
        app: 'Google Pay',
        status: 'pending', // 'pending' | 'confirmed' | 'rejected'
        createdAt: new Date(Date.now() - 35 * 60 * 1000).toISOString(), // 35 mins ago
        note: 'Remaining balance cleared via GPay',
        rejectReason: null,
    },
    {
        id: 102,
        userId: 4,
        userName: 'Sneha Patil',
        userAvatar: 'SP',
        centerId: 1,
        periodMonth: 11,
        periodYear: 2026,
        amount: 750,
        utr: '432187654321',
        app: 'PhonePe',
        status: 'pending',
        createdAt: new Date(Date.now() - 110 * 60 * 1000).toISOString(), // ~2 hrs ago
        note: 'Paid half month advance',
        rejectReason: null,
    },
    {
        id: 99,
        userId: 3,
        userName: 'Rahul Sharma',
        userAvatar: 'RS',
        centerId: 1,
        periodMonth: 11,
        periodYear: 2026,
        amount: 500,
        utr: '123456789012',
        app: 'Paytm',
        status: 'rejected',
        createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
        reviewedAt: new Date(Date.now() - 46 * 3600 * 1000).toISOString(),
        note: 'Initial attempt',
        rejectReason: 'UTR reference not found in bank statement. Please verify and resubmit.',
    },
]

const DEFAULT_LEDGER = [
    {
        userId: 3,
        userName: 'Rahul Sharma',
        avatar: 'RS',
        phone: '9822012345',
        totalDue: 2400,
        amountPaid: 900,
        balanceDue: 1500,
        status: 'partial',
    },
    {
        userId: 4,
        userName: 'Sneha Patil',
        avatar: 'SP',
        phone: '9822054321',
        totalDue: 2500,
        amountPaid: 1250,
        balanceDue: 1250,
        status: 'partial',
    },
    {
        userId: 5,
        userName: 'Priya Mehta',
        avatar: 'PM',
        phone: '9822098765',
        totalDue: 2100,
        amountPaid: 2100,
        balanceDue: 0,
        status: 'paid',
    },
    {
        userId: 6,
        userName: 'Rohan Kulkarni',
        avatar: 'RK',
        phone: '9822011223',
        totalDue: 1800,
        amountPaid: 0,
        balanceDue: 1800,
        status: 'unpaid',
    },
    {
        userId: 7,
        userName: 'Amit Verma',
        avatar: 'AV',
        phone: '9822033445',
        totalDue: 2200,
        amountPaid: 2200,
        balanceDue: 0,
        status: 'paid',
    },
]

// Storage access helpers
const getStored = (key, fallback) => {
    try {
        const item = localStorage.getItem(key)
        return item ? JSON.parse(item) : fallback
    } catch {
        return fallback
    }
}

const setStored = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value))
    } catch (e) {
        console.error('Failed to save to localStorage:', e)
    }
}

// ─────────────────────────────────────────────────────────────
// EXPORTED MOCK SERVICE METHODS
// ─────────────────────────────────────────────────────────────

export const getMockUpiConfig = async (centerId = 1) => {
    const configs = getStored(STORAGE_KEYS.UPI_CONFIG, DEFAULT_UPI_CONFIG)
    return { ...configs, centerId }
}

export const updateMockUpiConfig = async (updates) => {
    const current = getStored(STORAGE_KEYS.UPI_CONFIG, DEFAULT_UPI_CONFIG)
    const updated = {
        ...current,
        ...updates,
        centerName: updates.centerName ?? updates.name ?? current.centerName,
    }
    setStored(STORAGE_KEYS.UPI_CONFIG, updated)
    return updated
}

export const getMockPendingBillInfo = async (userId = 3, centerId = 1) => {
    const bills = getStored(STORAGE_KEYS.BILLS, DEFAULT_BILLS)
    const months = Object.values(bills)
        .filter(b => Number(b.userId) === Number(userId) && Number(b.centerId) === Number(centerId))
        .map(b => {
            const pendingAmount = Math.max(0, Number(b.balanceDue ?? ((b.totalDue || 0) - (b.amountPaid || 0))))
            const label = new Date(b.periodYear, b.periodMonth - 1, 1).toLocaleString('en-IN', {
                month: 'long',
                year: 'numeric',
            })
            return {
                month: b.periodMonth,
                year: b.periodYear,
                label,
                pending_amount: pendingAmount,
            }
        })
        .filter(m => m.pending_amount > 0)
        .sort((a, b) => (b.year - a.year) || (b.month - a.month))

    const totalPendingAmount = months.reduce((sum, m) => sum + m.pending_amount, 0)

    return {
        total_pending_amount: totalPendingAmount,
        months,
    }
}

export const getMockBill = async (userId = 3, centerId = 1, month = 11, year = 2026) => {
    const bills = getStored(STORAGE_KEYS.BILLS, DEFAULT_BILLS)
    const key = `${userId}_${centerId}_${year}_${month}`
    
    if (bills[key]) {
        return bills[key]
    }
    
    // Default fallback calculation if no entry exists
    return {
        userId,
        centerId,
        periodMonth: month,
        periodYear: year,
        totalDue: 2200,
        amountPaid: 0,
        balanceDue: 2200,
        status: 'unpaid',
        transactions: [],
    }
}

export const getMockSubmissions = async ({ userId = null, centerId = 1, status = null } = {}) => {
    let list = getStored(STORAGE_KEYS.SUBMISSIONS, DEFAULT_SUBMISSIONS)
    
    if (userId) {
        list = list.filter(s => Number(s.userId) === Number(userId))
    }
    if (centerId) {
        list = list.filter(s => Number(s.centerId) === Number(centerId))
    }
    if (status) {
        list = list.filter(s => s.status === status)
    }
    
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

export const submitMockPayment = async ({
    userId,
    userName,
    userAvatar,
    centerId,
    month,
    year,
    amount,
    utr,
    app,
    note,
    proofImage,
}) => {
    const list = getStored(STORAGE_KEYS.SUBMISSIONS, DEFAULT_SUBMISSIONS)
    
    // Check if UTR already submitted
    const existing = list.find(s => s.utr === utr && s.status !== 'rejected')
    if (existing) {
        throw new Error('This UTR / Transaction Reference has already been submitted.')
    }
    
    const newSubmission = {
        id: `txn_${Date.now()}`,
        userId: userId || 3,
        userName: userName || 'Rahul Sharma',
        userAvatar: userAvatar || 'RS',
        centerId: centerId || 1,
        periodMonth: month,
        periodYear: year,
        amount: parseFloat(amount),
        utr: utr.trim(),
        app: app || 'UPI',
        proofUrl: proofImage || null,
        status: 'pending',
        createdAt: new Date().toISOString(),
        note: note || '',
        rejectReason: null,
    }
    
    list.unshift(newSubmission)
    setStored(STORAGE_KEYS.SUBMISSIONS, list)
    return newSubmission
}

export const confirmMockSubmission = async (submissionId, reviewerName = 'Center Admin') => {
    const submissions = getStored(STORAGE_KEYS.SUBMISSIONS, DEFAULT_SUBMISSIONS)
    const idx = submissions.findIndex(s => String(s.id) === String(submissionId))
    if (idx === -1) throw new Error('Submission not found')
    
    const sub = submissions[idx]
    sub.status = 'confirmed'
    sub.reviewedAt = new Date().toISOString()
    sub.reviewedBy = reviewerName
    submissions[idx] = sub
    setStored(STORAGE_KEYS.SUBMISSIONS, submissions)
    
    // Update the bill
    const bills = getStored(STORAGE_KEYS.BILLS, DEFAULT_BILLS)
    const billKey = `${sub.userId}_${sub.centerId}_${sub.periodYear}_${sub.periodMonth}`
    const currentBill = bills[billKey] || {
        userId: sub.userId,
        centerId: sub.centerId,
        periodMonth: sub.periodMonth,
        periodYear: sub.periodYear,
        totalDue: sub.amount,
        amountPaid: 0,
        transactions: [],
    }
    
    const newAmountPaid = (currentBill.amountPaid || 0) + sub.amount
    const newBalanceDue = Math.max(0, (currentBill.totalDue || 0) - newAmountPaid)
    const newStatus = newBalanceDue <= 0 ? 'paid' : 'partial'
    
    currentBill.amountPaid = newAmountPaid
    currentBill.balanceDue = newBalanceDue
    currentBill.status = newStatus
    currentBill.transactions = [
        ...(currentBill.transactions || []),
        {
            id: sub.id,
            amount: sub.amount,
            method: 'upi',
            app: sub.app,
            reference: sub.utr,
            proofUrl: sub.proofUrl || null,
            status: 'confirmed',
            paidAt: sub.reviewedAt,
            note: sub.note ? `${sub.app}: ${sub.note}` : `Paid via ${sub.app}`,
            recordedBy: reviewerName,
        },
    ]
    
    bills[billKey] = currentBill
    setStored(STORAGE_KEYS.BILLS, bills)
    
    // Also update ledger
    const ledger = getStored(STORAGE_KEYS.LEDGER, DEFAULT_LEDGER)
    const customerIdx = ledger.findIndex(c => c.userId === sub.userId)
    if (customerIdx !== -1) {
        ledger[customerIdx].amountPaid += sub.amount
        ledger[customerIdx].balanceDue = Math.max(0, ledger[customerIdx].totalDue - ledger[customerIdx].amountPaid)
        ledger[customerIdx].status = ledger[customerIdx].balanceDue <= 0 ? 'paid' : 'partial'
        setStored(STORAGE_KEYS.LEDGER, ledger)
    }
    
    return { submission: sub, updatedBill: currentBill }
}

export const rejectMockSubmission = async (submissionId, rejectReason, reviewerName = 'Center Admin') => {
    const submissions = getStored(STORAGE_KEYS.SUBMISSIONS, DEFAULT_SUBMISSIONS)
    const idx = submissions.findIndex(s => String(s.id) === String(submissionId))
    if (idx === -1) throw new Error('Submission not found')
    
    const sub = submissions[idx]
    sub.status = 'rejected'
    sub.reviewedAt = new Date().toISOString()
    sub.reviewedBy = reviewerName
    sub.rejectReason = rejectReason || 'Payment could not be verified in bank records.'
    submissions[idx] = sub
    
    setStored(STORAGE_KEYS.SUBMISSIONS, submissions)
    return sub
}

export const getMockCenterLedger = async () => {
    return getStored(STORAGE_KEYS.LEDGER, DEFAULT_LEDGER)
}

export const resetMockPaymentsData = () => {
    setStored(STORAGE_KEYS.UPI_CONFIG, DEFAULT_UPI_CONFIG)
    setStored(STORAGE_KEYS.BILLS, DEFAULT_BILLS)
    setStored(STORAGE_KEYS.SUBMISSIONS, DEFAULT_SUBMISSIONS)
    setStored(STORAGE_KEYS.LEDGER, DEFAULT_LEDGER)
}
