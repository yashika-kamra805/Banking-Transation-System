import finoraLogo from './assets/Finora logo.png'
import { useEffect, useState } from 'react'
import AdminDashboard from './AdminDashboard'
import { apiFetch, clearSession, readSession, saveSession, updateSessionUser } from './api'
import './App.css'

function App() {
  const [session, setSession] = useState(() => readSession())
  const [selectedRole, setSelectedRole] = useState('CUSTOMER')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleLogin(event) {
    event.preventDefault()
    setError('')

    if (!username.trim() || !password) {
      setError('Please enter your username and password.')
      return
    }

    try {
      setLoading(true)

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      })

      const responseText = await response.text()
      let result = {}

      try {
        result = responseText ? JSON.parse(responseText) : {}
      } catch {
        result = { message: responseText }
      }

      if (!response.ok) {
        throw new Error(
          result.message || result.error || 'Login failed. Check your credentials.'
        )
      }

      const actualRole = String(result.role || '')
        .replace(/^ROLE_/, '')
        .toUpperCase()

      if (!result.token || !actualRole) {
        throw new Error('The login response is missing the token or user role.')
      }

      if (actualRole !== selectedRole) {
        throw new Error(
          `This account has the ${actualRole} role. Please select ${actualRole} and log in again.`
        )
      }

      saveSession({ ...result, role: actualRole })
      setSession(readSession())
      setPassword('')
    } catch (err) {
      setError(err.message || 'Unable to log in.')
    } finally {
      setLoading(false)
    }
  }

  function handleLogout() {
    clearSession()
    setSession(null)
    setUsername('')
    setPassword('')
    setError('')
    setSelectedRole('CUSTOMER')
    window.history.replaceState(null, '', window.location.pathname)
  }

  useEffect(() => {
    function handlePageShow() {
      setSession(readSession())
    }

    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  if (session?.user?.role === 'ADMIN') {
    return <AdminDashboard user={session.user} onLogout={handleLogout} />
  }

  if (session?.user?.role === 'CUSTOMER' && session.user.mustChangePassword) {
    return (
      <ChangePasswordScreen
        user={session.user}
        onPasswordChanged={() => {
          updateSessionUser({ mustChangePassword: false })
          setSession(readSession())
        }}
        onLogout={handleLogout}
      />
    )
  }

  if (session?.user?.role === 'CUSTOMER') {
    return <CustomerDashboard user={session.user} onLogout={handleLogout} />
  }

  return (
    <main className="login-page">
      <section className="login-shell">
        <aside className="login-visual-panel">
          <div className="login-visual-brand">
            <span className="login-logo-wrap">
              <img className="finora-logo" src={finoraLogo} alt="Finora Logo" />
            </span>
            <span>Finora</span>
          </div>

          <div className="login-visual-copy">
            <span className="login-eyebrow">YOUR MONEY. YOUR CONTROL.</span>
            <h1>Banking that moves with you.</h1>
            <p>Manage your accounts and everyday transactions through one simple, secure banking experience.</p>
            <div className="login-benefits">
              <div><span className="benefit-mark">✓</span><span>One place for your accounts</span></div>
              <div><span className="benefit-mark">✓</span><span>Simple and secure transactions</span></div>
              <div><span className="benefit-mark">✓</span><span>Clear account activity</span></div>
            </div>
          </div>
          <p className="login-visual-footer">FINORA BANKING · SIMPLE. CLEAR. SECURE.</p>
        </aside>

        <section className="login-form-panel">
          <div className="login-card">
            <div className="login-heading">
              <span className="login-welcome-tag">WELCOME BACK</span>
              <h2>Sign in to Finora</h2>
              <p>Enter your details to access your banking dashboard.</p>
            </div>

            <form onSubmit={handleLogin} className="login-form">
              <div className="form-group">
                <label htmlFor="login-role">Account type</label>
                <select
                  id="login-role"
                  value={selectedRole}
                  onChange={(event) => setSelectedRole(event.target.value)}
                  disabled={loading}
                >
                  <option value="CUSTOMER">Customer</option>
                  <option value="ADMIN">Admin</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="login-username">Username</label>
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              {error && <p className="form-error login-error" role="alert">{error}</p>}

              <button type="submit" className="login-submit" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
                <span aria-hidden="true">→</span>
              </button>
            </form>

            <div className="login-security-note">
              <span className="security-symbol">✓</span>
              <p>Your access is verified securely by the banking server.</p>
            </div>
          </div>
          <p className="login-copyright">© {new Date().getFullYear()} Finora. All rights reserved.</p>
        </section>
      </section>
    </main>
  )
}

function ChangePasswordScreen({ user, onPasswordChanged, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')

    if (newPassword.length < 8) {
      setError('Your new password must contain at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.')
      return
    }
    if (currentPassword === newPassword) {
      setError('Your new password must be different from the temporary password.')
      return
    }

    try {
      setLoading(true)
      const response = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      })

      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to change your password.'))
      }

      setSuccess('Password changed successfully. Opening your customer dashboard...')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      onPasswordChanged()
    } catch (err) {
      setError(err.message || 'Unable to change your password.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-shell">
        <aside className="login-visual-panel">
          <div className="login-visual-brand">
            <span className="login-logo-wrap">
              <img className="finora-logo" src={finoraLogo} alt="Finora Logo" />
            </span>
            <span>Finora</span>
          </div>
          <div className="login-visual-copy">
            <span className="login-eyebrow">SECURE YOUR ACCOUNT</span>
            <h1>Create your personal password.</h1>
            <p>Your temporary password has helped you sign in. Set a new password that only you know before continuing.</p>
            <div className="login-benefits">
              <div><span className="benefit-mark">✓</span><span>Use a unique password</span></div>
              <div><span className="benefit-mark">✓</span><span>Keep your login details private</span></div>
              <div><span className="benefit-mark">✓</span><span>Your transaction PIN stays separate</span></div>
            </div>
          </div>
          <p className="login-visual-footer">FINORA BANKING · SIMPLE. CLEAR. SECURE.</p>
        </aside>

        <section className="login-form-panel">
          <div className="login-card">
            <div className="login-heading">
              <span className="login-welcome-tag">FIRST-TIME SIGN IN</span>
              <h2>Change your password</h2>
              <p>Hello {user?.username || 'Customer'}, create a new login password to continue.</p>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              <div className="form-group">
                <label htmlFor="current-login-password">Current temporary password</label>
                <input
                  id="current-login-password"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  disabled={loading}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-login-password">New password</label>
                <input
                  id="new-login-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  disabled={loading}
                  required
                />
                <small>Use at least 8 characters.</small>
              </div>
              <div className="form-group">
                <label htmlFor="confirm-login-password">Confirm new password</label>
                <input
                  id="confirm-login-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={loading}
                  required
                />
              </div>

              {error && <p className="form-error login-error" role="alert">{error}</p>}
              {success && <p className="form-success" role="status">{success}</p>}

              <button type="submit" className="login-submit" disabled={loading}>
                {loading ? 'Updating password...' : 'Update Password'}
                <span aria-hidden="true">→</span>
              </button>
            </form>
            <button type="button" className="view-button" onClick={onLogout} disabled={loading} style={{ marginTop: '12px', width: '100%' }}>
              Logout
            </button>
            <div className="login-security-note">
              <span className="security-symbol">✓</span>
              <p>Your password is stored securely as a one-way hash.</p>
            </div>
          </div>
          <p className="login-copyright">© {new Date().getFullYear()} Finora. All rights reserved.</p>
        </section>
      </section>
    </main>
  )
}

function CustomerDashboard({ user, onLogout }) {
  const [activeCustomerPage, setActiveCustomerPage] = useState('Dashboard')
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [transactionPage, setTransactionPage] = useState(0)
  const transactionPageSize = 10
  const [selectedAccount, setSelectedAccount] = useState('')
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [loadingTransactions, setLoadingTransactions] = useState(false)
  const [error, setError] = useState('')

  // Spending analytics state
  const [analytics, setAnalytics] = useState(null)
  const [analyticsYear, setAnalyticsYear] = useState(new Date().getFullYear())
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')

  const [transactionType, setTransactionType] = useState('DEPOSIT')
  const [amount, setAmount] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [verifiedRecipient, setVerifiedRecipient] = useState(null)
  const [recipientLoading, setRecipientLoading] = useState(false)
  const [transactionReceipt, setTransactionReceipt] = useState(null)
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [transactionError, setTransactionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  // PIN setup and transaction confirmation state
  const [pinStatusLoading, setPinStatusLoading] = useState(true)
  const [pinConfigured, setPinConfigured] = useState(false)
  const [pinSetupOpen, setPinSetupOpen] = useState(false)
  const [setupPassword, setSetupPassword] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmNewPin, setConfirmNewPin] = useState('')
  const [pinSetupError, setPinSetupError] = useState('')
  const [pinSetupSubmitting, setPinSetupSubmitting] = useState(false)

  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [transactionPin, setTransactionPin] = useState('')
  const [pendingTransaction, setPendingTransaction] = useState(null)

  // Change-password panel state
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  const [changeCurrentPassword, setChangeCurrentPassword] = useState('')
  const [changeNewPassword, setChangeNewPassword] = useState('')
  const [changeConfirmPassword, setChangeConfirmPassword] = useState('')
  const [changePasswordError, setChangePasswordError] = useState('')
  const [changePasswordSuccess, setChangePasswordSuccess] = useState('')
  const [changePasswordSubmitting, setChangePasswordSubmitting] = useState(false)

  async function handleDashboardPasswordChange(event) {
    event.preventDefault()
    setChangePasswordError('')
    setChangePasswordSuccess('')

    if (changeNewPassword.length < 8) {
      setChangePasswordError('New password must contain at least 8 characters.')
      return
    }
    if (changeNewPassword !== changeConfirmPassword) {
      setChangePasswordError('New passwords do not match.')
      return
    }
    if (changeCurrentPassword === changeNewPassword) {
      setChangePasswordError('New password must be different from your current password.')
      return
    }

    try {
      setChangePasswordSubmitting(true)
      const response = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword: changeCurrentPassword,
          newPassword: changeNewPassword,
          confirmPassword: changeConfirmPassword,
        }),
      })

      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to change your password.'))
      }

      setChangePasswordSuccess('Your password has been changed successfully.')
      setChangeCurrentPassword('')
      setChangeNewPassword('')
      setChangeConfirmPassword('')
      updateSessionUser({ mustChangePassword: false })
    } catch (err) {
      setChangePasswordError(err.message || 'Unable to change your password.')
    } finally {
      setChangePasswordSubmitting(false)
    }
  }

  async function loadPinStatus() {
    setPinStatusLoading(true)
    try {
      const response = await apiFetch('/api/auth/transaction-pin/status')
      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to check transaction PIN status.'))
      }
      const result = await response.json()
      const configured = Boolean(result.configured)
      setPinConfigured(configured)
      setPinSetupOpen(!configured)
    } catch (err) {
      setPinSetupError(err.message || 'Unable to check transaction PIN status.')
    } finally {
      setPinStatusLoading(false)
    }
  }

  async function loadAccounts() {
    setLoadingAccounts(true)
    setError('')
    try {
      const response = await apiFetch('/api/customer/accounts')
      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to load your accounts.'))
      }

      const data = await response.json()
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.accounts)
            ? data.accounts
            : []

      setAccounts(list)
      if (list.length > 0) {
        const firstId = getAccountId(list[0])
        setSelectedAccount((current) => {
          const stillExists = list.some(
            (account) => String(getAccountId(account)) === String(current)
          )
          return stillExists ? current : String(firstId ?? '')
        })
      } else {
        setSelectedAccount('')
      }
    } catch (err) {
      setError(err.message || 'Unable to load your accounts.')
    } finally {
      setLoadingAccounts(false)
    }
  }

  async function loadTransactions(accountId) {
    if (!accountId) {
      setTransactions([])
      return
    }

    setLoadingTransactions(true)
    setError('')
    try {
      const response = await apiFetch(
        `/api/customer/accounts/${encodeURIComponent(accountId)}/transactions`
      )
      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to load account transactions.'))
      }

      const data = await response.json()
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.transactions)
            ? data.transactions
            : []
      setTransactions(list)
      setTransactionPage(0)
    } catch (err) {
      setTransactions([])
      setError(err.message || 'Unable to load account transactions.')
    } finally {
      setLoadingTransactions(false)
    }
  }

  async function loadAnalytics(year = analyticsYear) {
    setAnalyticsLoading(true)
    setAnalyticsError('')
    try {
      const response = await apiFetch(`/api/customer/analytics?year=${year}`)
      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to load spending analytics.'))
      }
      const data = await response.json()
      setAnalytics(data)
    } catch (err) {
      setAnalytics(null)
      setAnalyticsError(err.message || 'Unable to load spending analytics.')
    } finally {
      setAnalyticsLoading(false)
    }
  }

  useEffect(() => {
    loadAccounts()
    loadPinStatus()
  }, [])

  useEffect(() => {
    loadAnalytics(analyticsYear)
  }, [analyticsYear])

  useEffect(() => {
    if (selectedAccount) {
      loadTransactions(selectedAccount)
    } else {
      setTransactions([])
    }
  }, [selectedAccount])

  function resetTransactionForm() {
    setAmount('')
    setToAccountId('')
    setDescription('')
    setVerifiedRecipient(null)
  }

  async function handleVerifyRecipient() {
    setTransactionError('')
    setVerifiedRecipient(null)

    const accountNumber = toAccountId.trim()
    if (!accountNumber) {
      setTransactionError('Please enter the destination account number.')
      return
    }

    const sourceAccount = accounts.find(
      (account) => String(getAccountId(account)) === String(selectedAccount)
    )
    const sourceNumber = sourceAccount?.accountNumber || sourceAccount?.account_number

    if (String(sourceNumber) === accountNumber) {
      setTransactionError('You cannot transfer money to the same account.')
      return
    }

    try {
      setRecipientLoading(true)
      const response = await apiFetch(
        `/api/transactions/verify-recipient?accountNumber=${encodeURIComponent(accountNumber)}`
      )
      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to verify destination account.'))
      }
      const recipient = await response.json()
      if (String(recipient.accountNumber) !== accountNumber) {
        throw new Error('The verified account number does not match the entered number.')
      }
      setVerifiedRecipient(recipient)
    } catch (err) {
      setTransactionError(err.message || 'Account verification failed.')
    } finally {
      setRecipientLoading(false)
    }
  }

  async function handlePinSetup(event) {
    event.preventDefault()
    setPinSetupError('')

    if (!/^\d{4}$/.test(newPin)) {
      setPinSetupError('Your PIN must contain exactly four digits.')
      return
    }
    if (newPin !== confirmNewPin) {
      setPinSetupError('The PIN entries do not match.')
      return
    }

    try {
      setPinSetupSubmitting(true)
      const response = await apiFetch('/api/auth/transaction-pin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loginPassword: setupPassword,
          pin: newPin,
          confirmPin: confirmNewPin,
        }),
      })

      if (!response.ok) {
        throw new Error(await readError(response, 'Unable to configure transaction PIN.'))
      }

      setPinConfigured(true)
      setPinSetupOpen(false)
      setSetupPassword('')
      setNewPin('')
      setConfirmNewPin('')
      setPinSetupError('')
    } catch (err) {
      setPinSetupError(err.message || 'Unable to configure transaction PIN.')
    } finally {
      setPinSetupSubmitting(false)
    }
  }

  function handleTransactionSubmit(event) {
    event.preventDefault()
    setTransactionError('')
    setSuccessMessage('')

    if (!selectedAccount) {
      setTransactionError('Please select an account.')
      return
    }

    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setTransactionError('Please enter a valid amount greater than zero.')
      return
    }

    if (transactionType === 'TRANSFER') {
      if (!toAccountId.trim()) {
        setTransactionError('Please enter the destination account number.')
        return
      }
      if (!verifiedRecipient || verifiedRecipient.accountNumber !== toAccountId.trim()) {
        setTransactionError('Please verify the destination account first.')
        return
      }
    }

    const idempotencyKey =
      `web-${transactionType.toLowerCase()}-${crypto.randomUUID()}`

    let endpoint = ''
    let payload = {}

    if (transactionType === 'DEPOSIT') {
      endpoint = '/api/transactions/deposit'
      payload = {
        accountId: Number(selectedAccount),
        amount: numericAmount,
        description: description.trim() || 'Customer deposit',
        idempotencyKey,
      }
    } else if (transactionType === 'WITHDRAW') {
      endpoint = '/api/transactions/withdraw'
      payload = {
        accountId: Number(selectedAccount),
        amount: numericAmount,
        description: description.trim() || 'Customer withdrawal',
        idempotencyKey,
      }
    } else {
      endpoint = '/api/transactions/transfer'
      payload = {
        fromAccountId: Number(selectedAccount),
        toAccountNumber: toAccountId.trim(),
        amount: numericAmount,
        description: description.trim() || 'Customer transfer',
        idempotencyKey,
      }
    }

    setPendingTransaction({ endpoint, payload })
    setTransactionPin('')
    setPinModalOpen(true)
  }

  async function handlePinConfirmed(event) {
    event.preventDefault()
    setTransactionError('')

    if (!/^\d{4}$/.test(transactionPin)) {
      setTransactionError('Enter your four-digit transaction PIN.')
      return
    }
    if (!pendingTransaction) {
      setTransactionError('Transaction details are missing. Please try again.')
      return
    }

    try {
      setSubmitting(true)
      const response = await apiFetch(pendingTransaction.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...pendingTransaction.payload,
          transactionPin,
        }),
      })

      if (!response.ok) {
        throw new Error(await readError(response, 'Transaction could not be completed.'))
      }

      const result = await response.json()
      const transactionId = result.transactionId ?? result.transaction_id ?? '—'
      setSuccessMessage(
        `${transactionType} completed successfully. Transaction ID: ${transactionId}`
      )

      if (transactionType === 'TRANSFER') {
        setTransactionReceipt({
          transactionId,
          recipientName: verifiedRecipient?.recipientName || '—',
          accountNumber: verifiedRecipient?.accountNumber || toAccountId,
          amount: Number(pendingTransaction.payload.amount || 0),
        })
      } else {
        setTransactionReceipt(null)
      }

      resetTransactionForm()
      setPinModalOpen(false)
      setPendingTransaction(null)
      await loadAccounts()
      await loadTransactions(selectedAccount)
    } catch (err) {
      setTransactionError(err.message || 'Something went wrong. Please try again.')
    } finally {
      setTransactionPin('')
      setSubmitting(false)
    }
  }

  const activeTransactionLabel = transactionType === 'WITHDRAW'
    ? 'Withdrawal'
    : transactionType === 'TRANSFER'
      ? 'Transfer'
      : 'Deposit'

  return (
    <div className="customer-admin-layout">
      <aside className="sidebar customer-sidebar">
        <div className="brand">
          <img src={finoraLogo} alt="Finora logo" className="brand-logo" />
          <div>
            <h2>Finora</h2>
            <span>CUSTOMER PANEL</span>
          </div>
        </div>

        <div className="menu-label">MAIN MENU</div>
        <nav>
          {[
            { name: 'Dashboard', icon: '▦' },
            { name: 'My Accounts', icon: '▤' },
            { name: 'Make a Transaction', icon: '⇄' },
            { name: 'Transaction History', icon: '▥' },
            { name: 'Spending Analytics', icon: '◷' },
          ].map((item) => (
            <button
              key={item.name}
              type="button"
              className={`nav-item ${activeCustomerPage === item.name ? 'active' : ''}`}
              onClick={() => setActiveCustomerPage(item.name)}
              style={{ width: '100%', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer' }}
            >
              <span className="nav-icon">{item.icon}</span> {item.name}
            </button>
          ))}
          <button
            type="button"
            className="nav-item"
            onClick={() => {
              setChangePasswordError('')
              setChangePasswordSuccess('')
              setChangePasswordOpen(true)
            }}
            style={{ width: '100%', border: 0, background: 'transparent', textAlign: 'left', cursor: 'pointer' }}
          >
            <span className="nav-icon">🔒</span> Change Password
          </button>
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-avatar">{(user?.username || 'C').charAt(0).toUpperCase()}</div>
          <div>
            <strong>{user?.username || 'Customer'}</strong>
            <span>Customer Account</span>
          </div>
        </div>
      </aside>

      <main className="main-content customer-main-content">
        <header className="topbar">
          <div>
            <h1>{activeCustomerPage}</h1>
            <p>Banking Transaction Processing System</p>
          </div>
          <div className="topbar-right">
            <span className="online-dot" />
            <span>Welcome, {user?.username || 'Customer'}</span>
            <button type="button" className="view-button customer-logout" onClick={onLogout}>
              Logout
            </button>
          </div>
        </header>

        <section className="customer-content" id="customer-overview">
          {activeCustomerPage === 'Dashboard' && (
            <div className="customer-home">
              <section className="customer-hero">
                <div>
                  <span className="customer-hero-kicker">YOUR FINANCIAL SPACE</span>
                  <h2>Hello, {user?.username || 'Customer'} <span aria-hidden="true">✦</span></h2>
                  <p>Here’s your personal banking snapshot. Everything you need, in one place.</p>
                  <button type="button" className="customer-hero-action" onClick={() => setActiveCustomerPage('Make a Transaction')}>Make a transaction <span aria-hidden="true">→</span></button>
                </div>
                <div className="customer-hero-art" aria-hidden="true">
                  <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
                  <div className="hero-card-visual"><span>FINORA</span><strong>✦</strong><small>YOUR MONEY. YOUR CONTROL.</small></div>
                </div>
              </section>
              <div className="customer-overview-heading">
                <div><h3>Your overview</h3><p>A quick look at your accounts and activity.</p></div>
                <span className="customer-live-pill"><i /> Secure banking</span>
              </div>
              <div className="customer-analytics-cards">
                <article className="customer-metric-card"><div className="metric-icon">▤</div><span>Total accounts</span><strong>{accounts.length}</strong><small>Accounts linked to you</small></article>
                <article className="customer-metric-card metric-balance"><div className="metric-icon">₹</div><span>Combined balance</span><strong>{formatRupees(accounts.reduce((total, account) => total + Number(account.balance || 0), 0))}</strong><small>Across all your accounts</small></article>
                <article className="customer-metric-card"><div className="metric-icon">↗</div><span>Transactions loaded</span><strong>{transactions.length}</strong><small>For your selected account</small></article>
              </div>
              <section className="customer-quick-panel">
                <div className="customer-overview-heading"><div><h3>Quick actions</h3><p>Choose what you’d like to do next.</p></div></div>
                <div className="customer-quick-actions">
                  <button type="button" onClick={() => { setTransactionType('DEPOSIT'); setActiveCustomerPage('Make a Transaction') }}><span className="quick-action-icon">＋</span><strong>Deposit</strong><small>Add money to your account</small><b>→</b></button>
                  <button type="button" onClick={() => { setTransactionType('WITHDRAW'); setActiveCustomerPage('Make a Transaction') }}><span className="quick-action-icon">↗</span><strong>Withdraw</strong><small>Withdraw from your account</small><b>→</b></button>
                  <button type="button" onClick={() => { setTransactionType('TRANSFER'); setActiveCustomerPage('Make a Transaction') }}><span className="quick-action-icon">⇄</span><strong>Transfer</strong><small>Send money to another account</small><b>→</b></button>
                  <button type="button" onClick={() => setActiveCustomerPage('Transaction History')}><span className="quick-action-icon">▥</span><strong>History</strong><small>Review your recent activity</small><b>→</b></button>
                </div>
              </section>
              <section className="customer-bottom-note"><span>✓</span><div><strong>Your security matters</strong><p>Transactions are protected by your personal transaction PIN.</p></div></section>
            </div>
          )}

          <div className="welcome-section" id="customer-accounts" style={{ display: activeCustomerPage === 'My Accounts' ? 'flex' : 'none' }}>
            <div>
              <h2>My Accounts</h2>
              <p>View your account details and transaction history.</p>
            </div>
            <button
              type="button"
              className="view-button"
              onClick={loadAccounts}
              disabled={loadingAccounts}
            >
              {loadingAccounts ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {activeCustomerPage === 'My Accounts' && error && <div className="panel"><p className="form-error">{error}</p></div>}

          {['My Accounts', 'Make a Transaction', 'Transaction History'].includes(activeCustomerPage) && (loadingAccounts ? (
            <div className="panel"><p>Loading your accounts...</p></div>
          ) : accounts.length === 0 ? (
            <div className="panel"><p>No accounts are linked to this customer.</p></div>
          ) : (
            <>
              <section className="my-accounts-overview" style={{ display: activeCustomerPage === 'My Accounts' ? 'block' : 'none' }}>
                <div className="accounts-summary-grid">
                  <article className="accounts-summary-card">
                    <span className="accounts-summary-icon">▤</span>
                    <div><small>Total accounts</small><strong>{accounts.length}</strong><span>Linked to your profile</span></div>
                  </article>
                  <article className="accounts-summary-card balance-summary">
                    <span className="accounts-summary-icon">₹</span>
                    <div><small>Combined balance</small><strong>{formatRupees(accounts.reduce((total, account) => total + Number(account.balance || 0), 0))}</strong><span>Across all your accounts</span></div>
                  </article>
                  <article className="accounts-summary-card">
                    <span className="accounts-summary-icon">✓</span>
                    <div><small>Account status</small><strong>Active</strong><span>Your banking access is available</span></div>
                  </article>
                </div>

                <div className="accounts-section-heading">
                  <div><h3>Your bank accounts</h3><p>Select an account to use it for your next transaction.</p></div>
                  <span>{accounts.length} account{accounts.length === 1 ? '' : 's'}</span>
                </div>
                <div className="customer-account-grid account-card-grid">
                  {accounts.map((account, index) => {
                    const id = getAccountId(account)
                    const balance = Number(account.balance)
                    const accountNumber = String(account.accountNumber || account.account_number || id || '—')
                    const maskedNumber = accountNumber.length > 4 ? `•••• •••• •••• ${accountNumber.slice(-4)}` : accountNumber
                    return (
                      <button
                        type="button"
                        key={id ?? index}
                        className={`customer-account-card account-bank-card ${String(selectedAccount) === String(id) ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedAccount(String(id ?? ''))
                          setTransactionError('')
                          setSuccessMessage('')
                        }}
                        aria-pressed={String(selectedAccount) === String(id)}
                      >
                        <span className="bank-card-top"><b>FINORA</b><span className="bank-card-chip">▦</span></span>
                        <span className="bank-card-type">{account.accountType || account.account_type || 'BANK ACCOUNT'}</span>
                        <strong>{Number.isFinite(balance) ? formatRupees(balance) : 'Balance unavailable'}</strong>
                        <span className="bank-card-number">{maskedNumber}</span>
                        <span className="bank-card-footer"><small>{String(account.status || 'ACTIVE').toUpperCase()}</small><small>{String(selectedAccount) === String(id) ? 'SELECTED ✓' : 'VIEW ACCOUNT'}</small></span>
                      </button>
                    )
                  })}
                </div>

                <section className="accounts-quick-actions">
                  <div className="accounts-section-heading"><div><h3>Quick actions</h3><p>Manage your money with a few clicks.</p></div></div>
                  <div className="accounts-action-grid">
                    <button type="button" onClick={() => { setTransactionType('DEPOSIT'); setActiveCustomerPage('Make a Transaction') }}><span>＋</span><b>Deposit</b><small>Add money to your account</small></button>
                    <button type="button" onClick={() => { setTransactionType('WITHDRAW'); setActiveCustomerPage('Make a Transaction') }}><span>↗</span><b>Withdraw</b><small>Withdraw from your account</small></button>
                    <button type="button" onClick={() => { setTransactionType('TRANSFER'); setActiveCustomerPage('Make a Transaction') }}><span>⇄</span><b>Transfer</b><small>Send money securely</small></button>
                  </div>
                </section>

                <section className="accounts-recent-panel">
                  <div className="accounts-section-heading"><div><h3>Recent transactions</h3><p>Your latest account activity.</p></div><button type="button" className="view-button" onClick={() => setActiveCustomerPage('Transaction History')}>View all</button></div>
                  {transactions.length === 0 ? (
                    <div className="accounts-empty-state"><span>▥</span><p>No recent transactions to show yet.</p></div>
                  ) : (
                    <div className="accounts-recent-list">
                      {[...transactions].sort((a, b) => new Date(b.createdAt || b.created_at || 0) - new Date(a.createdAt || a.created_at || 0)).slice(0, 5).map((transaction, index) => {
                        const transactionId = transaction.transactionId ?? transaction.transaction_id ?? index
                        const type = String(transaction.transactionType || transaction.transaction_type || transaction.type || 'TRANSACTION').toUpperCase()
                        const status = String(transaction.status || transaction.outcome || 'UNKNOWN').toUpperCase()
                        const date = transaction.createdAt || transaction.created_at
                        const amountValue = Number(transaction.amount)
                        return <div className="accounts-recent-row" key={transactionId}><span className="recent-transaction-icon">{type.includes('DEPOSIT') ? '↓' : type.includes('WITHDRAW') ? '↑' : '⇄'}</span><div className="recent-transaction-main"><b>{type}</b><small>{date ? new Date(date).toLocaleString('en-IN') : 'Date unavailable'} · ID {transactionId}</small></div><strong>{Number.isFinite(amountValue) ? formatRupees(amountValue) : '—'}</strong><span className={`recent-status ${status === 'SUCCESS' ? 'is-success' : 'is-other'}`}>{status}</span></div>
                      })}
                    </div>
                  )}
                </section>
                <div className="accounts-security-note"><span>✓</span><div><b>Your money, protected.</b><p>Always keep your transaction PIN private. Finora will never ask you to share it.</p></div></div>
              </section>

              <div className="panel customer-transaction-shell" id="customer-transaction" style={{ display: activeCustomerPage === 'Make a Transaction' ? 'block' : 'none' }}>
                <div className="panel-heading">
                  <div>
                    <h3>Make a Transaction</h3>
                    <p>Deposit, withdraw or transfer money. A PIN is required to confirm.</p>
                  </div>
                </div>

                <div className="transaction-intro"><span className="transaction-intro-icon">⇄</span><div><strong>Move your money with confidence</strong><p>Select an action, enter the details and confirm securely with your PIN.</p></div></div>
                <form onSubmit={handleTransactionSubmit} className="customer-form transaction-form">
                  <div className="form-group transaction-type-group">
                    <label>Choose transaction type</label>
                    <div className="transaction-type-tabs" role="group" aria-label="Transaction type">
                      {[
                        { value: 'DEPOSIT', label: 'Deposit', icon: '+' },
                        { value: 'WITHDRAW', label: 'Withdraw', icon: '↗' },
                        { value: 'TRANSFER', label: 'Transfer', icon: '⇄' },
                      ].map((option) => (
                        <button key={option.value} type="button"
                          className={transactionType === option.value ? 'transaction-type-tab active' : 'transaction-type-tab'}
                          onClick={() => {
                            setTransactionType(option.value)
                            setTransactionError('')
                            setSuccessMessage('')
                            setVerifiedRecipient(null)
                            setTransactionReceipt(null)
                          }}
                          disabled={submitting}>
                          <span>{option.icon}</span>{option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="source-account">Source Account</label>
                    <select
                      id="source-account"
                      value={selectedAccount}
                      onChange={(event) => {
                        setSelectedAccount(event.target.value)
                        setTransactionError('')
                        setSuccessMessage('')
                        setVerifiedRecipient(null)
                        setTransactionReceipt(null)
                      }}
                      disabled={submitting}
                      required
                    >
                      {accounts.map((account) => {
                        const id = getAccountId(account)
                        return (
                          <option key={id} value={id}>
                            {account.accountNumber || account.account_number || `Account ${id}`}
                          </option>
                        )
                      })}
                    </select>
                  </div>

                  {transactionType === 'TRANSFER' && (
                    <div className="form-group">
                      <label htmlFor="destination-account">Destination Account Number</label>
                      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                        <input
                          id="destination-account"
                          type="text"
                          inputMode="numeric"
                          value={toAccountId}
                          onChange={(event) => {
                            setToAccountId(event.target.value.replace(/\s/g, ''))
                            setVerifiedRecipient(null)
                            setTransactionError('')
                            setTransactionReceipt(null)
                          }}
                          placeholder="Enter recipient account number"
                          disabled={submitting || recipientLoading}
                          required
                        />
                        <button
                          type="button"
                          className="view-button"
                          onClick={handleVerifyRecipient}
                          disabled={submitting || recipientLoading || !toAccountId.trim()}
                        >
                          {recipientLoading ? 'Verifying...' : 'Verify Account'}
                        </button>
                      </div>
                      <small>Enter the recipient's bank account number.</small>
                      {verifiedRecipient && (
                        <div className="panel" style={{ marginTop: '12px' }}>
                          <p style={{ color: '#16845b', fontWeight: 'bold' }}>
                            ✓ Account verified successfully
                          </p>
                          <p><strong>Recipient Name:</strong> {verifiedRecipient.recipientName}</p>
                          <p><strong>Account Number:</strong> {verifiedRecipient.accountNumber}</p>
                          <p><strong>Account Type:</strong> {verifiedRecipient.accountType}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="form-group">
                    <label htmlFor="transaction-amount">Amount (₹)</label>
                    <input
                      id="transaction-amount"
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      placeholder="Enter amount"
                      disabled={submitting}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="transaction-description">Description (Optional)</label>
                    <input
                      id="transaction-description"
                      type="text"
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="Enter transaction description"
                      disabled={submitting}
                    />
                  </div>

                  {transactionError && <p className="form-error" role="alert">{transactionError}</p>}
                  {successMessage && <p className="form-success" role="status">{successMessage}</p>}

                  <button
                    type="submit"
                    className="login-submit"
                    disabled={submitting || loadingAccounts || !selectedAccount || !pinConfigured}
                  >
                    {`Continue to ${activeTransactionLabel}`}
                  </button>
                </form>
              </div>

              {activeCustomerPage === 'Make a Transaction' && transactionReceipt && (
                <div className="panel" style={{ marginTop: '18px' }} role="status">
                  <h3>Transfer Completed Successfully</h3>
                  <p><strong>Transaction ID:</strong> {transactionReceipt.transactionId}</p>
                  <p><strong>Recipient Name:</strong> {transactionReceipt.recipientName}</p>
                  <p><strong>Destination Account Number:</strong> {transactionReceipt.accountNumber}</p>
                  <p><strong>Amount:</strong> ₹{transactionReceipt.amount.toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}</p>
                </div>
              )}

              <div className="panel customer-transactions-panel" id="customer-history" style={{ display: activeCustomerPage === 'Transaction History' ? 'block' : 'none' }}>
                <div className="panel-heading">
                  <div>
                    <h3>Transaction History</h3>
                    <p>Account {selectedAccount || '—'}</p>
                  </div>
                  <button
                    type="button"
                    className="view-button"
                    onClick={() => loadTransactions(selectedAccount)}
                    disabled={loadingTransactions}
                  >
                    {loadingTransactions ? 'Loading...' : 'Refresh History'}
                  </button>
                </div>

                {loadingTransactions ? (
                  <p>Loading transactions...</p>
                ) : transactions.length === 0 ? (
                  <p>No transactions found for this account.</p>
                ) : (
                  <>
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Transaction ID</th>
                          <th>Type</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transactions.slice(transactionPage * transactionPageSize, (transactionPage + 1) * transactionPageSize).map((transaction, index) => {
                          const id = transaction.transactionId ?? transaction.transaction_id
                          const amountValue = Number(transaction.amount)
                          const status = String(
                            transaction.status || transaction.outcome || 'UNKNOWN'
                          ).toUpperCase()
                          const date = transaction.createdAt || transaction.created_at

                          return (
                            <tr key={id ?? index}>
                              <td>{id ?? '—'}</td>
                              <td>{transaction.transactionType || transaction.transaction_type || '—'}</td>
                              <td>
                                {Number.isFinite(amountValue)
                                  ? `₹${amountValue.toLocaleString('en-IN', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}`
                                  : '—'}
                              </td>
                              <td>
                                <span className={`status ${status === 'SUCCESS' ? 'success' : 'failed'}`}>
                                  {status}
                                </span>
                              </td>
                              <td>{date ? new Date(date).toLocaleString('en-IN') : '—'}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                  {transactions.length > transactionPageSize && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', gap: '10px' }}>
                      <small>Showing {transactionPage * transactionPageSize + 1}–{Math.min((transactionPage + 1) * transactionPageSize, transactions.length)} of {transactions.length} transactions · Page {transactionPage + 1} of {Math.ceil(transactions.length / transactionPageSize)}</small>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" className="view-button" disabled={transactionPage === 0} onClick={() => setTransactionPage((page) => Math.max(0, page - 1))}>Previous</button>
                        <button type="button" className="view-button" disabled={(transactionPage + 1) * transactionPageSize >= transactions.length} onClick={() => setTransactionPage((page) => page + 1)}>Next</button>
                      </div>
                    </div>
                  )}
                  </>
                )}
              </div>
            </>
          ))}

          {/* Spending Analytics */}
          <section className="panel customer-analytics-panel" id="customer-analytics" style={{ display: activeCustomerPage === 'Spending Analytics' ? 'block' : 'none' }}>
            <div className="panel-heading">
              <div>
                <h3>Spending Analytics</h3>
                <p>Review your yearly deposits, withdrawals and transfers.</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
                <div className="form-group" style={{ minWidth: '130px', marginBottom: 0 }}>
                  <label htmlFor="analytics-year">Select Year</label>
                  <select
                    id="analytics-year"
                    value={analyticsYear}
                    onChange={(event) => setAnalyticsYear(Number(event.target.value))}
                    disabled={analyticsLoading}
                  >
                    {Array.from({ length: 6 }, (_, index) => new Date().getFullYear() - index).map((year) => (
                      <option key={year} value={year}>{year}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="view-button"
                  onClick={() => loadAnalytics(analyticsYear)}
                  disabled={analyticsLoading}
                >
                  {analyticsLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
            </div>

            {analyticsLoading ? (
              <p>Loading spending analytics...</p>
            ) : analyticsError ? (
              <p className="form-error" role="alert">{analyticsError}</p>
            ) : analytics ? (
              <>
                <div className="customer-analytics-cards" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px', margin: '18px 0' }}>
                  <div className="panel">
                    <small>Total Deposits</small>
                    <h2 style={{ color: '#16845b' }}>{formatRupees(analytics.totalDeposits)}</h2>
                  </div>
                  <div className="panel">
                    <small>Total Withdrawals</small>
                    <h2 style={{ color: '#c44747' }}>{formatRupees(analytics.totalWithdrawals)}</h2>
                  </div>
                  <div className="panel">
                    <small>Total Transfers Sent</small>
                    <h2>{formatRupees(analytics.totalTransfers)}</h2>
                  </div>
                  <div className="panel">
                    <small>Net Cash Flow</small>
                    <h2 style={{ color: Number(analytics.netCashFlow) < 0 ? '#c44747' : '#16845b' }}>
                      {formatRupees(analytics.netCashFlow)}
                    </h2>
                    <small>Deposits minus withdrawals</small>
                  </div>
                </div>

                <div className="panel" style={{ marginBottom: '18px' }}>
                  <div className="panel-heading">
                    <div>
                      <h3>Monthly Cash Flow — {analytics.year}</h3>
                      <p>Deposits compared with withdrawals</p>
                    </div>
                    <span>{(analytics.monthlySummary || []).reduce((total, month) => total + Number(month.transactionCount || 0), 0).toLocaleString('en-IN')} transactions</span>
                  </div>
                  <div style={{ display: 'grid', gap: '14px', marginTop: '18px' }}>
                    {Array.from({ length: 12 }, (_, index) => {
                      const monthNumber = index + 1
                      const month = (analytics.monthlySummary || []).find((item) => Number(item.monthNumber) === monthNumber) || {}
                      const deposits = Number(month.deposits || 0)
                      const withdrawals = Number(month.withdrawals || 0)
                      const maxValue = Math.max(deposits, withdrawals, 1)
                      const monthLabel = new Date(analytics.year, index, 1).toLocaleString('en-IN', { month: 'short' })
                      return (
                        <div key={monthNumber} style={{ display: 'grid', gridTemplateColumns: '42px minmax(0, 1fr)', gap: '12px', alignItems: 'center' }}>
                          <strong>{monthLabel}</strong>
                          <div>
                            <div style={{ height: '10px', background: '#e8edf5', borderRadius: '8px', overflow: 'hidden', marginBottom: '5px' }}>
                              <div title={`Deposits ${formatRupees(deposits)}`} style={{ height: '100%', width: `${(deposits / maxValue) * 100}%`, background: '#16845b', borderRadius: '8px' }} />
                            </div>
                            <div style={{ height: '10px', background: '#e8edf5', borderRadius: '8px', overflow: 'hidden' }}>
                              <div title={`Withdrawals ${formatRupees(withdrawals)}`} style={{ height: '100%', width: `${(withdrawals / maxValue) * 100}%`, background: '#c44747', borderRadius: '8px' }} />
                            </div>
                            <small style={{ display: 'block', marginTop: '4px' }}>
                              In: {formatRupees(deposits)} · Out: {formatRupees(withdrawals)} · Transfers: {formatRupees(month.transfers || 0)}
                            </small>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginTop: '18px' }}>
                    <span><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#16845b', borderRadius: '2px', marginRight: '6px' }} />Deposits</span>
                    <span><span style={{ display: 'inline-block', width: '10px', height: '10px', background: '#c44747', borderRadius: '2px', marginRight: '6px' }} />Withdrawals</span>
                  </div>
                </div>

                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr><th>Month</th><th>Deposits</th><th>Withdrawals</th><th>Transfers Sent</th><th>Transactions</th></tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: 12 }, (_, index) => {
                        const monthNumber = index + 1
                        const month = (analytics.monthlySummary || []).find((item) => Number(item.monthNumber) === monthNumber) || {}
                        return (
                          <tr key={monthNumber}>
                            <td>{new Date(analytics.year, index, 1).toLocaleString('en-IN', { month: 'long' })}</td>
                            <td>{formatRupees(month.deposits)}</td>
                            <td>{formatRupees(month.withdrawals)}</td>
                            <td>{formatRupees(month.transfers)}</td>
                            <td>{Number(month.transactionCount || 0).toLocaleString('en-IN')}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p>No analytics data is available for {analyticsYear}.</p>
            )}
          </section>
        </section>
      </main>

      {changePasswordOpen && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <h2 style={{ marginTop: 0 }}>Change Password</h2>
              <button
                type="button"
                className="view-button"
                onClick={() => {
                  if (!changePasswordSubmitting) {
                    setChangePasswordOpen(false)
                    setChangePasswordError('')
                    setChangePasswordSuccess('')
                    setChangeCurrentPassword('')
                    setChangeNewPassword('')
                    setChangeConfirmPassword('')
                  }
                }}
                disabled={changePasswordSubmitting}
                aria-label="Close change password"
              >
                ✕
              </button>
            </div>
            <p>Enter your current password and choose a new password for your Finora account.</p>
            <form onSubmit={handleDashboardPasswordChange} className="customer-form">
              <div className="form-group">
                <label htmlFor="dashboard-current-password">Current Password</label>
                <input
                  id="dashboard-current-password"
                  type="password"
                  autoComplete="current-password"
                  value={changeCurrentPassword}
                  onChange={(event) => setChangeCurrentPassword(event.target.value)}
                  disabled={changePasswordSubmitting}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="dashboard-new-password">New Password</label>
                <input
                  id="dashboard-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={changeNewPassword}
                  onChange={(event) => setChangeNewPassword(event.target.value)}
                  disabled={changePasswordSubmitting}
                  required
                />
                <small>Use at least 8 characters.</small>
              </div>
              <div className="form-group">
                <label htmlFor="dashboard-confirm-password">Confirm New Password</label>
                <input
                  id="dashboard-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={changeConfirmPassword}
                  onChange={(event) => setChangeConfirmPassword(event.target.value)}
                  disabled={changePasswordSubmitting}
                  required
                />
              </div>
              {changePasswordError && <p className="form-error" role="alert">{changePasswordError}</p>}
              {changePasswordSuccess && <p className="form-success" role="status">{changePasswordSuccess}</p>}
              <button type="submit" className="login-submit" disabled={changePasswordSubmitting}>
                {changePasswordSubmitting ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {pinStatusLoading && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <h2>Checking transaction PIN</h2>
            <p>Please wait while we check your PIN setup status.</p>
          </div>
        </div>
      )}

      {!pinStatusLoading && pinSetupOpen && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <h2>Create your transaction PIN</h2>
            <p>Set a personal four-digit PIN. You will need it to confirm every transaction.</p>
            <form onSubmit={handlePinSetup} className="customer-form">
              <div className="form-group">
                <label htmlFor="setup-login-password">Confirm your login password</label>
                <input
                  id="setup-login-password"
                  type="password"
                  autoComplete="current-password"
                  value={setupPassword}
                  onChange={(event) => setSetupPassword(event.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="new-transaction-pin">Create 4-digit PIN</label>
                <input
                  id="new-transaction-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9]{4}"
                  autoComplete="new-password"
                  value={newPin}
                  onChange={(event) => setNewPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                  required
                />
              </div>
              <div className="form-group">
                <label htmlFor="confirm-transaction-pin">Confirm 4-digit PIN</label>
                <input
                  id="confirm-transaction-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9]{4}"
                  autoComplete="new-password"
                  value={confirmNewPin}
                  onChange={(event) => setConfirmNewPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
                  required
                />
              </div>
              {pinSetupError && <p className="form-error" role="alert">{pinSetupError}</p>}
              <button type="submit" className="login-submit" disabled={pinSetupSubmitting}>
                {pinSetupSubmitting ? 'Saving PIN...' : 'Create Transaction PIN'}
              </button>
            </form>
          </div>
        </div>
      )}

      {pinModalOpen && (
        <div style={modalOverlayStyle}>
          <div style={modalCardStyle}>
            <h2>Confirm {activeTransactionLabel}</h2>
            <p>Enter your four-digit transaction PIN to authorize this transaction.</p>
            <form onSubmit={handlePinConfirmed} className="customer-form">
              <div className="form-group">
                <label htmlFor="transaction-pin-entry">Transaction PIN</label>
                <input
                  id="transaction-pin-entry"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  pattern="[0-9]{4}"
                  autoComplete="off"
                  value={transactionPin}
                  onChange={(event) => {
                    setTransactionPin(event.target.value.replace(/\D/g, '').slice(0, 4))
                    setTransactionError('')
                  }}
                  required
                  autoFocus
                />
              </div>
              {transactionError && <p className="form-error" role="alert">{transactionError}</p>}
              <div style={{ display: 'flex', gap: '12px' }}>
                <button type="submit" className="login-submit" disabled={submitting}>
                  {submitting ? 'Verifying...' : 'Confirm Transaction'}
                </button>
                <button
                  type="button"
                  className="view-button"
                  disabled={submitting}
                  onClick={() => {
                    setPinModalOpen(false)
                    setPendingTransaction(null)
                    setTransactionPin('')
                    setTransactionError('')
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

const modalOverlayStyle = {
  position: 'fixed',
  inset: 0,
  zIndex: 1000,
  background: 'rgba(10, 18, 35, 0.68)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '20px',
}

const modalCardStyle = {
  width: '100%',
  maxWidth: '460px',
  maxHeight: '90vh',
  overflowY: 'auto',
  background: '#ffffff',
  color: '#172033',
  borderRadius: '16px',
  padding: '28px',
  boxShadow: '0 20px 60px rgba(0,0,0,0.25)',
}

function getAccountId(account) {
  return account.accountId ?? account.account_id
}

function formatRupees(value) {
  const amount = Number(value || 0)
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

async function readError(response, fallback) {
  const text = await response.text()

  if (!text) return fallback

  try {
    const body = JSON.parse(text)
    return body.message || body.error || fallback
  } catch {
    return text
  }
}

export default App