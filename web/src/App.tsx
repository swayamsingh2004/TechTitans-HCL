import { useState } from 'react'
import { API_MODE, type Role } from './api/client'
import { CustomerView } from './components/CustomerView'
import { RoleSwitch } from './components/RoleSwitch'

function App() {
  const [role, setRole] = useState<Role>('customer')

  return (
    <>
      <header className="app-header">
        <div className="app-header__title">
          <h1>Document Check</h1>
          {API_MODE === 'mock' && <span className="badge badge--mock">Mock API (simulated)</span>}
        </div>
        <RoleSwitch role={role} onChange={setRole} />
      </header>

      <main className="app-main">
        {/* Placeholders — replaced by CustomerView (step 4) and ReviewerView (step 5). */}
        {role === 'customer' ? (
          <CustomerView />
        ) : (
          <section aria-label="Reviewer view">
            <h2>Review queue</h2>
            <p>Reviewer view coming in step 5.</p>
          </section>
        )}
      </main>

      <footer className="app-footer">Prototype — synthetic data only.</footer>
    </>
  )
}

export default App
