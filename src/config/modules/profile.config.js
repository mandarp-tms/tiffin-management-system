import apiClient from '../../utils/apiClient'
import * as mockStore from '../../mock/paymentsData'

const USE_MOCK = import.meta.env.VITE_USE_MOCK_PAYMENTS === 'true'

const buildUrl = (template, centerId) => template.replace(':id', encodeURIComponent(String(centerId)))

/**
 * Strips non-digits and optional leading country code (91) so the phone
 * input always holds a clean 10-digit Indian mobile number when possible.
 */
export const normalizePhone = (value = '') => {
    const digits = String(value).replace(/\D/g, '')
    if (digits.length === 12 && digits.startsWith('91')) {
        return digits.slice(2)
    }
    return digits.slice(0, 10)
}

/**
 * Formats a phone number as "+91 98765 43210" for read-only display.
 */
export const formatPhoneDisplay = (value = '') => {
    const digits = normalizePhone(value)
    if (!digits) return '—'
    if (digits.length === 10) {
        return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
    }
    return `+91 ${digits}`
}

export const getInitials = (name = '') => {
    const parts = String(name).trim().split(/\s+/).filter(Boolean)
    if (!parts.length) return 'TC'
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export const mapProfileResponse = (data = {}) => ({
    centerId: data.centerId ?? '',
    centerName: data.centerName ?? data.name ?? '',
    phone: normalizePhone(data.phone ?? ''),
    upiId: data.upiId ?? '',
    payeeName: data.payeeName ?? '',
    paymentMode: data.paymentMode ?? 'upi_direct',
})

export const buildProfileUpdatePayload = (profile, tabId, draft) => {
    const base = {
        name: (profile.centerName ?? '').trim(),
        upiId: (profile.upiId ?? '').trim(),
        payeeName: (profile.payeeName ?? '').trim(),
        phone: normalizePhone(profile.phone ?? ''),
    }

    if (tabId === 'personal') {
        return {
            ...base,
            name: (draft.name ?? '').trim(),
            phone: normalizePhone(draft.phone ?? ''),
        }
    }

    if (tabId === 'upi') {
        return {
            ...base,
            upiId: (draft.upiId ?? '').trim(),
            payeeName: (draft.payeeName ?? '').trim(),
        }
    }

    return base
}

export const profileConfig = {
    // ── Module meta ───────────────────────────────────────
    id: 'profile',
    label: 'My Profile',
    listPath: '/my-profile',
    endpoint: '/tiffin-centers/:id/upi-config',

    // ── API endpoints ─────────────────────────────────────
    get: {
        method: 'GET',
        url: '/tiffin-centers/:id/upi-config',
    },
    update: {
        method: 'PUT',
        url: '/tiffin-centers/:id/upi-config',
    },

    // ── Tabs & editable field definitions ─────────────────
    tabs: [
        {
            id: 'personal',
            label: 'Personal information',
            viewSubtitle: 'Details shown to your customers',
            editSubtitle: 'Editing personal information',
            editableKeys: ['name', 'phone'],
            fields: [
                {
                    key: 'name',
                    responseKey: 'centerName',
                    label: 'Tiffin name',
                    type: 'input',
                    inputType: 'text',
                    placeholder: 'Enter tiffin center name',
                    hint: "Shown on your customers' bills and approval requests.",
                    required: true,
                    validation: {
                        minLength: 2,
                        maxLength: 100,
                        pattern: /^[a-zA-Z0-9\s]+$/,
                        requiredMessage: 'Tiffin name is required',
                        minLengthMessage: 'Tiffin name must be at least 2 characters',
                        patternMessage: 'Tiffin name cannot contain symbols',
                    },
                },
                {
                    key: 'phone',
                    responseKey: 'phone',
                    label: 'Mobile number',
                    type: 'input',
                    inputType: 'tel',
                    prefix: '+91',
                    placeholder: '98765 43210',
                    hint: 'Customers use this number to reach you.',
                    required: true,
                    validation: {
                        pattern: /^\d{10}$/,
                        requiredMessage: 'Mobile number is required',
                        patternMessage: 'Enter a valid 10-digit mobile number',
                    },
                },
            ],
        },
        {
            id: 'upi',
            label: 'UPI settings',
            viewSubtitle: 'Where customers send your payments',
            editSubtitle: 'Editing UPI settings',
            editableKeys: ['upiId', 'payeeName'],
            fields: [
                {
                    key: 'upiId',
                    responseKey: 'upiId',
                    label: 'UPI ID',
                    type: 'input',
                    inputType: 'text',
                    placeholder: 'e.g. name@bank',
                    hint: 'Format: yourname@bank, for example 9876543210@paytm',
                    required: true,
                    validation: {
                        pattern: /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,254}@[a-zA-Z][a-zA-Z0-9]{1,63}(?:\.[a-zA-Z]{2,})?$/,
                        requiredMessage: 'UPI ID is required',
                        patternMessage: 'Enter a valid UPI ID (e.g. name@bank)',
                    },
                },
                {
                    key: 'payeeName',
                    responseKey: 'payeeName',
                    label: 'UPI name',
                    type: 'input',
                    inputType: 'text',
                    placeholder: 'Name on your UPI account',
                    hint: 'Customers see this name when they pay.',
                    required: true,
                    validation: {
                        minLength: 2,
                        maxLength: 100,
                        pattern: /^[a-zA-Z0-9\s]+$/,
                        requiredMessage: 'UPI name is required',
                        minLengthMessage: 'UPI name must be at least 2 characters',
                        patternMessage: 'UPI name cannot contain symbols',
                    },
                },
            ],
        },
    ],
}

export const getProfileConfig = async (centerId) => {
    if (USE_MOCK) {
        const data = await mockStore.getMockUpiConfig(centerId)
        return mapProfileResponse(data)
    }
    const url = buildUrl(profileConfig.get.url, centerId)
    const res = await apiClient.request({
        method: profileConfig.get.method,
        url,
    })
    return mapProfileResponse(res?.data ?? res)
}

export const updateProfileConfig = async (centerId, payload) => {
    if (USE_MOCK) {
        const data = await mockStore.updateMockUpiConfig({
            ...payload,
            centerId,
            centerName: payload.name,
        })
        return mapProfileResponse(data)
    }
    const url = buildUrl(profileConfig.update.url, centerId)
    const res = await apiClient.request({
        method: profileConfig.update.method,
        url,
        data: payload,
    })
    return mapProfileResponse(res?.data ?? payload)
}
