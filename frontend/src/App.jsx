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
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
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

    if (
      transactionType === 'TRANSFER' &&
      (!toAccountId || String(toAccountId) === String(selectedAccount))
    ) {
      setTransactionError(
        'Please select a valid destination account different from the source account.'
      )
      return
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
        toAccountId: Number(toAccountId),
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
      setSuccessMessage(
        `${transactionType} completed successfully. Transaction ID: ${
          result.transactionId ?? result.transaction_id ?? '—'
        }`
      )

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
          <a className="nav-item active" href="#customer-overview">
            <span className="nav-icon">▦</span> Dashboard
          </a>
          <a className="nav-item" href="#customer-accounts">
            <span className="nav-icon">▤</span> My Accounts
          </a>
          <a className="nav-item" href="#customer-transaction">
            <span className="nav-icon">⇄</span> Make a Transaction
          </a>
          <a className="nav-item" href="#customer-history">
            <span className="nav-icon">▥</span> Transaction History
          </a>
          <a className="nav-item" href="#customer-analytics">
            <span className="nav-icon">◷</span> Spending Analytics
          </a>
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
            <h1>Dashboard</h1>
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
          <div className="welcome-section" id="customer-accounts">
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

          {error && <div className="panel"><p className="form-error">{error}</p></div>}

          {loadingAccounts ? (
            <div className="panel"><p>Loading your accounts...</p></div>
          ) : accounts.length === 0 ? (
            <div className="panel"><p>No accounts are linked to this customer.</p></div>
          ) : (
            <>
              <div className="customer-account-grid">
                {accounts.map((account, index) => {
                  const id = getAccountId(account)
                  const balance = Number(account.balance)
                  return (
                    <button
                      type="button"
                      key={id ?? index}
                      className={`customer-account-card ${
                        String(selectedAccount) === String(id) ? 'selected' : ''
                      }`}
                      onClick={() => {
                        setSelectedAccount(String(id ?? ''))
                        setTransactionError('')
                        setSuccessMessage('')
                      }}
                    >
                      <span>{account.accountType || account.account_type || 'Bank Account'}</span>
                      <strong>
                        {Number.isFinite(balance)
                          ? `₹${balance.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : 'Balance unavailable'}
                      </strong>
                      <small>
                        Account: {account.accountNumber || account.account_number || id || '—'}
                      </small>
                    </button>
                  )
                })}
              </div>

              <div className="panel" id="customer-transaction">
                <div className="panel-heading">
                  <div>
                    <h3>Make a Transaction</h3>
                    <p>Deposit, withdraw or transfer money. A PIN is required to confirm.</p>
                  </div>
                </div>

                <form onSubmit={handleTransactionSubmit} className="customer-form">
                  <div className="form-group">
                    <label htmlFor="transaction-type">Transaction Type</label>
                    <select
                      id="transaction-type"
                      value={transactionType}
                      onChange={(event) => {
                        setTransactionType(event.target.value)
                        setTransactionError('')
                        setSuccessMessage('')
                      }}
                      disabled={submitting}
                    >
                      <option value="DEPOSIT">Deposit</option>
                      <option value="WITHDRAW">Withdraw</option>
                      <option value="TRANSFER">Transfer</option>
                    </select>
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
                      <label htmlFor="destination-account">Destination Account ID</label>
                      <input
                        id="destination-account"
                        type="number"
                        min="1"
                        value={toAccountId}
                        onChange={(event) => setToAccountId(event.target.value)}
                        placeholder="Enter destination account ID"
                        disabled={submitting}
                        required
                      />
                      <small>Enter the account ID of the person receiving the money.</small>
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

              <div className="panel customer-transactions-panel" id="customer-history">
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
                        {transactions.map((transaction, index) => {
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
                )}
              </div>
            </>
          )}

          {/* Spending Analytics */}
          <section className="panel customer-analytics-panel" id="customer-analytics">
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
