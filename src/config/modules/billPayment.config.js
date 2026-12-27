import { getPaymentInfo, getPaymentCount, getCenterUpiConfig, submitPayment } from '../../services/paymentService'

export const formatMonthLabel = (item) => {
    if (item?.label) return item.label
    if (item?.monthName && item?.year) return `${item.monthName} ${item.year}`
    if (item?.month && item?.year) {
        return new Date(Number(item.year), Number(item.month) - 1, 1).toLocaleString('en-IN', {
            month: 'long',
            year: 'numeric',
        })
    }
    return 'Pending Month'
}

export const getMonthPending = (item) => parseFloat(
    item?.pending_amount ?? item?.pendingAmount ?? item?.pending ?? item?.balanceDue ?? item?.amount ?? 0
)

export const buildUpiUri = ({ upiId, payeeName, amount, note }) => (
    `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${amount}&tn=${encodeURIComponent(note)}&cu=INR`
)

export const buildQrCodeUrl = (upiUri) => (
    `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(upiUri)}`
)

export const mapBillInfoResponse = (data = {}) => {
    const totalPendingAmount = Math.max(
        0,
        parseFloat(data?.total_pending_amount ?? data?.totalPendingAmount ?? data?.bill?.balanceDue ?? 0)
    )
    const verifyingAmount = Math.max(
        0,
        parseFloat(data?.verifying_amount ?? data?.verifyingAmount ?? 0)
    )
    const months = Array.isArray(data?.months) ? data.months : []
    const center = data?.center || (data?.upiId ? data : null)

    return {
        totalPendingAmount,
        verifyingAmount,
        months,
        center,
    }
}

export const billPaymentConfig = {
    // ── Module meta ───────────────────────────────────────
    id: 'billPayment',
    label: 'Pay Pending Bill',
    listPath: '/my-payments',
    pagePath: '/my-payments/pay',
    endpoint: '/payments',

    // ── API endpoints ─────────────────────────────────────
    getBillInfo: {
        method: 'GET',
        url: '/payments/bill-info',
    },
    getCenterUpiConfig: {
        method: 'GET',
        url: '/tiffin-centers/:id/upi-config',
    },
    submit: {
        method: 'POST',
        url: '/payments/submit',
    },

    // ── UI options & tabs ─────────────────────────────────
    paymentTabs: [
        {
            id: 'app',
            desktopLabel: 'Pay via UPI App (Mobile)',
            mobileLabel: 'UPI App',
        },
        {
            id: 'qr',
            desktopLabel: 'Scan Dynamic QR (Desktop)',
            mobileLabel: 'Scan QR',
        },
    ],
    upiApps: [
        { label: '🟢 Google Pay', value: 'Google Pay' },
        { label: '🟣 PhonePe', value: 'PhonePe' },
        { label: '🔵 Paytm', value: 'Paytm' },
        { label: '⚫ CRED', value: 'CRED' },
        { label: '🟠 BHIM', value: 'BHIM' },
        { label: '⚡ Other UPI App', value: 'Other UPI' },
    ],
    supportedApps: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM', 'CRED'],

    // ── Form field definitions ────────────────────────────
    fields: [
        {
            key: 'utr',
            label: '12-Digit UTR / UPI Ref',
            labelTail: 'No.',
            type: 'input',
            inputType: 'text',
            placeholder: 'e.g. 432198765432',
            hint: 'Look for "UPI Ref No" or "UTR" in your GPay / PhonePe / Paytm receipt.',
            required: true,
            maxLength: 16,
            validation: {
                minLength: 10,
                requiredMessage: 'Please enter the 12-digit UPI Reference / UTR Number',
                minLengthMessage: 'UTR is usually 12 digits (found on your payment receipt)',
            },
        },
        {
            key: 'app',
            label: 'Payment App Used',
            type: 'dropdown',
            defaultValue: 'Google Pay',
            required: false,
        },
        {
            key: 'note',
            label: 'Note',
            type: 'input',
            inputType: 'text',
            placeholder: 'Enter note',
            required: false,
        },
        {
            key: 'proofImage',
            label: 'Payment',
            labelTail: 'Screenshot',
            type: 'file',
            accept: 'image/png,image/jpeg,image/webp',
            hint: 'Auto-compressed on your device for fast upload (~100 KB).',
            required: true,
            validation: {
                requiredMessage: 'Please attach your payment receipt screenshot before submitting',
            },
        },
    ],
}

export const getFieldConfig = (key) => billPaymentConfig.fields.find((f) => f.key === key)

export const fetchBillPaymentInfo = async (userId, centerId) => {
    const [raw, countData] = await Promise.all([
        getPaymentInfo(userId, centerId),
        getPaymentCount(centerId, '', userId).catch(err => {
            console.error('Load payment count error:', err)
            return null
        }),
    ])
    const mapped = mapBillInfoResponse(raw)

    if (countData && countData.verifyingAmount != null) {
        mapped.verifyingAmount = Math.max(
            mapped.verifyingAmount,
            parseFloat(countData.verifyingAmount) || 0
        )
    }

    if (!mapped.center) {
        try {
            mapped.center = await getCenterUpiConfig(centerId)
        } catch (err) {
            console.error('Load center UPI config error:', err)
        }
    }

    return mapped
}

export const submitBillPayment = async (payload) => submitPayment(payload)

export const validateBillPayment = ({ utr, amount, totalPendingAmount, proofImage }) => {
    const utrField = getFieldConfig('utr')
    const proofField = getFieldConfig('proofImage')
    const trimmedUtr = (utr || '').trim()

    if (!trimmedUtr) {
        return { summary: 'UTR Required', detail: utrField?.validation?.requiredMessage }
    }
    if (trimmedUtr.length < (utrField?.validation?.minLength || 10)) {
        return { summary: 'Invalid UTR', detail: utrField?.validation?.minLengthMessage }
    }
    if (amount <= 0) {
        return { summary: 'Invalid Amount', detail: 'Payment amount must be greater than 0' }
    }
    if (amount > totalPendingAmount) {
        return {
            summary: 'Amount Exceeds Due',
            detail: `Amount exceeds pending balance of ₹${totalPendingAmount}`,
        }
    }
    if (proofField?.required && !proofImage?.dataUrl) {
        return { summary: 'Screenshot Required', detail: proofField?.validation?.requiredMessage }
    }
    return null
}
