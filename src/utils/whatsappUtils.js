const APP_BASE_URL = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/+$/, '')

export const normalizeAndValidateMobile = (phone) => {
    if (!phone) {
        alert('Customer mobile number is not available')
        return null
    }

    const mobile = phone.replace(/\D/g, '')
    if (mobile.length !== 12 || !mobile.startsWith('91')) {
        alert('Please check the customer mobile number')
        return null
    }

    return mobile
}

export const sendWhatsAppNotification = (
    phone,
    name,
    balanceDue,
    {
        pendingMonths = [],
        centerName = '',
        paymentUrl = `${APP_BASE_URL}/my-payments/pay`,
        popupWindow = null,
    } = {}
) => {
    const mobile = normalizeAndValidateMobile(phone)
    if (!mobile) {
        if (popupWindow && !popupWindow.closed) popupWindow.close()
        return
    }

    const sortedMonths = pendingMonths
        .filter((m) => Number(m.pending_amount) > 0)
        .sort((a, b) => (a.year - b.year) || (a.month - b.month))

    const monthLines = sortedMonths.map(
        (m) => `• ${m.label}: ₹${m.pending_amount} pending`
    )

    const lines = [
        `Hello *${name}*,`,
        '',
        centerName
            ? `Here is your tiffin bill summary from *${centerName}*:`
            : 'Here is your tiffin bill summary:',
        ...(monthLines.length > 0 ? ['', ...monthLines] : []),
        '',
        `*Total Pending Amount: ₹${balanceDue}*`,
        '',
        'View & pay your bill here:',
        paymentUrl,
        '',
        'Once paid, please submit the payment reference (UTR) in the app.',
        '',
        'Thank you,',
        ...(centerName ? [`*${centerName}*`] : []),
    ]

    const whatsappUrl = `https://wa.me/${mobile}?text=${encodeURIComponent(lines.join('\n'))}`

    if (popupWindow && !popupWindow.closed) {
        popupWindow.location.href = whatsappUrl
    } else {
        window.open(whatsappUrl, '_blank')
    }
}
