import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { getTiffinUsers } from '../services/userService'
import { getPaymentInfo } from '../services/paymentService'
import { ROLES } from '../utils/constants'
import StatusBadge from '../components/StatusBadge'
import AppButton from '../components/AppButton'
import { FaPlus, FaWhatsapp } from 'react-icons/fa'
import styles from './UsersPage.module.css'
import { useNavigate } from 'react-router-dom'
import {
    normalizeAndValidateMobile,
    sendWhatsAppNotification
} from '../utils/whatsappUtils'

const UsersPage = () => {
    const navigate = useNavigate()
    const { currentUser, isRole } = useAuth()

    const centerId = currentUser?.centerId || 1

    const isCenter = isRole(ROLES.CENTER)
    const isAdmin = isRole(ROLES.ADMIN)
    const canViewCustomers = isCenter || isAdmin

    const [customers, setCustomers] = useState([])
    const [loading, setLoading] = useState(canViewCustomers)
    const [notifyingId, setNotifyingId] = useState(null)

    useEffect(() => {
        if (!canViewCustomers) return

        let isMounted = true

        getTiffinUsers(centerId)
            .then(data => {
                if (!isMounted) return
                setCustomers(Array.isArray(data) ? data : [])
            })
            .catch(err => {
                if (!isMounted) return
                console.error('Load customers error:', err)
                setCustomers([])
            })
            .finally(() => {
                if (isMounted) setLoading(false)
            })

        return () => {
            isMounted = false
        }
    }, [centerId, canViewCustomers])

    const handleNotifyWhatsApp = async (customer) => {
        const mobile = normalizeAndValidateMobile(customer.phone)

        if (!mobile) return

        // Open immediately to avoid popup blockers.
        const popup = window.open('', '_blank')

        if (!popup) {
            alert('Please allow popups for this website to open WhatsApp.')
            return
        }

        setNotifyingId(customer.id)

        try {
            const response = await getPaymentInfo(
                customer.id,
                customer.centerId || centerId
            )

            // Support both direct and nested API response formats.
            const data = response?.data || response

            const totalPending = Number(
                data?.total_pending_amount || 0
            )

            if (totalPending <= 0) {
                if (!popup.closed) popup.close()

                alert(`${customer.name} has no pending balance.`)
                return
            }

            sendWhatsAppNotification(
                customer.phone,
                customer.name,
                totalPending,
                {
                    pendingMonths: data?.months || [],
                    centerName: data?.center?.centerName || '',
                    popupWindow: popup,
                }
            )
        } catch (err) {
            if (popup && !popup.closed) popup.close()

            console.error('WhatsApp notification error:', err)

            alert(
                err?.response?.data?.message ||
                err?.message ||
                'Could not fetch bill details for WhatsApp reminder'
            )
        } finally {
            setNotifyingId(null)
        }
    }

    const statCells = (u) => [
        {
            label: 'Total amount',
            value: `₹${u.total}`,
            color: '#000000'
        },
        {
            label: 'Tiffins taken',
            value: u.approved,
            color: 'var(--text-color)'
        },
        {
            label: 'Pending',
            value: u.pending,
            color: '#BA7517'
        },
        {
            label: 'Favourite',
            value: u.favouriteType
                ? String(u.favouriteType).charAt(0).toUpperCase() +
                String(u.favouriteType).slice(1)
                : '—',
            color: '#534AB7'
        },
    ]

    return (
        <div className={styles.page}>

            <div className={styles.header}>
                <div className={styles.sub}>
                    {loading
                        ? '...'
                        : `${customers.length} active customers`}
                </div>

                {isCenter && (
                    <AppButton
                        label='Add customer'
                        icon={<FaPlus size={12} />}
                        variant='primary'
                        size='sm'
                        onClick={() => navigate('/module/customer/add')}
                    />
                )}
            </div>

            {!canViewCustomers ? (
                <div style={{
                    padding: '2rem',
                    textAlign: 'center',
                    color: 'var(--text-color-secondary)',
                    fontSize: '13px',
                }}>
                    You do not have permission to view this page.
                </div>
            ) : loading ? (
                <div style={{
                    padding: '2rem',
                    textAlign: 'center',
                    color: 'var(--text-color-secondary)',
                    fontSize: '13px',
                }}>
                    <i
                        className='pi pi-spin pi-spinner'
                        style={{
                            fontSize: '20px',
                            marginBottom: '8px',
                            display: 'block'
                        }}
                    />
                    Loading customers...
                </div>
            ) : customers.length === 0 ? (
                <div style={{
                    padding: '2rem',
                    textAlign: 'center',
                    color: 'var(--text-color-secondary)',
                    fontSize: '13px',
                }}>
                    No customers found.
                </div>
            ) : (
                <div className={styles.grid}>
                    {customers.map(u => (
                        <div key={u.id} className={styles.card}>

                            <div className={styles.cardHead}>
                                <div className={styles.avatar}>
                                    {u.avatar}
                                </div>

                                <div style={{
                                    flex: 1,
                                    minWidth: 0
                                }}>
                                    <div className={styles.name}>
                                        {u.name}
                                    </div>

                                    <div className={styles.username}>
                                        @{u.username}
                                    </div>
                                </div>

                                <StatusBadge status='active' />
                            </div>

                            <div className={styles.statsGrid}>
                                {statCells(u).map((stat, i) => (
                                    <div
                                        key={stat.label}
                                        className={`
                                            ${styles.statCell}
                                            ${i % 2 === 0 ? styles.borderRight : ''}
                                            ${i < 2 ? styles.borderBottom : ''}
                                        `}
                                    >
                                        <div className={styles.statCellLabel}>
                                            {stat.label}
                                        </div>

                                        <div
                                            className={styles.statCellValue}
                                            style={{ color: stat.color }}
                                        >
                                            {stat.value}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className={styles.paymentSection}>
                                <div className={styles.paymentRow}>
                                    <div>
                                        <div className={styles.paymentLabel}>
                                            Overall payment
                                        </div>

                                        <div className={styles.paymentAmounts}>
                                            <span className={styles.paidAmt}>
                                                ₹{u.amountPaid} paid
                                            </span>

                                            {u.balanceDue > 0 && (
                                                <span className={styles.balanceAmt}>
                                                    · ₹{u.balanceDue} due
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className={styles.paymentRight}>
                                        {isCenter && (
                                            <AppButton
                                                label='Notify'
                                                title='Notify via WhatsApp'
                                                icon={
                                                    <FaWhatsapp
                                                        size={14}
                                                        color='#FFFFFF'
                                                    />
                                                }
                                                variant='primary'
                                                size='sm'
                                                loading={notifyingId === u.id}
                                                disabled={notifyingId !== null}
                                                onClick={() => handleNotifyWhatsApp(u)}
                                                style={{
                                                    backgroundColor: '#25D366',
                                                    borderColor: '#25D366',
                                                    color: '#FFFFFF',
                                                }}
                                            />
                                        )}
                                    </div>
                                </div>
                            </div>

                        </div>
                    ))}
                </div>
            )}

        </div>
    )
}

export default UsersPage