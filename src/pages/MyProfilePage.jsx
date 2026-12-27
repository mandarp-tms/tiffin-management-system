import { useState, useEffect, useRef, useCallback } from 'react'
import clsx from 'clsx'
import { Toast } from 'primereact/toast'
import { FaPencilAlt, FaRupeeSign } from 'react-icons/fa'
import { useAuth } from '../context/AuthContext'
import AppInput from '../components/AppInput'
import AppButton from '../components/AppButton'
import {
    profileConfig,
    getProfileConfig,
    updateProfileConfig,
    buildProfileUpdatePayload,
    formatPhoneDisplay,
    getInitials,
    normalizePhone,
} from '../config/modules/profile.config'
import styles from './MyProfilePage.module.css'

const EMPTY_PROFILE = {
    centerId: '',
    centerName: '',
    phone: '',
    upiId: '',
    payeeName: '',
    paymentMode: 'upi_direct',
}

const getTabDraft = (profile, tab) => {
    const draft = {}
    for (const field of tab.fields) {
        const raw = profile[field.responseKey] ?? ''
        draft[field.key] = field.key === 'phone' ? normalizePhone(raw) : raw
    }
    return draft
}

const validateField = (field, rawValue) => {
    const value = field.key === 'phone' ? normalizePhone(rawValue) : String(rawValue ?? '').trim()
    const rules = field.validation || {}

    if (field.required && !value) {
        return rules.requiredMessage || `${field.label} is required`
    }
    if (value && rules.minLength && value.length < rules.minLength) {
        return rules.minLengthMessage || `${field.label} must be at least ${rules.minLength} characters`
    }
    if (value && rules.maxLength && value.length > rules.maxLength) {
        return `${field.label} must be at most ${rules.maxLength} characters`
    }
    if (value && rules.pattern && !rules.pattern.test(value)) {
        return rules.patternMessage || `Invalid ${field.label.toLowerCase()}`
    }
    return null
}

const validateTabDraft = (tab, draft) => {
    const errors = {}
    for (const field of tab.fields) {
        const message = validateField(field, draft[field.key])
        if (message) {
            errors[field.key] = message
        }
    }
    return errors
}

const MyProfilePage = () => {
    const { currentUser } = useAuth()
    const toast = useRef(null)
    const centerId = currentUser?.centerId || currentUser?.tiffinCenterId || 1

    const [activeTabId, setActiveTabId] = useState(profileConfig.tabs[0].id)
    const [profile, setProfile] = useState(EMPTY_PROFILE)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState(null)

    const [isEditing, setIsEditing] = useState(false)
    const [draft, setDraft] = useState({})
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    const [reloadKey, setReloadKey] = useState(0)

    const activeTab = profileConfig.tabs.find(t => t.id === activeTabId) || profileConfig.tabs[0]

    useEffect(() => {
        let isMounted = true

        getProfileConfig(centerId)
            .then(data => {
                if (!isMounted) return
                setProfile(data)
                setLoadError(null)
            })
            .catch(err => {
                if (!isMounted) return
                setLoadError(err?.message || 'Failed to load profile details.')
            })
            .finally(() => {
                if (isMounted) setLoading(false)
            })

        return () => {
            isMounted = false
        }
    }, [centerId, reloadKey])

    const handleRetry = useCallback(() => {
        setLoading(true)
        setLoadError(null)
        setReloadKey(prev => prev + 1)
    }, [])

    const handleTabChange = (tabId) => {
        if (tabId === activeTabId) return
        setActiveTabId(tabId)
        setIsEditing(false)
        setDraft({})
        setErrors({})
    }

    const handleStartEdit = () => {
        setDraft(getTabDraft(profile, activeTab))
        setErrors({})
        setIsEditing(true)
    }

    const handleCancelEdit = (e) => {
        e?.preventDefault?.()
        setIsEditing(false)
        setDraft({})
        setErrors({})
    }

    const handleFieldChange = (field, nextValue) => {
        const value = field.key === 'phone' ? normalizePhone(nextValue) : nextValue
        setDraft(prev => ({ ...prev, [field.key]: value }))

        const isNameField = field.key === 'name' || field.key === 'payeeName'
        const hasSymbolError = isNameField && value.trim() && !field.validation.pattern.test(value.trim())

        setErrors(prev => {
            const next = { ...prev }
            if (hasSymbolError) {
                next[field.key] = field.validation.patternMessage
            } else if (next[field.key]) {
                const message = validateField(field, value)
                if (message) {
                    next[field.key] = message
                } else {
                    delete next[field.key]
                }
            }
            return next
        })
    }

    const handleFieldBlur = (field) => {
        const message = validateField(field, draft[field.key])
        setErrors(prev => {
            const next = { ...prev }
            if (message) {
                next[field.key] = message
            } else {
                delete next[field.key]
            }
            return next
        })
    }

    const initialDraft = getTabDraft(profile, activeTab)
    const isDirty = isEditing && activeTab.fields.some(
        field => String(draft[field.key] ?? '').trim() !== String(initialDraft[field.key] ?? '').trim()
    )

    const handleSave = async (e) => {
        e?.preventDefault?.()
        const validationErrors = validateTabDraft(activeTab, draft)
        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors)
            return
        }

        const payload = buildProfileUpdatePayload(profile, activeTab.id, draft)
        setSaving(true)
        try {
            const updated = await updateProfileConfig(centerId, payload)
            setProfile(prev => ({
                ...prev,
                ...updated,
                centerId: updated.centerId || prev.centerId || String(centerId),
                centerName: updated.centerName || payload.name,
                phone: updated.phone || payload.phone,
                upiId: updated.upiId || payload.upiId,
                payeeName: updated.payeeName || payload.payeeName,
                paymentMode: updated.paymentMode || prev.paymentMode,
            }))
            setIsEditing(false)
            setDraft({})
            setErrors({})
            toast.current?.show({
                severity: 'success',
                summary: 'Profile updated',
                detail: `${activeTab.label} saved successfully.`,
                life: 2800,
            })
        } catch (err) {
            toast.current?.show({
                severity: 'error',
                summary: 'Save failed',
                detail: err?.message || 'Could not update profile details.',
                life: 3200,
            })
        } finally {
            setSaving(false)
        }
    }

    const displayName = profile.centerName || currentUser?.name || 'Tiffin Center'
    const displayPhone = formatPhoneDisplay(profile.phone)
    const initials = getInitials(displayName)
    const isUpiConfigured = Boolean(profile.upiId?.trim())

    const getFieldDisplayValue = (field) => {
        if (field.key === 'phone') return formatPhoneDisplay(profile[field.responseKey])
        return profile[field.responseKey] || '—'
    }

    return (
        <div className={styles.page}>
            <Toast ref={toast} position="top-right" />

            <div className={styles.headerRow}>
                <h1 className={styles.title}>{profileConfig.label}</h1>
            </div>

            {loading ? (
                <div className={styles.stateCard}>
                    <i className="pi pi-spin pi-spinner" style={{ fontSize: '22px', color: 'var(--primary-color)' }} />
                    <span>Loading profile details...</span>
                </div>
            ) : loadError ? (
                <div className={styles.stateCard}>
                    <span className={styles.errorText}>{loadError}</span>
                    <AppButton
                        label="Retry"
                        variant="secondary"
                        size="sm"
                        onClick={handleRetry}
                    />
                </div>
            ) : (
                <section className={styles.card}>
                    {/* Identity header */}
                    <div className={styles.identityHeader}>
                        <span className={styles.avatar}>{initials}</span>
                        <div className={styles.identityMeta}>
                            <div className={styles.centerName}>{displayName}</div>
                            <div className={styles.centerPhone}>{displayPhone}</div>
                        </div>
                    </div>

                    {/* Tabs */}
                    <div role="tablist" className={styles.tabs}>
                        {profileConfig.tabs.map(tab => {
                            const selected = tab.id === activeTab.id
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    className={clsx(styles.tabBtn, selected && styles.tabBtnActive)}
                                    onClick={() => handleTabChange(tab.id)}
                                >
                                    {tab.label}
                                </button>
                            )
                        })}
                    </div>

                    {/* Tab body */}
                    {!isEditing ? (
                        <div className={styles.viewBody}>
                            <div className={styles.sectionTop}>
                                <span className={styles.sectionSubtitle}>{activeTab.viewSubtitle}</span>
                                <AppButton
                                    label="Edit"
                                    icon={<FaPencilAlt size={12} />}
                                    variant="primary"
                                    size="sm"
                                    onClick={handleStartEdit}
                                />
                            </div>

                            {activeTab.fields.map((field, index) => {
                                const isLast = index === activeTab.fields.length - 1
                                const isUpiLast = activeTab.id === 'upi' && isLast
                                return (
                                    <div
                                        key={field.key}
                                        className={clsx(
                                            styles.fieldRow,
                                            isLast && !isUpiLast && styles.fieldRowLast,
                                            isUpiLast && styles.fieldRowBeforePreview,
                                        )}
                                    >
                                        <div className={styles.readLabel}>{field.label}</div>
                                        <div className={styles.readValue}>{getFieldDisplayValue(field)}</div>
                                    </div>
                                )
                            })}

                            {activeTab.id === 'upi' && (
                                <div className={styles.upiPreview}>
                                    <span className={styles.upiIconBox}>
                                        <FaRupeeSign size={18} />
                                    </span>
                                    <div className={styles.upiPreviewText}>
                                        <div className={styles.upiPreviewLabel}>Customers will pay to</div>
                                        <div className={styles.upiPreviewName}>
                                            {profile.payeeName || displayName}
                                        </div>
                                        <div className={styles.upiPreviewId}>
                                            {profile.upiId || 'Not configured yet'}
                                        </div>
                                    </div>
                                    <span className={isUpiConfigured ? styles.activeBadge : styles.inactiveBadge}>
                                        {isUpiConfigured ? 'Active' : 'Not set'}
                                    </span>
                                </div>
                            )}
                        </div>
                    ) : (
                        <form className={styles.editForm} onSubmit={handleSave} noValidate>
                            <div className={styles.editHeader}>
                                <span className={styles.sectionSubtitle}>{activeTab.editSubtitle}</span>
                                {isDirty && <span className={styles.unsavedBadge}>Unsaved changes</span>}
                            </div>

                            {activeTab.fields.map(field => (
                                <div key={field.key} className={styles.fieldGroup}>
                                    <label className={styles.fieldLabel} htmlFor={`profile-${field.key}`}>
                                        {field.label}
                                    </label>

                                    {field.prefix ? (
                                        <div className={styles.phoneRow}>
                                            <span className={styles.phonePrefix}>{field.prefix}</span>
                                            <div className={styles.phoneInputWrap}>
                                                <AppInput
                                                    id={`profile-${field.key}`}
                                                    type={field.inputType || 'text'}
                                                    value={draft[field.key] ?? ''}
                                                    placeholder={field.placeholder}
                                                    disabled={saving}
                                                    error={errors[field.key]}
                                                    inputMode="numeric"
                                                    maxLength={10}
                                                    onChange={({ value }) => handleFieldChange(field, value)}
                                                    onBlur={() => handleFieldBlur(field)}
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <AppInput
                                            id={`profile-${field.key}`}
                                            type={field.inputType || 'text'}
                                            value={draft[field.key] ?? ''}
                                            placeholder={field.placeholder}
                                            disabled={saving}
                                            error={errors[field.key]}
                                            onChange={({ value }) => handleFieldChange(field, value)}
                                            onBlur={() => handleFieldBlur(field)}
                                        />
                                    )}

                                    {field.hint && <div className={styles.hint}>{field.hint}</div>}
                                </div>
                            ))}

                            <div className={styles.formFooter}>
                                <AppButton
                                    label="Cancel"
                                    variant="secondary"
                                    disabled={saving}
                                    onClick={handleCancelEdit}
                                    style={{
                                        background: '#fff',
                                        color: '#374151',
                                        borderColor: '#cfd8e0',
                                    }}
                                />
                                <AppButton
                                    label="Save changes"
                                    variant="primary"
                                    loading={saving}
                                    onClick={handleSave}
                                    style={{
                                        background: '#0f8a6d',
                                        borderColor: '#0f8a6d',
                                    }}
                                />
                            </div>
                        </form>
                    )}
                </section>
            )}
        </div>
    )
}

export default MyProfilePage
