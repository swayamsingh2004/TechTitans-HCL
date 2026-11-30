import type { Role } from '../api/client'

interface RoleSwitchProps {
  role: Role
  onChange: (role: Role) => void
}

const ROLES: { value: Role; label: string }[] = [
  { value: 'customer', label: 'Customer' },
  { value: 'reviewer', label: 'Reviewer' },
]

/**
 * SIMULATED LOGIN (decision 23): picking a role here only changes which view is shown.
 * There is no authentication — anyone can switch. A real system would use OAuth 2.0 / OpenID Connect.
 */
export function RoleSwitch({ role, onChange }: RoleSwitchProps) {
  return (
    <div className="role-switch">
      <span className="role-switch__label" id="role-switch-label">
        Simulated login:
      </span>
      <div role="group" aria-labelledby="role-switch-label" className="role-switch__buttons">
        {ROLES.map((r) => (
          <button
            key={r.value}
            type="button"
            className="role-switch__button"
            aria-pressed={role === r.value}
            onClick={() => onChange(r.value)}
          >
            {r.label}
          </button>
        ))}
      </div>
    </div>
  )
}
