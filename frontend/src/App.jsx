import finoraLogo from './assets/Finora logo.png'
import { useEffect, useState } from 'react'
import AdminDashboard from './AdminDashboard'
import { apiFetch, clearSession, readSession, saveSession } from './api'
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

function CustomerDashboard({ user, onLogout }) {
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [selectedAccount, setSelectedAccount] = useState('')
  const [loadingAccounts, setLoadingAccounts] = useState(true)
  const [loadingTransactions, setLoadingTransactions] = useState(false)
  const [error, setError] = useState('')

  // Transaction form state
  const [transactionType, setTransactionType] = useState('DEPOSIT')
  const [amount, setAmount] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [transactionError, setTransactionError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  async function loadAccounts() {
    setLoadingAccounts(true)
    setError('')

    try {
      const response = await apiFetch('/api/customer/accounts')

      if (!response.ok) {
        throw new Error(
          await readError(response, 'Unable to load your accounts.')
        )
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
        throw new Error(
          await readError(response, 'Unable to load account transactions.')
        )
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

  useEffect(() => {
    loadAccounts()
  }, [])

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

  async function handleTransactionSubmit(event) {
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

    try {
      setSubmitting(true)

      const response = await apiFetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        throw new Error(
          await readError(response, 'Transaction could not be completed.')
        )
      }

      const result = await response.json()

      setSuccessMessage(
        `${transactionType} completed successfully. Transaction ID: ${
          result.transactionId ?? result.transaction_id ?? '—'
        }`
      )

      resetTransactionForm()

      // Refresh account balances and selected account history.
      await loadAccounts()
      await loadTransactions(selectedAccount)
    } catch (err) {
      setTransactionError(
        err.message || 'Something went wrong. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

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
        {/* Accounts section */}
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

        {error && (
          <div className="panel">
            <p className="form-error">{error}</p>
          </div>
        )}

        {loadingAccounts ? (
          <div className="panel">
            <p>Loading your accounts...</p>
          </div>
        ) : accounts.length === 0 ? (
          <div className="panel">
            <p>No accounts are linked to this customer.</p>
          </div>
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
                    <span>
                      {account.accountType ||
                        account.account_type ||
                        'Bank Account'}
                    </span>

                    <strong>
                      {Number.isFinite(balance)
                        ? `₹${balance.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`
                        : 'Balance unavailable'}
                    </strong>

                    <small>
                      Account: {account.accountNumber ||
                        account.account_number ||
                        id ||
                        '—'}
                    </small>
                  </button>
                )
              })}
            </div>

            {/* Transaction form */}
            <div className="panel" id="customer-transaction">
              <div className="panel-heading">
                <div>
                  <h3>Make a Transaction</h3>
                  <p>Deposit, withdraw or transfer money.</p>
                </div>
              </div>

              <form
                onSubmit={handleTransactionSubmit}
                className="customer-form"
              >
                <div className="form-group">
                  <label htmlFor="transaction-type">
                    Transaction Type
                  </label>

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
                          {account.accountNumber ||
                            account.account_number ||
                            `Account ${id}`}
                        </option>
                      )
                    })}
                  </select>
                </div>

                {transactionType === 'TRANSFER' && (
                  <div className="form-group">
                    <label htmlFor="destination-account">
                      Destination Account ID
                    </label>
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
                    <small>
                      Enter the account ID of the person receiving the money.
                    </small>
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
                  <label htmlFor="transaction-description">
                    Description (Optional)
                  </label>
                  <input
                    id="transaction-description"
                    type="text"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    placeholder="Enter transaction description"
                    disabled={submitting}
                  />
                </div>

                {transactionError && (
                  <p className="form-error" role="alert">
                    {transactionError}
                  </p>
                )}

                {successMessage && (
                  <p className="form-success" role="status">
                    {successMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className="login-submit"
                  disabled={submitting || loadingAccounts || !selectedAccount}
                >
                  {submitting
                    ? 'Processing...'
                    : `Confirm ${transactionType === 'WITHDRAW'
                        ? 'Withdrawal'
                        : transactionType === 'TRANSFER'
                          ? 'Transfer'
                          : 'Deposit'}`}
                </button>
              </form>
            </div>

            {/* Transaction history */}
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
                        const id =
                          transaction.transactionId ??
                          transaction.transaction_id

                        const amountValue = Number(transaction.amount)

                        const status = String(
                          transaction.status ||
                            transaction.outcome ||
                            'UNKNOWN'
                        ).toUpperCase()

                        const date =
                          transaction.createdAt ||
                          transaction.created_at

                        return (
                          <tr key={id ?? index}>
                            <td>{id ?? '—'}</td>

                            <td>
                              {transaction.transactionType ||
                                transaction.transaction_type ||
                                '—'}
                            </td>

                            <td>
                              {Number.isFinite(amountValue)
                                ? `₹${amountValue.toLocaleString('en-IN', {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })}`
                                : '—'}
                            </td>

                            <td>
                              <span
                                className={`status ${
                                  status === 'SUCCESS' ? 'success' : 'failed'
                                }`}
                              >
                                {status}
                              </span>
                            </td>

                            <td>
                              {date
                                ? new Date(date).toLocaleString('en-IN')
                                : '—'}
                            </td>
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
        </section>
      </main>
    </div>
  )
}

function getAccountId(account) {
  return account.accountId ?? account.account_id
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
