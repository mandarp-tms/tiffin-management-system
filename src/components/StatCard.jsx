import clsx from 'clsx'
import styles from './StatCard.module.css'

const StatCard = ({ title, value, subtitle, icon, color = '#1D9E75', className, style, onClick }) => (
    <div className={clsx(styles.card, className)} style={style} onClick={onClick}>
        <div className={styles.header}>
            <span className={styles.label}>{title}</span>
            {icon && <i className={icon} style={{ fontSize: '18px', color }} />}
        </div>
        <div className={styles.value}>{value}</div>
        {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
    </div>
)

export default StatCard