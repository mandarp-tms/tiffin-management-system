import { useState, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import AppInput from '../components/AppInput'
import AppButton from '../components/AppButton'
import StatusBadge from '../components/StatusBadge'
import PaymentModal from './PaymentModal'
import { Toast } from 'primereact/toast'
import {
    getSubmissions,
    confirmSubmission,
    rejectSubmission,
    getCenterLedger,
} from '../services/paymentService'
import {
    FaClock,
    FaCheck,
    FaTimes,
    FaCopy,
    FaUsers,
    FaSearch,
    FaMoneyBillWave,
    FaExclamationTriangle,
    FaImage,
} from 'react-icons/fa'
import styles from './CenterPaymentsPage.module.css'

const CenterPaymentsPage = () => {
    const { currentUser } = useAuth()
    const toast = useRef(null)

    const centerId = currentUser?.centerId || 1
    const [activeTab, setActiveTab] = useState('submissions') // 'submissions' | 'ledger'

    // Data States
    const [submissions, setSubmissions] = useState([])
    const [ledger, setLedger] = useState([])
    const [loading, setLoading] = useState(true)

    // Action Modal States
    const [rejectModal, setRejectModal] = useState(null) // submission object
    const [rejectReason, setRejectReason] = useState('')
    const [receiptModal, setReceiptModal] = useState(null) // submission object with proofUrl
    const [paymentModalCustomer, setPaymentModalCustomer] = useState(null)
    const [processingId, setProcessingId] = useState(null)

    // Ledger Search & Filter
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('all')

    // Reload function after actions
    const reloadCenterData = async () => {
        try {
            const [subsData, ledgerData] = await Promise.all([
                getSubmissions({ centerId }),
                getCenterLedger(centerId),
            ])

            setSubmissions(subsData || [])
            setLedger(ledgerData || [])
        } catch (err) {
            console.error('Failed to reload center data:', err)
        }
    }

    // Load All Data on center change
    useEffect(() => {
        let isMounted = true

        Promise.all([
            getSubmissions({ centerId }),
            getCenterLedger(centerId),
        ])
            .then(([subsData, ledgerData]) => {
                if (!isMounted) return
                setSubmissions(subsData || [])
                setLedger(ledgerData || [])
            })
            .catch(err => {
                console.error('Failed to load center payments data:', err)
            })
            .finally(() => {
                if (isMounted) setLoading(false)
            })

        return () => {
            isMounted = false
        }
    }, [centerId])

    const pendingSubs = submissions.filter(s => s.status === 'pending')

    // Handle Confirm Submission
    const handleConfirm = async (sub) => {
        setProcessingId(sub.id)
        try {
            await confirmSubmission(sub.id, currentUser?.name || 'Center Admin', sub.paymentId)
            toast.current?.show({
                severity: 'success',
                summary: 'Payment Confirmed! ✅',
                detail: `₹${sub.amount} for ${sub.userName} has been verified and added to the ledger.`,
                life: 3500,
            })
            if (receiptModal?.id === sub.id) setReceiptModal(null)
            await reloadCenterData()
        } catch (err) {
            toast.current?.show({
                severity: 'error',
                summary: 'Confirmation Failed',
                detail: err.message,
                life: 3000,
            })
        } finally {
            setProcessingId(null)
        }
    }

    // Handle Reject Submission
    const handleRejectSubmit = async () => {
        if (!rejectModal) return
        setProcessingId(rejectModal.id)
        try {
            await rejectSubmission(
                rejectModal.id,
                rejectReason || 'UTR not verified in bank records',
                currentUser?.name || 'Center Admin',
                rejectModal.paymentId
            )
            toast.current?.show({
                severity: 'warn',
                summary: 'Submission Rejected',
                detail: `Payment submission of ₹${rejectModal.amount} was marked rejected.`,
                life: 3000,
            })
            setRejectModal(null)
            setRejectReason('')
            await reloadCenterData()
        } catch (err) {
            toast.current?.show({
                severity: 'error',
                summary: 'Rejection Failed',
                detail: err.message,
                life: 3000,
            })
        } finally {
            setProcessingId(null)
        }
    }

    // Copy UTR to clipboard
    const handleCopyUtr = (utr) => {
        if (!navigator?.clipboard) return
        navigator.clipboard.writeText(utr)
        toast.current?.show({
            severity: 'info',
            summary: 'Copied UTR',
            detail: utr,
            life: 1800,
        })
    }

    // Filtered ledger rows
    const filteredLedger = ledger.filter(item => {
        const matchesSearch = item.userName?.toLowerCase().includes(searchQuery.toLowerCase())
        const matchesStatus = statusFilter === 'all' || item.status === statusFilter
        return matchesSearch && matchesStatus
    })

    return (
        <div className={styles.page}>
            <Toast ref={toast} position="top-right" />

            {/* Header */}
            <div className={styles.headerRow}>
                <div>
                    <h1 className={styles.title}>Payments & Collections</h1>
                    <div className={styles.subtitle}>
                        Verify customer UPI submissions and monitor billing status
                    </div>
                </div>
            </div>

            {/* Tab Navigation */}
            <div className={styles.tabsBar}>
                <button
                    type="button"
                    className={`${styles.tabBtn} ${activeTab === 'submissions' ? styles.activeTab : ''}`}
                    onClick={() => setActiveTab('submissions')}
                >
                    <FaClock size={13} />
                    <span>Verifications</span>
                    {pendingSubs.length > 0 && (
                        <span className={styles.tabBadge}>{pendingSubs.length}</span>
                    )}
                </button>

                <button
                    type="button"
                    className={`${styles.tabBtn} ${activeTab === 'ledger' ? styles.activeTab : ''}`}
                    onClick={() => setActiveTab('ledger')}
                >
                    <FaUsers size={13} />
                    <span><span className={styles.desktopOnly}>Customer </span>Ledger</span>
                </button>
            </div>

            {loading ? (
                <div className={styles.loadingBox}>
                    <i className="pi pi-spin pi-spinner" style={{ fontSize: '2.5rem', color: 'var(--primary-color)' }}></i>
                    <div style={{ marginTop: '1rem' }}>Loading payments data...</div>
                </div>
            ) : (
                <>
                    {/* TAB 1: PENDING VERIFICATIONS */}
                    {activeTab === 'submissions' && (
                        <div className={styles.tabContent}>
                            <div className={styles.sectionHeader}>
                                <div>
                                    <h2 className={styles.sectionTitle}>Verification Queue</h2>
                                    <p className={styles.sectionSub}>
                                        Match the 12-digit UTR with your bank SMS or GPay/PhonePe business transaction records.
                                    </p>
                                </div>
                            </div>

                            {submissions.length === 0 ? (
                                <div className={styles.emptyCard}>
                                    <FaCheck size={32} color="#10ac84" style={{ marginBottom: '10px' }} />
                                    <div className={styles.emptyTitle}>No Submissions Found</div>
                                    <div className={styles.emptySub}>
                                        Customer UPI payments will appear here as soon as they submit their 12-digit UTR.
                                    </div>
                                </div>
                            ) : (
                                <div className={styles.submissionsList}>
                                    {submissions.map(sub => (
                                        <div key={sub.id} className={`${styles.subCard} ${styles[sub.status]}`}>
                                            <div className={styles.subCardTop}>
                                                <div className={styles.subCustomerGroup}>
                                                    <div className={styles.subAvatar}>{sub.userAvatar || '👤'}</div>
                                                    <div className={styles.subCustomerDetails}>
                                                        <div className={styles.subCustomerName}>{sub.userName}</div>
                                                        <div className={styles.subTimestamp}>
                                                            {new Date(sub.createdAt).toLocaleDateString('en-IN', {
                                                                day: '2-digit',
                                                                month: 'short',
                                                                hour: '2-digit',
                                                                minute: '2-digit',
                                                            })}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className={styles.subAmountGroup}>
                                                    <div className={styles.subAmountBadge}>
                                                        ₹{sub.amount.toLocaleString('en-IN')}
                                                    </div>
                                                    <StatusBadge status={sub.status} />
                                                </div>
                                            </div>

                                            {/* UTR & App Row */}
                                            <div className={styles.subUtrRow}>
                                                <div className={styles.subAppTag}>
                                                    App: <strong>{sub.app}</strong>
                                                </div>
                                                <div className={styles.subUtrBox}>
                                                    <span className={styles.utrLabel}>UTR Ref:</span>
                                                    <code className={styles.utrCode}>{sub.utr}</code>
                                                    <AppButton
                                                        label="Copy"
                                                        size="sm"
                                                        variant="secondary"
                                                        icon={<FaCopy size={10} />}
                                                        onClick={() => handleCopyUtr(sub.utr)}
                                                        style={{ height: '26px', padding: '0 8px', fontSize: '11px', borderRadius: '6px' }}
                                                    />
                                                </div>
                                            </div>

                                            {sub.note && (
                                                <div className={styles.subNote}>
                                                    Note: "{sub.note}"
                                                </div>
                                            )}

                                            {sub.proofUrl && (
                                                <div className={styles.subProofRow}>
                                                    <img
                                                        src={sub.proofUrl}
                                                        alt="Payment screenshot"
                                                        className={styles.subProofThumb}
                                                        onClick={() => setReceiptModal(sub)}
                                                    />
                                                    <span className={styles.subProofHint}>
                                                        Payment screenshot attached
                                                    </span>
                                                    <AppButton
                                                        label="View Receipt"
                                                        variant="secondary"
                                                        size="sm"
                                                        icon={<FaImage size={12} />}
                                                        onClick={() => setReceiptModal(sub)}
                                                    />
                                                </div>
                                            )}

                                            {sub.rejectReason && (
                                                <div className={styles.rejectionReasonBox}>
                                                    <FaExclamationTriangle size={13} color="#c53030" />
                                                    <span>Rejected: {sub.rejectReason}</span>
                                                </div>
                                            )}

                                            {sub.status === 'pending' && (
                                                <div className={styles.subActionsRow}>
                                                    <AppButton
                                                        label="Confirm"
                                                        variant="primary"
                                                        size="sm"
                                                        icon={<FaCheck size={11} />}
                                                        loading={processingId === sub.id}
                                                        disabled={processingId !== null}
                                                        onClick={() => handleConfirm(sub)}
                                                        style={{ flex: 1, minWidth: 0, height: '40px' }}
                                                    />
                                                    <AppButton
                                                        label="Reject"
                                                        variant="danger"
                                                        size="sm"
                                                        icon={<FaTimes size={11} />}
                                                        disabled={processingId !== null}
                                                        onClick={() => {
                                                            setRejectModal(sub)
                                                            setRejectReason('')
                                                        }}
                                                        style={{ flex: 1, minWidth: 0, height: '40px', background: '#fff5f5' }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 2: CUSTOMER LEDGER */}
                    {activeTab === 'ledger' && (
                        <div className={styles.tabContent}>
                            <div className={styles.ledgerControlsRow}>
                                <div className={styles.searchWrap}>
                                    <AppInput
                                        placeholder="Search customer by name..."
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.value)}
                                        icon={<FaSearch size={14} />}
                                    />
                                </div>

                                <div className={styles.filterChipsRow}>
                                    {['all', 'unpaid', 'partial', 'paid'].map(st => (
                                        <button
                                            key={st}
                                            type="button"
                                            className={`${styles.filterChip} ${statusFilter === st ? styles.activeFilterChip : ''}`}
                                            onClick={() => setStatusFilter(st)}
                                        >
                                            {st.toUpperCase()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Desktop Spreadsheet Table View */}
                            <div className={styles.desktopTableWrap}>
                                <table className={styles.ledgerTable}>
                                    <thead>
                                        <tr>
                                            <th>Customer</th>
                                            <th>Total Billed</th>
                                            <th>Amount Paid</th>
                                            <th>Balance Due</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredLedger.length === 0 ? (
                                            <tr>
                                                <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem' }}>
                                                    No customer billing records found matching your filters.
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredLedger.map(item => (
                                                <tr key={item.userId}>
                                                    <td>
                                                        <div className={styles.customerCell}>
                                                            <div className={styles.tableAvatar}>{item.avatar || '👤'}</div>
                                                            <div>
                                                                <div className={styles.customerName}>{item.userName}</div>
                                                                <div className={styles.customerPhone}>{item.phone}</div>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <strong>₹{item.totalDue?.toLocaleString('en-IN')}</strong>
                                                    </td>
                                                    <td style={{ color: '#10ac84', fontWeight: 600 }}>
                                                        ₹{item.amountPaid?.toLocaleString('en-IN')}
                                                    </td>
                                                    <td>
                                                        <strong style={{ color: item.balanceDue > 0 ? '#e53e3e' : '#10ac84' }}>
                                                            ₹{item.balanceDue?.toLocaleString('en-IN')}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <StatusBadge status={item.status} />
                                                    </td>
                                                    <td>
                                                        <AppButton
                                                            label="Record Cash"
                                                            variant="secondary"
                                                            size="sm"
                                                            icon={<FaMoneyBillWave size={12} />}
                                                            title="Record cash or direct offline payment"
                                                            onClick={() => setPaymentModalCustomer(item)}
                                                        />
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Mobile Customer Cards View (Shown on phones) */}
                            <div className={styles.mobileLedgerWrap}>
                                {filteredLedger.length === 0 ? (
                                    <div className={styles.emptyCard}>
                                        <div className={styles.emptyTitle}>No Customers Found</div>
                                        <div className={styles.emptySub}>No customer billing records match your filter.</div>
                                    </div>
                                ) : (
                                    filteredLedger.map(item => (
                                        <div key={item.userId} className={styles.mobileCustomerCard}>
                                            <div className={styles.mobileCustomerHead}>
                                                <div className={styles.customerCell}>
                                                    <div className={styles.tableAvatar}>{item.avatar || '👤'}</div>
                                                    <div>
                                                        <div className={styles.customerName}>{item.userName}</div>
                                                        {item.phone && (
                                                            <a href={`tel:${item.phone}`} className={styles.customerPhoneLink}>
                                                                📞 {item.phone}
                                                            </a>
                                                        )}
                                                    </div>
                                                </div>
                                                <StatusBadge status={item.status} />
                                            </div>

                                            <div className={styles.mobileCustomerStatsRow}>
                                                <div className={styles.mobileCustomerStatItem}>
                                                    <span className={styles.mobileStatLabel}>Billed</span>
                                                    <span className={styles.mobileStatValue}>
                                                        ₹{item.totalDue?.toLocaleString('en-IN')}
                                                    </span>
                                                </div>
                                                <div className={styles.mobileCustomerStatItem}>
                                                    <span className={styles.mobileStatLabel}>Paid</span>
                                                    <span className={styles.mobileStatValue} style={{ color: '#10ac84' }}>
                                                        ₹{item.amountPaid?.toLocaleString('en-IN')}
                                                    </span>
                                                </div>
                                                <div className={styles.mobileCustomerStatItem}>
                                                    <span className={styles.mobileStatLabel}>Due</span>
                                                    <span
                                                        className={styles.mobileStatValue}
                                                        style={{ color: item.balanceDue > 0 ? '#e53e3e' : '#10ac84' }}
                                                    >
                                                        ₹{item.balanceDue?.toLocaleString('en-IN')}
                                                    </span>
                                                </div>
                                            </div>

                                            <AppButton
                                                label="Record Cash / Offline Payment"
                                                variant="secondary"
                                                fullWidth
                                                icon={<FaMoneyBillWave size={14} />}
                                                onClick={() => setPaymentModalCustomer(item)}
                                            />
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* REJECTION REASON MODAL */}
            {rejectModal && (
                <div className={styles.modalOverlay} onClick={() => setRejectModal(null)}>
                    <div className={styles.modalCard} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <h3 className={styles.modalTitle}>Reject Payment Submission</h3>
                            <button
                                type="button"
                                className={styles.modalCloseBtn}
                                onClick={() => setRejectModal(null)}
                            >
                                <FaTimes size={16} />
                            </button>
                        </div>

                        <div className={styles.modalBody}>
                            <p style={{ fontSize: '13px', color: 'var(--text-color-secondary)', margin: 0 }}>
                                Rejecting submission of <strong>₹{rejectModal.amount}</strong> for{' '}
                                <strong>{rejectModal.userName}</strong> (UTR: <code>{rejectModal.utr}</code>).
                            </p>

                            <div style={{ marginTop: '1rem' }}>
                                <AppInput
                                    label="Reason for Rejection"
                                    placeholder="e.g. UTR reference not found in bank statement"
                                    value={rejectReason}
                                    onChange={e => setRejectReason(e.value)}
                                    autoFocus
                                />
                                <span className={styles.settingsHint} style={{ marginTop: '4px', display: 'block' }}>
                                    This reason will be visible to the customer on their bill so they can correct it.
                                </span>
                            </div>
                        </div>

                        <div className={styles.modalFooter}>
                            <AppButton
                                label="Cancel"
                                variant="secondary"
                                onClick={() => setRejectModal(null)}
                            />
                            <AppButton
                                label="Confirm Rejection"
                                variant="danger"
                                loading={processingId === rejectModal.id}
                                onClick={handleRejectSubmit}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* RECEIPT PREVIEW MODAL */}
            {receiptModal && (
                <div className={styles.modalOverlay} onClick={() => setReceiptModal(null)}>
                    <div className={styles.modalCard} onClick={e => e.stopPropagation()}>
                        <div className={styles.modalHeader}>
                            <div>
                                <h3 className={styles.modalTitle}>
                                    {receiptModal.userName} • ₹{receiptModal.amount.toLocaleString('en-IN')}
                                </h3>
                                <div className={styles.receiptSubtitle}>
                                    {receiptModal.app} • UTR: <code>{receiptModal.utr}</code>
                                </div>
                            </div>
                            <button
                                type="button"
                                className={styles.modalCloseBtn}
                                onClick={() => setReceiptModal(null)}
                            >
                                <FaTimes size={16} />
                            </button>
                        </div>

                        <div className={styles.receiptImageWrap}>
                            <img
                                src={receiptModal.proofUrl}
                                alt="Payment receipt"
                                className={styles.receiptFullImg}
                            />
                        </div>

                        <div className={styles.modalFooter}>
                            {receiptModal.status === 'pending' ? (
                                <>
                                    <AppButton
                                        label="Reject"
                                        variant="danger"
                                        size="sm"
                                        icon={<FaTimes size={11} />}
                                        disabled={processingId !== null}
                                        onClick={() => {
                                            const target = receiptModal
                                            setReceiptModal(null)
                                            setRejectModal(target)
                                            setRejectReason('')
                                        }}
                                        style={{ flex: 1, height: '40px', background: '#fff5f5' }}
                                    />
                                    <AppButton
                                        label="Confirm"
                                        variant="primary"
                                        size="sm"
                                        icon={<FaCheck size={11} />}
                                        loading={processingId === receiptModal.id}
                                        disabled={processingId !== null}
                                        onClick={() => handleConfirm(receiptModal)}
                                        style={{ flex: 1, height: '40px' }}
                                    />
                                </>
                            ) : (
                                <AppButton
                                    label="Close"
                                    variant="secondary"
                                    onClick={() => setReceiptModal(null)}
                                    fullWidth
                                />
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* RECORD CASH MODAL */}
            {paymentModalCustomer && (
                <PaymentModal
                    customer={{
                        ...paymentModalCustomer,
                        id: paymentModalCustomer.userId,
                        name: paymentModalCustomer.userName,
                        total: paymentModalCustomer.totalDue,
                    }}
                    centerId={centerId}
                    onClose={() => setPaymentModalCustomer(null)}
                    onSuccess={() => {
                        setPaymentModalCustomer(null)
                        reloadCenterData()
                    }}
                />
            )}
        </div>
    )
}

export default CenterPaymentsPage
