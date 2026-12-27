import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Toast } from 'primereact/toast'
import {
    FaCheckCircle,
    FaCopy,
    FaCheck,
    FaQrcode,
    FaMobileAlt,
    FaRupeeSign,
    FaExternalLinkAlt,
    FaCamera,
    FaTimes,
    FaArrowLeft,
    FaChevronDown,
    FaChevronUp,
    FaClock,
} from 'react-icons/fa'
import { useAuth } from '../context/AuthContext'
import AppInput from '../components/AppInput'
import AppDropdown from '../components/AppDropdown'
import AppButton from '../components/AppButton'
import { compressReceiptImage } from '../utils/imageCompression'
import {
    billPaymentConfig,
    getFieldConfig,
    fetchBillPaymentInfo,
    submitBillPayment,
    validateBillPayment,
    formatMonthLabel,
    getMonthPending,
    buildUpiUri,
    buildQrCodeUrl,
} from '../config/modules/billPayment.config'
import styles from './BillPaymentPage.module.css'

const renderFieldLabel = (field) => {
    if (!field) return null
    if (!field.required) return field.label
    return (
        <>
            {field.label}{' '}
            <span className={styles.nowrap}>
                {field.labelTail}
                <span className={styles.requiredStar}>*</span>
            </span>
        </>
    )
}

const TAB_ICONS = {
    app: FaMobileAlt,
    qr: FaQrcode,
}

const BillPaymentPage = () => {
    const { currentUser } = useAuth()
    const navigate = useNavigate()
    const toast = useRef(null)
    const fileInputRef = useRef(null)
    const redirectTimerRef = useRef(null)

    const userId = currentUser?.id || 3
    const centerId = currentUser?.centerId || 1

    const utrField = getFieldConfig('utr')
    const appField = getFieldConfig('app')
    const noteField = getFieldConfig('note')
    const proofField = getFieldConfig('proofImage')

    const [totalPendingAmount, setTotalPendingAmount] = useState(0)
    const [verifyingAmount, setVerifyingAmount] = useState(0)
    const [pendingMonths, setPendingMonths] = useState([])
    const [centerConfig, setCenterConfig] = useState(null)
    const [showMonthWise, setShowMonthWise] = useState(false)
    const [loading, setLoading] = useState(true)

    // Payment Form States
    const [payType, setPayType] = useState('full') // 'full' | 'custom'
    const [customAmount, setCustomAmount] = useState('')
    const [paymentTab, setPaymentTab] = useState(billPaymentConfig.paymentTabs[0].id)
    const [copiedUpi, setCopiedUpi] = useState(false)

    // Submission inputs
    const [utrNumber, setUtrNumber] = useState('')
    const [selectedApp, setSelectedApp] = useState(appField?.defaultValue || 'Google Pay')
    const [note, setNote] = useState('')
    const [proofImage, setProofImage] = useState(null) // { dataUrl, sizeKB }
    const [compressingImage, setCompressingImage] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [previewReceipt, setPreviewReceipt] = useState(null)

    useEffect(() => () => {
        if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current)
    }, [])

    const applyBillInfo = useCallback((info) => {
        setTotalPendingAmount(info.totalPendingAmount)
        setVerifyingAmount(info.verifyingAmount || 0)
        setPendingMonths(info.months)
        setCenterConfig(info.center || null)
    }, [])

    useEffect(() => {
        let isMounted = true

        fetchBillPaymentInfo(userId, centerId)
            .then(info => {
                if (!isMounted) return
                applyBillInfo(info)
            })
            .catch(err => {
                console.error('Load payment error:', err)
            })
            .finally(() => {
                if (isMounted) setLoading(false)
            })

        return () => {
            isMounted = false
        }
    }, [userId, centerId, applyBillInfo])

    const effectivePayAmount = payType === 'full' ? totalPendingAmount : (parseFloat(customAmount) || 0)

    const today = new Date()
    // Anchor on the oldest pending month (FIFO) since bill-info returns months newest first
    const defaultMonthObj = pendingMonths.length > 0 ? pendingMonths[pendingMonths.length - 1] : null
    const submitMonth = Number(defaultMonthObj?.month) || (today.getMonth() + 1)
    const submitYear = Number(defaultMonthObj?.year) || today.getFullYear()

    const upiId = centerConfig?.upiId || 'annapurnatiffins@okhdfcbank'
    const payeeName = centerConfig?.payeeName || centerConfig?.centerName || 'Tiffin Center'
    const userName = currentUser?.name?.trim() || 'Customer'
    const noteText = `Tiffin_${submitYear}-${String(submitMonth).padStart(2, '0')}_${userName}`
    const upiUri = buildUpiUri({ upiId, payeeName, amount: effectivePayAmount, note: noteText })
    const qrCodeUrl = buildQrCodeUrl(upiUri)

    const handleCopyUpi = () => {
        if (!navigator?.clipboard) {
            toast.current?.show({ severity: 'info', summary: 'UPI ID', detail: upiId, life: 2500 })
            return
        }
        navigator.clipboard.writeText(upiId)
        setCopiedUpi(true)
        toast.current?.show({
            severity: 'success',
            summary: 'Copied to Clipboard!',
            detail: `UPI ID: ${upiId}`,
            life: 2000,
        })
        setTimeout(() => setCopiedUpi(false), 2500)
    }

    const handleProofSelect = async (e) => {
        const file = e.target.files?.[0]
        if (!file) return

        setCompressingImage(true)
        try {
            const compressed = await compressReceiptImage(file)
            setProofImage(compressed)
        } catch (err) {
            toast.current?.show({
                severity: 'warn',
                summary: 'Invalid Screenshot',
                detail: err.message || 'Could not process selected image',
                life: 3000,
            })
        } finally {
            setCompressingImage(false)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
    }

    const handleSubmitPayment = async (e) => {
        e?.preventDefault()

        if (verifyingAmount > 0) {
            toast.current?.show({
                severity: 'warn',
                summary: 'Verification in Progress',
                detail: `₹${verifyingAmount.toLocaleString('en-IN')} is currently under verification. Please wait until it is verified before making another payment.`,
                life: 3500,
            })
            return
        }

        const validationError = validateBillPayment({
            utr: utrNumber,
            amount: effectivePayAmount,
            totalPendingAmount,
            proofImage,
        })
        if (validationError) {
            toast.current?.show({
                severity: 'warn',
                summary: validationError.summary,
                detail: validationError.detail,
                life: 3000,
            })
            return
        }

        const trimmedUtr = utrNumber.trim()
        setSubmitting(true)
        try {
            await submitBillPayment({
                userId,
                userName: currentUser?.name || 'Customer',
                userAvatar: currentUser?.avatar || 'CU',
                centerId,
                month: submitMonth,
                year: submitYear,
                amount: effectivePayAmount,
                utr: trimmedUtr,
                app: selectedApp,
                note,
                proofImage: proofImage?.dataUrl || null,
            })

            toast.current?.show({
                severity: 'success',
                summary: 'Payment Submitted!',
                detail: `₹${effectivePayAmount} submitted with UTR ${trimmedUtr}. Redirecting to My Payments...`,
                life: 2500,
            })

            setUtrNumber('')
            setNote('')
            setProofImage(null)
            redirectTimerRef.current = setTimeout(() => {
                navigate(billPaymentConfig.listPath, { replace: true })
            }, 1200)
        } catch (err) {
            toast.current?.show({
                severity: 'error',
                summary: 'Submission Failed',
                detail: err.message || 'Could not submit payment',
                life: 3500,
            })
        } finally {
            setSubmitting(false)
        }
    }

    return (
        <div className={styles.page}>
            <Toast ref={toast} position="top-right" />

            {/* Header */}
            <div className={styles.headerRow}>
                <div>
                    <h1 className={styles.title}>{billPaymentConfig.label}</h1>
                    <div className={styles.centerSubheader}>
                        Center: <strong>{centerConfig?.centerName || 'Tiffin Center'}</strong>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className={styles.loadingBox}>
                    <i className="pi pi-spin pi-spinner" style={{ fontSize: '2.25rem', color: 'var(--primary-color)' }} />
                    <div style={{ marginTop: '0.85rem', fontWeight: 500 }}>Loading pending bill...</div>
                </div>
            ) : verifyingAmount > 0 ? (
                <div className={styles.verifyingState}>
                    <div className={styles.verifyingIconWrap}>
                        <FaClock size={28} color="#b7791f" />
                    </div>
                    <div className={styles.verifyingTitle}>Payment Under Verification</div>
                    <div className={styles.verifyingAmountsRow}>
                        <div className={styles.verifyingPill}>
                            <span>Verifying:</span>{' '}
                            <strong>₹{verifyingAmount.toLocaleString('en-IN')}</strong>
                        </div>
                        {totalPendingAmount > 0 && (
                            <div className={styles.verifyingPendingPill}>
                                <span>Pending Balance:</span>{' '}
                                <strong>₹{totalPendingAmount.toLocaleString('en-IN')}</strong>
                            </div>
                        )}
                    </div>
                    <div className={styles.verifyingSubtitle}>
                        Your previous payment submission is awaiting verification from{' '}
                        <strong>{centerConfig?.centerName || 'your tiffin center'}</strong>.
                        Please wait until it is verified before making another payment.
                    </div>
                    <AppButton
                        label="Back to My Payments"
                        variant="primary"
                        size="sm"
                        icon={<FaArrowLeft size={11} />}
                        onClick={() => navigate(billPaymentConfig.listPath)}
                    />
                </div>
            ) : totalPendingAmount <= 0 ? (
                <div className={styles.emptyState}>
                    <FaCheckCircle size={32} color="#10ac84" />
                    <div className={styles.emptyTitle}>No Pending Dues</div>
                    <div className={styles.emptySubtitle}>
                        All your bills are settled.
                    </div>
                    <AppButton
                        label="Back to My Payments"
                        variant="primary"
                        size="sm"
                        icon={<FaArrowLeft size={11} />}
                        onClick={() => navigate(billPaymentConfig.listPath)}
                    />
                </div>
            ) : (
                <>
                    {/* Total Pending Summary + Month-wise toggle */}
                    <div className={styles.pendingCard}>
                        <div className={styles.pendingTopRow}>
                            <div>
                                <div className={styles.pendingLabel}>Total Pending Amount</div>
                                <div className={styles.pendingValue}>
                                    ₹{totalPendingAmount.toLocaleString('en-IN')}
                                </div>
                            </div>
                            <AppButton
                                label={showMonthWise ? 'Hide month wise' : 'View pending amount month wise'}
                                variant="secondary"
                                size="sm"
                                icon={showMonthWise ? <FaChevronUp size={11} /> : <FaChevronDown size={11} />}
                                iconPosition="right"
                                onClick={() => setShowMonthWise(prev => !prev)}
                            />
                        </div>

                        {showMonthWise && (
                            <div className={styles.monthList}>
                                {pendingMonths.length === 0 ? (
                                    <div className={styles.monthEmpty}>No month-wise breakdown available.</div>
                                ) : (
                                    pendingMonths.map((item, idx) => {
                                        const label = formatMonthLabel(item)
                                        const pending = getMonthPending(item)
                                        return (
                                            <div key={`${label}-${idx}`} className={styles.monthRow}>
                                                <span className={styles.monthName}>{label}</span>
                                                <span className={styles.monthAmount}>
                                                    Pending ₹{pending.toLocaleString('en-IN')}
                                                </span>
                                            </div>
                                        )
                                    })
                                )}
                            </div>
                        )}
                    </div>

                    {/* Payment submission card */}
                    <div className={styles.paySectionCard}>
                        <div className={styles.paySectionHeader}>
                            <div className={styles.payStepBadge}>Step 1</div>
                            <div>
                                <h2 className={styles.paySectionTitle}>Pay via UPI (Zero Extra Fee)</h2>
                                <p className={styles.paySectionSubtitle}>
                                    Pay using any UPI app or scan the dynamic QR code directly to the center&apos;s bank account.
                                </p>
                            </div>
                        </div>

                        {/* Amount Selector */}
                        <div className={styles.amountSelectorBox}>
                            <div className={styles.amountSelectLabel}>Choose Amount to Pay:</div>
                            <div className={styles.amountChipsRow}>
                                <AppButton
                                    label={`Full Pending (₹${totalPendingAmount})`}
                                    variant={payType === 'full' ? 'primary' : 'secondary'}
                                    size="sm"
                                    onClick={() => {
                                        setPayType('full')
                                        setCustomAmount('')
                                    }}
                                />
                                <AppButton
                                    label="Partial / Custom Amount"
                                    variant={payType === 'custom' ? 'primary' : 'secondary'}
                                    size="sm"
                                    onClick={() => {
                                        setPayType('custom')
                                        setCustomAmount(customAmount || String(Math.min(500, totalPendingAmount)))
                                    }}
                                />
                            </div>

                            {payType === 'custom' && (
                                <div className={styles.customAmountWrap}>
                                    <AppInput
                                        type="number"
                                        label="Custom Amount"
                                        placeholder={`Enter amount (max ₹${totalPendingAmount})`}
                                        value={customAmount}
                                        onChange={e => setCustomAmount(e.value)}
                                        icon={<span style={{ fontWeight: 700, color: 'var(--text-color-secondary)' }}>₹</span>}
                                        min={1}
                                        max={totalPendingAmount}
                                    />
                                    <span className={styles.customAmountHint}>
                                        Max payable balance: ₹{totalPendingAmount}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* Center UPI VPA Card */}
                        <div className={styles.upiDetailsBar}>
                            <div className={styles.upiPayeeInfo}>
                                <span className={styles.upiLabel}>Center UPI ID:</span>
                                <span className={styles.upiIdText}>{upiId}</span>
                                <span className={styles.payeeNameText}>({payeeName})</span>
                            </div>
                            <AppButton
                                label={copiedUpi ? 'Copied!' : 'Copy UPI ID'}
                                variant={copiedUpi ? 'success' : 'secondary'}
                                size="sm"
                                icon={copiedUpi ? <FaCheck size={12} /> : <FaCopy size={12} />}
                                onClick={handleCopyUpi}
                            />
                        </div>

                        {/* Payment Tabs: App vs QR */}
                        <div className={styles.paymentMethodTabs}>
                            {billPaymentConfig.paymentTabs.map(tab => {
                                const Icon = TAB_ICONS[tab.id]
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        className={clsx(styles.paymentTabBtn, paymentTab === tab.id && styles.activeTab)}
                                        onClick={() => setPaymentTab(tab.id)}
                                    >
                                        {Icon && <Icon size={15} />}
                                        <span className={styles.tabLabelDesktop}>{tab.desktopLabel}</span>
                                        <span className={styles.tabLabelMobile}>{tab.mobileLabel}</span>
                                    </button>
                                )
                            })}
                        </div>

                        {/* Tab Content: Mobile UPI Intent */}
                        {paymentTab === 'app' && (
                            <div className={styles.appPayContainer}>
                                <div className={styles.appPayNotice}>
                                    Tapping the button below opens your default UPI app with the center and exact amount of{' '}
                                    <strong>₹{effectivePayAmount.toLocaleString('en-IN')}</strong> pre-filled:
                                </div>

                                <a
                                    href={upiUri}
                                    className={styles.upiDeepLinkBtn}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <FaRupeeSign size={17} />
                                    <span>Pay ₹{effectivePayAmount} via UPI App</span>
                                    <FaExternalLinkAlt size={13} style={{ opacity: 0.8 }} />
                                </a>

                                <div className={styles.appLogosHint}>
                                    <span>Works with:</span>
                                    {billPaymentConfig.supportedApps.map(appName => (
                                        <span key={appName} className={styles.appPill}>{appName}</span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Tab Content: Dynamic QR Code */}
                        {paymentTab === 'qr' && (
                            <div className={styles.qrPayContainer}>
                                <div className={styles.qrBox}>
                                    <img
                                        src={qrCodeUrl}
                                        alt="UPI QR Code"
                                        className={styles.qrImage}
                                    />
                                    <div className={styles.qrAmountTag}>
                                        Amount: ₹{effectivePayAmount.toLocaleString('en-IN')}
                                    </div>
                                </div>
                                <div className={styles.qrInstructions}>
                                    <div className={styles.qrStep}>
                                        1. Open <strong>Google Pay, PhonePe, or Paytm</strong> on your mobile phone.
                                    </div>
                                    <div className={styles.qrStep}>
                                        2. Tap <strong>Scan QR</strong> and point camera at the code above.
                                    </div>
                                    <div className={styles.qrStep}>
                                        3. Complete payment of <strong>₹{effectivePayAmount}</strong>.
                                    </div>
                                    <div className={styles.qrStep}>
                                        4. Note down the <strong>12-digit UTR / UPI Ref ID</strong> from the receipt and submit it in Step 2 below.
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Step 2: SUBMIT PAYMENT DETAILS */}
                        <div className={styles.submitSectionDivider}>
                            <div className={styles.payStepBadge}>Step 2</div>
                            <div>
                                <h3 className={styles.submitTitle}>Submit Payment Confirmation</h3>
                                <p className={styles.submitSubtitle}>
                                    Enter the 12-digit UTR number from your payment receipt so the center can verify your bill.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={handleSubmitPayment} className={styles.submissionForm}>
                            <div className={styles.formGrid}>
                                <div>
                                    <AppInput
                                        label={renderFieldLabel(utrField)}
                                        placeholder={utrField?.placeholder}
                                        value={utrNumber}
                                        onChange={e => setUtrNumber(e.value)}
                                        maxLength={utrField?.maxLength}
                                        required={utrField?.required}
                                    />
                                    {utrField?.hint && (
                                        <span className={styles.fieldHint}>{utrField.hint}</span>
                                    )}
                                </div>

                                <div>
                                    <AppDropdown
                                        label={appField?.label}
                                        value={selectedApp}
                                        options={billPaymentConfig.upiApps}
                                        onChange={e => setSelectedApp(e.value)}
                                    />
                                </div>
                            </div>

                            <div style={{ marginTop: '0.85rem' }}>
                                <AppInput
                                    label={noteField?.label}
                                    placeholder={noteField?.placeholder}
                                    value={note}
                                    onChange={e => setNote(e.value)}
                                />
                            </div>

                            {/* Payment Screenshot Upload */}
                            <div className={styles.proofUploadSection}>
                                <label className={styles.proofUploadLabel}>
                                    {renderFieldLabel(proofField)}
                                </label>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={proofField?.accept}
                                    style={{ display: 'none' }}
                                    onChange={handleProofSelect}
                                />

                                {!proofImage ? (
                                    <div className={styles.proofUploadDrop}>
                                        <AppButton
                                            label={compressingImage ? 'Compressing...' : 'Attach Receipt Screenshot'}
                                            variant="secondary"
                                            size="sm"
                                            loading={compressingImage}
                                            icon={<FaCamera size={13} />}
                                            onClick={(e) => {
                                                e.preventDefault()
                                                fileInputRef.current?.click()
                                            }}
                                            fullWidth
                                        />
                                        {proofField?.hint && (
                                            <span className={styles.fieldHint}>{proofField.hint}</span>
                                        )}
                                    </div>
                                ) : (
                                    <div className={styles.proofPreviewBox}>
                                        <img
                                            src={proofImage.dataUrl}
                                            alt="Payment receipt preview"
                                            className={styles.proofThumb}
                                            onClick={() => setPreviewReceipt({
                                                url: proofImage.dataUrl,
                                                title: 'Receipt Preview',
                                                subtitle: `Compressed size: ~${proofImage.sizeKB} KB`,
                                            })}
                                        />
                                        <div className={styles.proofMeta}>
                                            <div className={styles.proofReadyText}>Screenshot attached</div>
                                            <div className={styles.proofSizeText}>Optimized (~{proofImage.sizeKB} KB)</div>
                                        </div>
                                        <AppButton
                                            label="Remove"
                                            variant="danger"
                                            size="sm"
                                            icon={<FaTimes size={11} />}
                                            onClick={(e) => {
                                                e.preventDefault()
                                                setProofImage(null)
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            <div className={styles.formActionButtons}>
                                <AppButton
                                    label={submitting ? 'Submitting...' : 'Submit Payment'}
                                    variant="primary"
                                    loading={submitting}
                                    disabled={submitting || compressingImage || !utrNumber.trim() || !proofImage}
                                    fullWidth
                                    icon={<FaCheck size={13} />}
                                    onClick={handleSubmitPayment}
                                />
                            </div>
                        </form>
                    </div>
                </>
            )}

            {/* RECEIPT PREVIEW MODAL */}
            {previewReceipt && (
                <div className={styles.modalOverlay} onClick={() => setPreviewReceipt(null)}>
                    <div className={styles.modalCard} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <div>
                                <div className={styles.modalTitle}>{previewReceipt.title}</div>
                                {previewReceipt.subtitle && (
                                    <div className={styles.modalSubtitle}>{previewReceipt.subtitle}</div>
                                )}
                            </div>
                            <button
                                type="button"
                                className={styles.modalCloseBtn}
                                onClick={() => setPreviewReceipt(null)}
                            >
                                <FaTimes size={16} />
                            </button>
                        </div>
                        <div className={styles.modalImageWrap}>
                            <img
                                src={previewReceipt.url}
                                alt="Payment receipt"
                                className={styles.modalReceiptImg}
                            />
                        </div>
                        <div className={styles.modalFooter}>
                            <AppButton
                                label="Close"
                                variant="secondary"
                                onClick={() => setPreviewReceipt(null)}
                                fullWidth
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default BillPaymentPage
