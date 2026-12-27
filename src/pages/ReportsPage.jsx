import { useState, useEffect, useRef } from 'react'
import { Toast } from 'primereact/toast'
import clsx from 'clsx'
import AppDataTable from '../components/AppDataTable'
import AppDropdown from '../components/AppDropdown'
import StatusBadge from '../components/StatusBadge'
import { getTiffinUsers } from '../services/userService'
import { getBillingReport } from '../services/reportService'
import { formatDate } from '../utils/formatDate'
import { useAuth } from '../context/AuthContext'
import TiffinMobileCard from '../components/TiffinMobileCard/TiffinMobileCard'
import styles from './ReportsPage.module.css'

// Build last 6 months dynamically
const buildMonthOptions = () => {
    const options = []
    const now = new Date()
    for (let i = 0; i < 6; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
        const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

        const label = d.toLocaleString('en-IN', {
            month: 'long',
            year: 'numeric',
        })
        options.push({
            label,
            value,
            month: d.getMonth() + 1,
            year: d.getFullYear(),
        })
    }
    return options
}

const MONTHS = buildMonthOptions()

const STATUS_OPTIONS = [
    { label: 'All entries', value: 'all' },
    { label: 'Approved', value: 'approved' },
    { label: 'Pending', value: 'pending' },
    { label: 'Rejected', value: 'rejected' },
]

const COUNT_COLORS = {
    all: { bg: '#F1EFE8', color: '#2C2C2A' },
    approved: { bg: '#E1F5EE', color: '#085041' },
    pending: { bg: '#FAEEDA', color: '#633806' },
    rejected: { bg: '#FCEBEB', color: '#791F1F' },
}

const ReportsPage = () => {
    const toast = useRef(null)
    const { currentUser } = useAuth()
    const [reportPage, setReportPage] = useState(1)
    const [reportPagination, setReportPagination] = useState(null)
    const PAGE_SIZE = 10

    const centerId = currentUser?.centerId || 1

    // ── Filter state ───────────────────────────────────────
    const [month, setMonth] = useState(MONTHS[0].value)
    const [customerFilter, setCustomerFilter] = useState('all')
    const [statusFilter, setStatusFilter] = useState('all')

    // ── Remote data ────────────────────────────────────────
    const [customers, setCustomers] = useState([])
    const [reportData, setReportData] = useState(null)
    const [loadedReportKey, setLoadedReportKey] = useState(null)

    const reportKey = `${centerId}|${month}|${customerFilter}|${statusFilter}|${reportPage}`
    const reportLoading = loadedReportKey !== reportKey

    // ── Load customers once ────────────────────────────────
    useEffect(() => {
        getTiffinUsers(centerId)
            .then(data => setCustomers(Array.isArray(data) ? data : []))
            .catch(err => console.error('Load customers error:', err))
    }, [centerId])

    // ── Load billing report on filter change ──────────────
    useEffect(() => {
        let isMounted = true

        getBillingReport({
            centerId,
            month,
            userId: customerFilter !== 'all' ? customerFilter : undefined,
            status: statusFilter !== 'all' ? statusFilter : undefined,
            page: reportPage,
            limit: PAGE_SIZE,
        })
            .then(data => {
                if (!isMounted) return
                if (data?.entries && data?.pagination) {
                    setReportData(data)
                    setReportPagination(data.pagination)
                } else {
                    setReportData(data)
                    setReportPagination(null)
                }
            })
            .catch(err => {
                if (!isMounted) return
                console.error('Billing report error:', err)
                toast.current?.show({ severity: 'error', summary: 'Failed to load report', life: 3000 })
            })
            .finally(() => {
                if (isMounted) setLoadedReportKey(reportKey)
            })

        return () => {
            isMounted = false
        }
    }, [centerId, month, customerFilter, statusFilter, reportPage, reportKey])

    // ── Customer change ────────────────────────────────────
    const handleCustomerChange = (val) => {
        setCustomerFilter(val)
        setReportPage(1)
    }

    // ── Derived from reportData ────────────────────────────
    const tableData = reportData?.entries || []
    const customerTotals = reportData?.customerTotals || []
    const grandTotal = reportData?.grandTotal || 0
    const statusCounts = reportData?.statusCounts || { all: 0, approved: 0, pending: 0, rejected: 0 }

    const customerOptions = [
        { label: 'All customers', value: 'all' },
        ...customers.map(u => ({ label: u.name, value: u.id })),
    ]

    // ── Table columns ──────────────────────────────────────
    const columns = [
        { header: 'Date', body: row => formatDate(row.date || row.entryDate), noWrap: true },
        { header: 'Customer', body: row => row.user?.name || row.userName || '—', noWrap: true },
        { header: 'Shift', body: row => <StatusBadge status={row.shift || 'morning'} /> },
        { header: 'Type', body: row => <StatusBadge status={row.tiffinType || row.type} /> },
        { header: 'Chapati', body: row => row.chapatiCount || '—', align: 'center' },
        {
            header: 'Amount',
            body: row => (
                <span className={clsx(styles.amount, row.status !== 'approved' && styles.amountMuted)}>
                    {row.amount ? `₹${row.amount}` : '—'}
                </span>
            ),
        },
        { header: 'Status', body: row => <StatusBadge status={row.status} /> },
    ]

    return (
        <div className={styles.page}>
            <Toast ref={toast} />

            {/* ── Filters ────────────────────────────────────── */}
            <div className={styles.filters}>
                <div className={styles.filterItem}>
                    <AppDropdown
                        label='Month'
                        value={month}
                        options={MONTHS}
                        onChange={e => { setMonth(e.value); setReportPage(1) }}
                    />
                </div>
                <div className={styles.filterItem}>
                    <AppDropdown
                        label='Customer'
                        value={customerFilter}
                        options={customerOptions}
                        onChange={e => handleCustomerChange(e.value)}
                    />
                </div>
            </div>

            {/* ── Status tabs ────────────────────────────────── */}
            <div className={styles.statusTabs}>
                {STATUS_OPTIONS.map(opt => {
                    const isActive = statusFilter === opt.value
                    const cc = COUNT_COLORS[opt.value]
                    return (
                        <button
                            key={opt.value}
                            onClick={() => { setStatusFilter(opt.value); setReportPage(1) }}
                            className={clsx(styles.statusTab, isActive && styles.active)}
                        >
                            {opt.label}
                            <span
                                className={styles.tabCount}
                                style={{
                                    background: isActive ? 'var(--primary-color)' : cc.bg,
                                    color: isActive ? '#fff' : cc.color,
                                }}
                            >
                                {reportLoading ? '...' : statusCounts[opt.value] ?? 0}
                            </span>
                        </button>
                    )
                })}
            </div>

            {/* ── Billing totals ──────────────────────────────── */}
            <div className={styles.totalsGrid}>
                {reportLoading
                    ? [1, 2, 3].map(i => <div key={i} style={{ height: '90px', borderRadius: '12px', background: 'var(--surface-border)', animation: 'pulse 1.2s infinite' }} />)
                    : <>
                        {customerTotals.map(u => (
                            <div key={u.userId || u.name} className={styles.totalCard}>
                                <div className={styles.totalLabel}>{u.name}</div>
                                <div className={styles.totalValue}>₹{u.total}</div>
                                <div className={styles.totalSub}>{u.count} tiffins</div>
                            </div>
                        ))}
                        <div className={clsx(styles.totalCard, styles.grand)}>
                            <div className={clsx(styles.totalLabel, styles.grand)}>Grand total</div>
                            <div className={clsx(styles.totalValue, styles.grand)}>₹{grandTotal}</div>
                            <div className={clsx(styles.totalSub, styles.grand)}>approved only</div>
                        </div>
                    </>
                }
            </div>

            {/* ── Info banner ─────────────────────────────────── */}
            {statusFilter !== 'all' && statusFilter !== 'approved' && (
                <div className={styles.infoBanner}>
                    <i className='pi pi-info-circle' />
                    Billing totals above always show <strong>approved entries only</strong>,
                    regardless of the status filter applied to the table.
                </div>
            )}

            {/* ── Detailed log table ──────────────────────────── */}
            <div className={styles.tableCard}>
                <div className={styles.tableHead}>
                    <span>Detailed log</span>
                    <span className={styles.tableCount}>
                        {reportLoading ? '...' : `${reportPagination?.total ?? tableData.length} entr${(reportPagination?.total ?? tableData.length) === 1 ? 'y' : 'ies'}`}
                    </span>
                </div>
                <AppDataTable
                    columns={columns}
                    data={tableData}
                    loading={reportLoading}
                    emptyMessage='No entries found for selected filters.'
                    pageSize={PAGE_SIZE}
                    serverPagination={reportPagination}
                    onPageChange={(p) => setReportPage(p)}
                    renderMobileCard={(row) => <TiffinMobileCard row={row} />}
                />
            </div>

        </div>
    )
}

export default ReportsPage