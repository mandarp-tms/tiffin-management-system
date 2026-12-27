import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { FaRupeeSign, FaClock } from 'react-icons/fa'
import { useAuth } from '../context/AuthContext'
import { PATHS } from '../routes'
import AppButton from '../components/AppButton'
import AppDataTable from '../components/AppDataTable'
import AppInput from '../components/AppInput'
import StatusBadge from '../components/StatusBadge'
import apiClient from '../utils/apiClient'
import styles from './MyPaymentsPage.module.css'

const normalizeTxStatus = (status) => {
    if (!status || status === 'confirmed' || status === 'paid') return 'paid'
    if (status === 'pending' || status === 'verifying') return 'verifying'
    if (status === 'rejected') return 'rejected'
    return status
}

const getAmountColor = (status) => {
    if (status === 'verifying') return '#b7791f'
    if (status === 'rejected') return '#a32d2d'
    return '#0F6E56'
} 

const MyPaymentsPage = () => {
    const { currentUser } = useAuth()
    const navigate = useNavigate()
    const centerId = currentUser?.centerId || 1
    
    // Default to All Months (empty string)
    const [month, setMonth] = useState('')
    
    const [data, setData] = useState([])
    const [loading, setLoading] = useState(true)
    const [page, setPage] = useState(1)
    const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 0, limit: 10 })
    const [stats, setStats] = useState({ totalBilled: 0, totalPaid: 0, verifyingAmount: 0, totalBalance: 0 })

    const extractTransactions = (bills) => {
        const txns = []
        bills.forEach(b => {
            if (b.transactions && Array.isArray(b.transactions)) {
                b.transactions.forEach(t => {
                    txns.push({
                        ...t,
                        periodMonth: b.periodMonth,
                        periodYear: b.periodYear,
                        billStatus: b.status,
                        billBalance: b.balanceDue
                    })
                })
            }
        })
        txns.sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt))
        return txns
    }

    const fetchCountAndList = useCallback(async () => {
        if (!currentUser) return
        setLoading(true)
        try {
            const params = { centerId, month }
            
            // Fire both in parallel when filter changes
            const [countRes, listRes] = await Promise.all([
                apiClient.get('/payments/count', { params }),
                apiClient.get('/payments/list', { params: { ...params, page: 1, limit: 10 } })
            ])
            
            // countRes and listRes are already the unpacked JSON body: { success: true, data: ... }
            const statsData = countRes.data || {}
            const total = statsData.count || 0
            
            setStats({
                totalBilled: statsData.totalBilled || 0,
                totalPaid: statsData.totalPaid || 0,
                verifyingAmount: statsData.verifyingAmount || 0,
                totalBalance: statsData.totalBalance || 0,
            })
            
            setData(extractTransactions(listRes.data || []))
            setPagination({
                page: 1,
                limit: 10,
                total,
                totalPages: Math.ceil(total / 10)
            })
            setPage(1)
        } catch (err) {
            console.error('Fetch payments error:', err)
        } finally {
            setLoading(false)
        }
    }, [currentUser, centerId, month])

    const fetchListPageOnly = useCallback(async (newPage) => {
        if (!currentUser) return
        setLoading(true)
        try {
            const params = { 
                centerId, 
                month,
                page: newPage,
                limit: 10
            }
            
            const listRes = await apiClient.get('/payments/list', { params })
            setData(extractTransactions(listRes.data || []))
            setPagination(prev => ({ ...prev, page: newPage }))
            setPage(newPage)
        } catch (err) {
            console.error('Fetch payments list error:', err)
        } finally {
            setLoading(false)
        }
    }, [currentUser, centerId, month])

    // When month changes, fetch both count and list (reset to page 1)
    useEffect(() => {
        fetchCountAndList()
    }, [fetchCountAndList])

    // Handle pagination (only fetch list)
    const handlePageChange = (newPage) => {
        if (newPage === page) return
        fetchListPageOnly(newPage)
    }

    const columns = [
        { 
            header: 'Date', 
            body: row => new Date(row.paidAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        },
        { 
            header: 'For Month', 
            body: row => {
                const d = new Date(row.periodYear, row.periodMonth - 1, 1)
                return d.toLocaleString('en-IN', { month: 'long', year: 'numeric' })
            }
        },
        {
            header: 'Amount',
            body: row => {
                const status = normalizeTxStatus(row.status)
                return <span style={{ fontWeight: 600, color: getAmountColor(status) }}>₹{row.amount}</span>
            }
        },
        { header: 'Method', body: row => <span style={{ textTransform: 'capitalize' }}>{row.method}</span> },
        { header: 'Status', body: row => <StatusBadge status={normalizeTxStatus(row.status)} /> },
        { header: 'Recorded By', body: row => row.recordedByName || 'System' }
    ]

    const renderMobileCard = (row) => {
        const d = new Date(row.periodYear, row.periodMonth - 1, 1)
        const monthStr = d.toLocaleString('en-IN', { month: 'short', year: 'numeric' })
        const dateStr = new Date(row.paidAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
        const status = normalizeTxStatus(row.status)
        
        return (
            <div className={styles.mobileCard}>
                <div className={styles.mobileCardHeader}>
                    <span className={styles.mobileMonth}>{dateStr}</span>
                    <StatusBadge status={status} />
                </div>
                <div className={styles.mobileCardGrid}>
                    <div className={styles.mobileCardItem}>
                        <span className={styles.mobileCardLabel}>For Month</span>
                        <span className={styles.mobileCardValue}>{monthStr}</span>
                    </div>
                    <div className={styles.mobileCardItem}>
                        <span className={styles.mobileCardLabel}>Amount</span>
                        <span className={styles.mobileCardValue} style={{ color: getAmountColor(status) }}>₹{row.amount}</span>
                    </div>
                    <div className={styles.mobileCardItem}>
                        <span className={styles.mobileCardLabel}>Method</span>
                        <span className={styles.mobileCardValue} style={{ textTransform: 'capitalize' }}>{row.method}</span>
                    </div>
                    <div className={styles.mobileCardItem}>
                        <span className={styles.mobileCardLabel}>Recorded By</span>
                        <span className={styles.mobileCardValue}>{row.recordedByName || 'System'}</span>
                    </div>
                </div>
            </div>
        )
    }

    const isVerifying = stats.verifyingAmount > 0

    const handlePayPendingBill = () => {
        if (isVerifying) return
        navigate(PATHS.BILL_PAYMENT)
    }

    return (
        <div className={styles.page}>
            <div className={styles.headerRow}>
                <div className={styles.pageTitle}>My Payments</div>
                {!loading && stats.totalBalance > 0 && (
                    <AppButton
                        label='Pay Pending Bill'
                        icon={isVerifying ? <FaClock size={12} /> : <FaRupeeSign size={12} />}
                        variant='primary'
                        size='sm'
                        disabled={isVerifying}
                        title={isVerifying ? 'A payment is currently under verification. Please wait until it is confirmed.' : undefined}
                        onClick={handlePayPendingBill}
                    />
                )}
            </div>

            <div className={styles.filters} style={{ marginBottom: '1.5rem' }}>
                <div className={styles.filterItem}>
                    <AppInput
                        type='month'
                        label='Filter by Month'
                        value={month}
                        onChange={e => setMonth(e.value)}
                    />
                </div>
            </div>

            {!loading && isVerifying && (
                <div className={styles.verifyingNotice}>
                    <FaClock size={14} className={styles.verifyingNoticeIcon} />
                    <span>
                        Payment of <strong>₹{stats.verifyingAmount}</strong> is under verification. You can make a new payment once it is verified.
                    </span>
                </div>
            )}

            {!loading && (
                <div className={styles.statsGrid} style={{ marginBottom: '1.5rem' }}>
                    <div className={styles.statCard}>
                        <div className={styles.statLabel}>Total Billed</div>
                        <div className={styles.statValue}>₹{stats.totalBilled}</div>
                    </div>
                    <div className={styles.statCard}>
                        <div className={styles.statLabel}>Total Paid</div>
                        <div className={`${styles.statValue} ${styles.green}`}>₹{stats.totalPaid}</div>
                    </div>
                    <div className={styles.statCard}>
                        <div className={styles.statLabel} style={{ color: '#b7791f' }}>Verifying</div>
                        <div className={styles.statValue} style={{ color: '#b7791f' }}>₹{stats.verifyingAmount}</div>
                    </div>
                    <div className={styles.statCard}>
                        <div className={styles.statLabel} style={{ color: 'var(--red-500, #ff6b6b)' }}>Pending Balance</div>
                        <div className={styles.statValue} style={{ color: 'var(--red-500, #ff6b6b)' }}>₹{stats.totalBalance}</div>
                    </div>
                </div>
            )}

            <div className={styles.tableCard}>
                <div className={styles.tableHead}>
                    <span>Payment History</span>
                    <span className={styles.tableCount}>
                        {loading ? '...' : `${data.length} transaction${data.length === 1 ? '' : 's'}`}
                    </span>
                </div>
                <AppDataTable
                    columns={columns}
                    data={data}
                    loading={loading}
                    emptyMessage='No transactions found for this period.'
                    pageSize={10}
                    serverPagination={pagination}
                    onPageChange={handlePageChange}
                    renderMobileCard={renderMobileCard}
                />
            </div>
        </div>
    )
}

export default MyPaymentsPage
