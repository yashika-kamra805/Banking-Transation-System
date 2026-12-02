import { useEffect, useState } from 'react'
import finoraLogo from './assets/Finora logo.png'
import './App.css'
import { apiFetch } from './api'

// Handle different API response formats.
function getArray(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.content)) return response.content
  if (Array.isArray(response?.customers)) return response.customers
  if (Array.isArray(response?.accounts)) return response.accounts
  if (Array.isArray(response?.transactions)) return response.transactions

  return []
}

// Safely read fields with different naming conventions.
function getField(object, ...keys) {
  for (const key of keys) {
    if (object?.[key] !== undefined && object[key] !== null) {
      return object[key]
    }
  }

  return null
}

function AdminDashboard({ user, onLogout }) {
  const [activePage, setActivePage] = useState('Dashboard')

  const [customers, setCustomers] = useState([])
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])

  const [loading, setLoading] = useState(true)
  const [apiOnline, setApiOnline] = useState(false)
  const [databaseOnline, setDatabaseOnline] = useState(false)
  const [error, setError] = useState('')

  const menuItems = [
    { name: 'Dashboard', icon: '▦' },
    { name: 'Customers', icon: '♙' },
    { name: 'Accounts', icon: '▤' },
    { name: 'Transactions', icon: '⇄' },
    { name: 'Reports', icon: '▥' },
  ]

  // Load or refresh data from the main banking database.
  async function refreshDashboard() {
    setLoading(true)
    setError('')

    try {
      const [
        customerResponse,
        accountResponse,
        transactionResponse,
      ] = await Promise.all([
        apiFetch('/api/customers'),
        apiFetch('/api/accounts'),
        apiFetch('/api/transactions'),
      ])

      if (
        !customerResponse.ok ||
        !accountResponse.ok ||
        !transactionResponse.ok
      ) {
        throw new Error('Unable to load dashboard data from the API.')
      }

      const [
        customerData,
        accountData,
        transactionData,
      ] = await Promise.all([
        customerResponse.json(),
        accountResponse.json(),
        transactionResponse.json(),
      ])

      const mainTransactions = getArray(transactionData)

      // Failed transactions and audit events are stored by separate APIs.
      // Treat these as optional so the main dashboard still loads if either
      // supporting endpoint is temporarily unavailable.
      const [failedResult, auditResult] = await Promise.allSettled([
        apiFetch('/api/failed-transactions'),
        apiFetch('/api/audit'),
      ])

      let failedRecords = []
      let auditRecords = []

      if (failedResult.status === 'fulfilled' && failedResult.value.ok) {
        failedRecords = getArray(await failedResult.value.json())
      }

      if (auditResult.status === 'fulfilled' && auditResult.value.ok) {
        auditRecords = getArray(await auditResult.value.json())
      }

      const mainIds = new Set(
        mainTransactions
          .map((item) => getField(item, 'transactionId', 'transaction_id'))
          .filter((id) => id != null)
          .map(String)
      )

      const failedHistory = failedRecords
        .filter((item) => {
          const id = getField(item, 'transactionId', 'transaction_id')
          return id == null || !mainIds.has(String(id))
        })
        .map((item, index) => ({
          transactionId: getField(item, 'transactionId', 'transaction_id'),
          transactionType: 'UNKNOWN',
          amount: null,
          // The API exposes the stored outcome as FAILED or REJECTED.
          status: String(
            getField(item, 'outcome', 'status') || 'FAILED'
          ).toUpperCase(),
          description: getField(item, 'errorMessage', 'error_message'),
          createdAt: getField(item, 'attemptedAt', 'attempted_at'),
          historySourceId: getField(item, 'failedId', 'failed_id') ?? `failed-${index}`,
        }))

      const knownIds = new Set([
        ...mainIds,
        ...failedHistory
          .map((item) => item.transactionId)
          .filter((id) => id != null)
          .map(String),
      ])

      const rejectedHistory = auditRecords
        .filter((item) => {
          const action = String(getField(item, 'action') || '').toUpperCase()
          const details = String(getField(item, 'details') || '').toUpperCase()
          const id = getField(item, 'transactionId', 'transaction_id')
          const isRejected = action.includes('REJECT') || details.includes('REJECT')
          return isRejected && id != null && !knownIds.has(String(id))
        })
        .map((item, index) => ({
          transactionId: getField(item, 'transactionId', 'transaction_id'),
          transactionType: 'UNKNOWN',
          amount: null,
          status: 'REJECTED',
          description: getField(item, 'details'),
          createdAt: getField(item, 'createdAt', 'created_at'),
          historySourceId: `rejected-${getField(item, 'auditId', 'audit_id') ?? index}`,
        }))

      setCustomers(getArray(customerData))
      setAccounts(getArray(accountData))
      setTransactions([...mainTransactions, ...failedHistory, ...rejectedHistory])
      setApiOnline(true)

      const healthResponse = await apiFetch('/api/health/db')
      if (healthResponse.ok) {
        const healthText = await healthResponse.text()
        setDatabaseOnline(healthText.includes('connected successfully'))
      } else {
        setDatabaseOnline(false)
      }
    } catch (err) {
      setApiOnline(false)
      setDatabaseOnline(false)
      setError(err.message || 'Could not connect to the backend.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refreshDashboard()
  }, [])


  // Register a new customer and refresh the customer list.
  async function handleAddCustomer(customerData) {
    const response = await apiFetch('/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(customerData),
    })

    if (!response.ok) {
      const message = await response.text()
      throw new Error(message || 'Could not create customer.')
    }

    const customersResponse = await apiFetch('/api/customers')

    if (!customersResponse.ok) {
      throw new Error(
        'Customer created, but the customer list could not be refreshed.'
      )
    }

    const data = await customersResponse.json()
    setCustomers(getArray(data))
  }


  // Create a new account and refresh the account list.
  async function handleAddAccount(accountData) {
    const response = await apiFetch('/api/accounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(accountData),
    })

    if (!response.ok) {
      const message = await response.text()
      throw new Error(message || 'Could not create account.')
    }

    const accountsResponse = await apiFetch('/api/accounts')

    if (!accountsResponse.ok) {
      throw new Error(
        'Account created, but the account list could not be refreshed.'
      )
    }

    const data = await accountsResponse.json()
    setAccounts(getArray(data))
  }


  // Submit a deposit, withdrawal, or transfer and refresh banking data.
  async function handleTransaction(transactionType, transactionData) {
    const endpoint = {
      DEPOSIT: '/api/transactions/deposit',
      WITHDRAW: '/api/transactions/withdraw',
      TRANSFER: '/api/transactions/transfer',
    }[transactionType]

    if (!endpoint) {
      throw new Error('Unsupported transaction type.')
    }

    const response = await apiFetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...transactionData,
        idempotencyKey:
          globalThis.crypto?.randomUUID?.() ||
          `Finora-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      }),
    })

    if (!response.ok) {
      const message = await response.text()
      throw new Error(message || 'Transaction could not be completed.')
    }

    const [transactionsResponse, accountsResponse] = await Promise.all([
      apiFetch('/api/transactions'),
      apiFetch('/api/accounts'),
    ])

    if (!transactionsResponse.ok || !accountsResponse.ok) {
      throw new Error(
        'Transaction was submitted, but the latest records could not be refreshed.'
      )
    }

    const [transactionList, accountList] = await Promise.all([
      transactionsResponse.json(),
      accountsResponse.json(),
    ])

    setAccounts(getArray(accountList))
    // Reuse the dashboard loader to include failed transactions and audit-based
    // rejected records in the refreshed transaction history.
    await refreshDashboard()
  }

  const successfulTransactions = transactions.filter(
    (txn) =>
      String(getField(txn, 'status', 'outcome') || '').toUpperCase() === 'SUCCESS'
  )

  const accountMap = new Map(
    accounts.map((account) => [
      String(getField(account, 'accountId', 'account_id')),
      account,
    ])
  )

  const customerMap = new Map(
    customers.map((customer) => [
      String(getField(customer, 'customerId', 'customer_id')),
      customer,
    ])
  )

  function getCustomerName(transaction) {
    const accountId = getField(
      transaction,
      'fromAccountId',
      'from_account_id',
      'toAccountId',
      'to_account_id'
    )

    const account = accountMap.get(String(accountId))

    if (!account) {
      return accountId ? `Account ${accountId}` : '—'
    }

    const customerId = getField(account, 'customerId', 'customer_id')
    const customer = customerMap.get(String(customerId))

    return customer
      ? getField(customer, 'fullName', 'full_name') || 'Unknown customer'
      : `Account ${accountId}`
  }

  function formatAmount(amount) {
    const number = Number(amount)

    if (!Number.isFinite(number)) return '—'

    return `₹${number.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  const recentTransactions = [...transactions]
    .sort((a, b) => {
      const dateA = new Date(
        getField(a, 'createdAt', 'created_at') || 0
      ).getTime()

      const dateB = new Date(
        getField(b, 'createdAt', 'created_at') || 0
      ).getTime()

      return dateB - dateA
    })
    .slice(0, 5)

  return (
    <div className="admin-layout">

      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <img
            src={finoraLogo}
            alt="Finora logo"
            className="brand-logo"
            style={{ width: 48, height: 48, objectFit: "contain" }}
          />

          <div>
            <h2>Finora</h2>
            <span>ADMIN PANEL</span>
          </div>
        </div>

        <p className="menu-label">MAIN MENU</p>

        <nav>
          {menuItems.map((item) => (
            <button
              key={item.name}
              className={`nav-item ${
                activePage === item.name ? 'active' : ''
              }`}
              onClick={() => setActivePage(item.name)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="admin-avatar">
            {(user?.username || 'A').charAt(0).toUpperCase()}
          </div>

          <div>
            <strong>{user?.username || 'Administrator'}</strong>
            <span>{user?.role || 'ADMIN'}</span>
          </div>

          <button
            type="button"
            className="view-button"
            onClick={onLogout}
            title="Sign out"
          >
            Logout
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{activePage}</h1>
            <p>Banking Transaction Processing System</p>
          </div>

          <div className="topbar-right">
            <span className="online-dot"></span>
            <span>System Online</span>
            <div className="profile-circle">{(user?.username || 'A').charAt(0).toUpperCase()}</div>
          </div>
        </header>

        {/* Dashboard */}
        {activePage === 'Dashboard' ? (
          <>
            <section className="welcome-section">
              <div>
                <h2>Welcome to Finora</h2>
                <p>Here's an overview of your banking operations.</p>
              </div>

              <div className="dashboard-actions">
                <span className="date-label">
                  {new Date().toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
                <button
                  type="button"
                  className="view-button"
                  onClick={refreshDashboard}
                  disabled={loading}
                >
                  {loading ? 'Refreshing...' : '↻ Refresh Data'}
                </button>
              </div>
            </section>

            {error && (
              <div className="panel">
                <p>{error}</p>
              </div>
            )}

            <section className="stats-grid">
              <StatCard
                icon="♙"
                title="Total Customers"
                value={loading ? '...' : customers.length}
                note="Registered customers"
              />

              <StatCard
                icon="▤"
                title="Total Accounts"
                value={loading ? '...' : accounts.length}
                note="Bank accounts"
              />

              <StatCard
                icon="₹"
                title="Total Transactions"
                value={loading ? '...' : transactions.length}
                note="Recorded transactions"
              />

              <StatCard
                icon="✓"
                title="Successful Transactions"
                value={loading ? '...' : successfulTransactions.length}
                note="Successfully completed"
              />
            </section>

            <section className="balance-section">
              <div className="section-heading">
                <div>
                  <h3>Account Balances</h3>
                  <p>Current balances across your bank accounts</p>
                </div>
              </div>
              {accounts.length === 0 ? (
                <div className="panel">
                  <p>No accounts available.</p>
                </div>
              ) : (
                <div className="balance-grid">
                  {accounts.map((account, index) => {
                    const id = getField(account, 'accountId', 'account_id')
                    const number = getField(account, 'accountNumber', 'account_number')
                    const balance = Number(getField(account, 'balance'))
                    const customerId = getField(account, 'customerId', 'customer_id')
                    const owner = customers.find(
                      (customer) =>
                        String(getField(customer, 'customerId', 'customer_id')) ===
                        String(customerId)
                    )
                    const ownerName = owner
                      ? getField(owner, 'fullName', 'full_name')
                      : 'Customer'
                    return (
                      <div className="balance-card" key={id ?? index}>
                        <div className="balance-card-top">
                          <span>{getField(account, 'accountType', 'account_type') || 'BANK ACCOUNT'}</span>
                          <span className="balance-card-id">#{id ?? '—'}</span>
                        </div>
                        <strong>{Number.isFinite(balance)
                          ? `₹${balance.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : '—'}</strong>
                        <p>{ownerName || 'Customer'}</p>
                        <small>{number || 'Account number unavailable'}</small>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <section className="content-grid">
              <div className="panel transaction-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Recent Transactions</h3>
                    <p>
                      {loading
                        ? 'Loading transaction records...'
                        : 'Latest records from your database'}
                    </p>
                  </div>

                  <button
                    className="view-button"
                    onClick={() => setActivePage('Transactions')}
                  >
                    View all →
                  </button>
                </div>

                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Transaction ID</th>
                        <th>Customer</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>

                    <tbody>
                      {!loading && recentTransactions.length === 0 && (
                        <tr>
                          <td colSpan="5">No transactions found.</td>
                        </tr>
                      )}

                      {recentTransactions.map((txn, index) => {
                        const id = getField(
                          txn,
                          'transactionId',
                          'transaction_id'
                        )

                        const status = String(
                          getField(txn, 'status', 'outcome') || 'UNKNOWN'
                        ).toUpperCase()

                        const type = getField(
                          txn,
                          'transactionType',
                          'transaction_type'
                        )

                        const amount = getField(txn, 'amount')

                        return (
                          <tr key={id ?? index}>
                            <td className="transaction-id">
                              {id ?? '—'}
                            </td>

                            <td>{getCustomerName(txn)}</td>
                            <td>{type ?? '—'}</td>

                            <td className="amount">
                              {formatAmount(amount)}
                            </td>

                            <td>
                              <span
                                className={`status ${
                                  status === 'SUCCESS' ? 'success' : 'failed'
                                }`}
                                style={
                                  status === 'REJECTED'
                                    ? { backgroundColor: '#fff0d6', color: '#9a6700' }
                                    : undefined
                                }
                              >
                                {status}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel activity-panel">
                <h3>System Overview</h3>
                <p className="panel-subtitle">Application status</p>

                <SystemStatus
                  online={true}
                  title="React Frontend"
                  description="Running"
                />

                <SystemStatus
                  online={apiOnline}
                  title="Spring Boot API"
                  description={apiOnline ? 'Connected' : 'Not connected'}
                />

                <SystemStatus
                  online={databaseOnline}
                  title="MySQL Database"
                  description={
                    databaseOnline ? 'Connected' : 'Not connected'
                  }
                />
              </div>
            </section>
          </>

        ) : activePage === 'Customers' ? (
          <CustomersPage
            customers={customers}
            loading={loading}
            onAddCustomer={handleAddCustomer}
          />

        ) : activePage === 'Accounts' ? (
          <AccountsPage
            accounts={accounts}
            customers={customers}
            loading={loading}
            onAddAccount={handleAddAccount}
          />

        ) : activePage === 'Transactions' ? (
          <TransactionsPage
            transactions={transactions}
            accounts={accounts}
            loading={loading}
            onSubmitTransaction={handleTransaction}
          />

        ) : activePage === 'Reports' ? (
          <ReportsPage
            accounts={accounts}
            customers={customers}
            transactions={transactions}
          />

        ) : (
          <section className="panel page-placeholder">
            <h2>{activePage}</h2>
            <p>
              This section will be connected to your Spring Boot REST APIs
              in the next development steps.
            </p>
          </section>
        )}
      </main>
    </div>
  )
}

// Reusable dashboard statistic card.
function StatCard({ icon, title, value, note }) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{title}</span>
        <div className="stat-icon">{icon}</div>
      </div>

      <h2>{value}</h2>
      <p>{note}</p>
    </div>
  )
}

// Reusable system connection status.
function SystemStatus({ online, title, description }) {
  return (
    <div className="system-status">
      <span
        className={`status-indicator ${online ? '' : 'pending'}`}
      ></span>

      <div>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
    </div>
  )
}

// Customer management page with registration form.
function CustomersPage({ customers, loading, onAddCustomer }) {
  const [showForm, setShowForm] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')

  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()

    setFormError('')
    setSuccessMessage('')

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim()
    const trimmedPhone = phone.trim()

    if (!trimmedName || !trimmedEmail || !trimmedPhone) {
      setFormError('Please fill in all fields.')
      return
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailPattern.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.')
      return
    }

    if (!/^\d{10}$/.test(trimmedPhone)) {
      setFormError('Please enter a valid 10-digit phone number.')
      return
    }

    try {
      setSaving(true)

      await onAddCustomer({
        fullName: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
      })

      setFullName('')
      setEmail('')
      setPhone('')
      setShowForm(false)

      setSuccessMessage('Customer registered successfully.')
    } catch (err) {
      setFormError(err.message || 'Unable to register customer.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-placeholder">
      <div className="welcome-section">
        <div>
          <h2>Customer Management</h2>
          <p>Manage your registered banking customers</p>
        </div>

        <span className="date-label">
          Total Customers: {customers.length}
        </span>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>Customer Records</h3>
            <p>Customer information from the main banking database</p>
          </div>

          <button
            type="button"
            className="view-button"
            onClick={() => {
              setShowForm(!showForm)
              setFormError('')
              setSuccessMessage('')
            }}
          >
            {showForm ? 'Cancel' : '+ Add Customer'}
          </button>
        </div>

        {successMessage && (
          <p className="success-message">{successMessage}</p>
        )}

        {showForm && (
          <form onSubmit={handleSubmit} className="customer-form">
            <h3>Register New Customer</h3>

            <div className="form-group">
              <label htmlFor="customer-name">Full Name</label>

              <input
                id="customer-name"
                type="text"
                placeholder="Enter full name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={100}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="customer-email">Email Address</label>

              <input
                id="customer-email"
                type="email"
                placeholder="Enter email address"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                maxLength={150}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="customer-phone">Phone Number</label>

              <input
                id="customer-phone"
                type="tel"
                placeholder="Enter 10-digit phone number"
                value={phone}
                onChange={(event) =>
                  setPhone(event.target.value.replace(/\D/g, '').slice(0, 10))
                }
                maxLength={10}
                required
              />
            </div>

            {formError && (
              <p className="form-error">{formError}</p>
            )}

            <button
              type="submit"
              className="view-button"
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Register Customer'}
            </button>
          </form>
        )}

        {loading ? (
          <p>Loading customers...</p>
        ) : customers.length === 0 ? (
          <p>No customers found.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Customer ID</th>
                  <th>Full Name</th>
                  <th>Email</th>
                  <th>Phone</th>
                </tr>
              </thead>

              <tbody>
                {customers.map((customer, index) => (
                  <tr
                    key={
                      getField(customer, 'customerId', 'customer_id') ??
                      index
                    }
                  >
                    <td>
                      {getField(
                        customer,
                        'customerId',
                        'customer_id'
                      ) ?? '—'}
                    </td>

                    <td>
                      {getField(
                        customer,
                        'fullName',
                        'full_name'
                      ) ?? '—'}
                    </td>

                    <td>{getField(customer, 'email') ?? '—'}</td>

                    <td>
                      {getField(
                        customer,
                        'phone',
                        'phoneNumber',
                        'phone_number'
                      ) ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

// Account management page with account creation and account listing.
function AccountsPage({ accounts, customers, loading, onAddAccount }) {
  const [showForm, setShowForm] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [accountType, setAccountType] = useState('SAVINGS')
  const [openingBalance, setOpeningBalance] = useState('0')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function formatAmount(amount) {
    const number = Number(amount)
    if (!Number.isFinite(number)) return '—'

    return `₹${number.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  function getCustomerName(id) {
    const customer = customers.find(
      (item) =>
        String(getField(item, 'customerId', 'customer_id')) === String(id)
    )

    return customer
      ? getField(customer, 'fullName', 'full_name') || 'Unknown customer'
      : 'Unknown customer'
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSuccessMessage('')

    if (!customerId) {
      setFormError('Please select a customer.')
      return
    }

    if (openingBalance.trim() === '') {
      setFormError('Please enter an opening balance.')
      return
    }

    const balance = Number(openingBalance)
    if (!Number.isFinite(balance) || balance < 0) {
      setFormError('Opening balance must be zero or greater.')
      return
    }

    try {
      setSaving(true)
      await onAddAccount({
        customerId: Number(customerId),
        accountType,
        openingBalance: balance,
      })

      setCustomerId('')
      setAccountType('SAVINGS')
      setOpeningBalance('0')
      setShowForm(false)
      setSuccessMessage('Account created successfully.')
    } catch (err) {
      setFormError(err.message || 'Unable to create account.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-placeholder">
      <div className="welcome-section">
        <div>
          <h2>Account Management</h2>
          <p>Manage customer bank accounts</p>
        </div>

        <span className="date-label">
          Total Accounts: {accounts.length}
        </span>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>Account Records</h3>
            <p>Accounts from the main banking database</p>
          </div>

          <button
            type="button"
            className="view-button"
            onClick={() => {
              setShowForm(!showForm)
              setFormError('')
              setSuccessMessage('')
            }}
          >
            {showForm ? 'Cancel' : '+ Add Account'}
          </button>
        </div>

        {successMessage && (
          <p className="success-message">{successMessage}</p>
        )}

        {showForm && (
          <form onSubmit={handleSubmit} className="customer-form">
            <h3>Create New Account</h3>

            <div className="form-group">
              <label htmlFor="account-customer">Select Customer</label>
              <select
                id="account-customer"
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                required
              >
                <option value="">Choose a customer</option>
                {customers.map((customer, index) => {
                  const id = getField(customer, 'customerId', 'customer_id')
                  return (
                    <option key={id ?? index} value={id ?? ''}>
                      {getField(customer, 'fullName', 'full_name') || 'Unnamed customer'}
                      {' (ID: '}
                      {id ?? '—'}
                      {')'}
                    </option>
                  )
                })}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="account-type">Account Type</label>
              <select
                id="account-type"
                value={accountType}
                onChange={(event) => setAccountType(event.target.value)}
              >
                <option value="SAVINGS">Savings</option>
                <option value="CURRENT">Current</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="opening-balance">Opening Balance (₹)</label>
              <input
                id="opening-balance"
                type="number"
                min="0"
                step="0.01"
                value={openingBalance}
                onChange={(event) => setOpeningBalance(event.target.value)}
                required
              />
            </div>

            {formError && <p className="form-error">{formError}</p>}

            <button
              type="submit"
              className="view-button"
              disabled={saving || customers.length === 0}
            >
              {saving ? 'Creating...' : 'Create Account'}
            </button>

            {customers.length === 0 && (
              <p className="form-error">
                Register a customer before creating an account.
              </p>
            )}
          </form>
        )}

        {loading ? (
          <p>Loading accounts...</p>
        ) : accounts.length === 0 ? (
          <p>No accounts found.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Account ID</th>
                  <th>Account Number</th>
                  <th>Customer</th>
                  <th>Account Type</th>
                  <th>Balance</th>
                </tr>
              </thead>

              <tbody>
                {accounts.map((account, index) => {
                  const id = getField(account, 'accountId', 'account_id')
                  const linkedCustomerId = getField(
                    account,
                    'customerId',
                    'customer_id'
                  )

                  return (
                    <tr key={id ?? index}>
                      <td>{id ?? '—'}</td>
                      <td>
                        {getField(account, 'accountNumber', 'account_number') ?? '—'}
                      </td>
                      <td>{getCustomerName(linkedCustomerId)}</td>
                      <td>
                        {getField(account, 'accountType', 'account_type') ?? '—'}
                      </td>
                      <td className="amount">
                        {formatAmount(getField(account, 'balance'))}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

// Transaction management page: deposits, withdrawals, transfers, and history.
function TransactionsPage({
  transactions,
  accounts,
  loading,
  onSubmitTransaction,
}) {
  const [transactionType, setTransactionType] = useState('DEPOSIT')
  const [accountId, setAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [filterType, setFilterType] = useState('ALL')
  const [filterStatus, setFilterStatus] = useState('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [searchMode, setSearchMode] = useState('TRANSACTION_ID')

  function formatAmount(value) {
    const number = Number(value)
    if (!Number.isFinite(number)) return '—'

    return `₹${number.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  function getAccountLabel(id) {
    const account = accounts.find(
      (item) =>
        String(getField(item, 'accountId', 'account_id')) === String(id)
    )

    if (!account) return `Account ${id}`

    const number = getField(account, 'accountNumber', 'account_number')
    return `${number || `Account ${id}`} (ID: ${id})`
  }

  function getTransactionAccountLabel(transaction) {
    const fromId = getField(
      transaction,
      'fromAccountId',
      'from_account_id'
    )
    const toId = getField(
      transaction,
      'toAccountId',
      'to_account_id'
    )

    // Transfers have both account IDs. Deposits may use the destination
    // account, while withdrawals may use the source account.
    if (fromId != null && toId != null) {
      return `${getAccountLabel(fromId)} → ${getAccountLabel(toId)}`
    }

    const singleAccountId = fromId ?? toId
    return singleAccountId != null
      ? getAccountLabel(singleAccountId)
      : '—'
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError('')
    setSuccessMessage('')

    if (!accountId) {
      setFormError(
        transactionType === 'TRANSFER'
          ? 'Please select a source account.'
          : 'Please select an account.'
      )
      return
    }

    if (transactionType === 'TRANSFER' && !toAccountId) {
      setFormError('Please select a destination account.')
      return
    }

    if (
      transactionType === 'TRANSFER' &&
      String(accountId) === String(toAccountId)
    ) {
      setFormError('Source and destination accounts must be different.')
      return
    }

    if (amount.trim() === '') {
      setFormError('Please enter an amount.')
      return
    }

    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Amount must be greater than zero.')
      return
    }

    const payload = {
      amount: numericAmount,
      description: description.trim() || null,
    }

    if (transactionType === 'TRANSFER') {
      payload.fromAccountId = Number(accountId)
      payload.toAccountId = Number(toAccountId)
    } else {
      payload.accountId = Number(accountId)
    }

    try {
      setSaving(true)
      await onSubmitTransaction(transactionType, payload)

      setAmount('')
      setDescription('')
      setAccountId('')
      setToAccountId('')
      setSuccessMessage(
        `${transactionType.charAt(0)}${transactionType.slice(1).toLowerCase()} submitted successfully.`
      )
    } catch (err) {
      setFormError(err.message || 'Transaction could not be completed.')
    } finally {
      setSaving(false)
    }
  }

  const normalizedSearch = searchTerm.trim().toLowerCase()

  const visibleTransactions = [...transactions]
    .filter((transaction) => {
      const type = String(
        getField(transaction, 'transactionType', 'transaction_type') || ''
      ).toUpperCase()
      const status = String(getField(transaction, 'status', 'outcome') || '').toUpperCase()
      const transactionId = String(
        getField(transaction, 'transactionId', 'transaction_id') ?? ''
      ).toLowerCase()
      const fromId = getField(transaction, 'fromAccountId', 'from_account_id')
      const toId = getField(transaction, 'toAccountId', 'to_account_id')
      const linkedAccountIds = [fromId, toId].filter((value) => value != null)
      const linkedAccountNumbers = linkedAccountIds
        .map((id) => {
          const account = accounts.find(
            (item) =>
              String(getField(item, 'accountId', 'account_id')) === String(id)
          )
          return String(
            getField(account, 'accountNumber', 'account_number') ?? ''
          ).toLowerCase()
        })

      const matchesSearch =
        !normalizedSearch ||
        (searchMode === 'TRANSACTION_ID'
          ? transactionId === normalizedSearch
          : linkedAccountNumbers.some((number) =>
              number.includes(normalizedSearch)
            ))

      return (
        (filterType === 'ALL' || type === filterType) &&
        (filterStatus === 'ALL' || status === filterStatus) &&
        matchesSearch
      )
    })
    .sort((a, b) => {
      const dateA = new Date(
        getField(a, 'createdAt', 'created_at') || 0
      ).getTime()
      const dateB = new Date(
        getField(b, 'createdAt', 'created_at') || 0
      ).getTime()
      return dateB - dateA
    })

  const successfulTransactions = transactions.filter(
    (transaction) =>
      String(getField(transaction, 'status', 'outcome') || '').toUpperCase() === 'SUCCESS'
  )

  function transactionSummary(type) {
    const matching = successfulTransactions.filter(
      (transaction) =>
        String(
          getField(transaction, 'transactionType', 'transaction_type') || ''
        ).toUpperCase() === type
    )
    const totalAmount = matching.reduce(
      (sum, transaction) =>
        sum + Number(getField(transaction, 'amount') || 0),
      0
    )
    return { count: matching.length, totalAmount }
  }

  const depositSummary = transactionSummary('DEPOSIT')
  const withdrawalSummary = transactionSummary('WITHDRAWAL')
  const transferSummary = transactionSummary('TRANSFER')


  return (
    <section className="page-placeholder">
      <div className="welcome-section">
        <div>
          <h2>Transaction Management</h2>
          <p>Deposit, withdraw, and transfer funds between accounts</p>
        </div>
        <span className="date-label">
          Total Transactions: {transactions.length}
        </span>
      </div>

      <div className="transaction-summary-grid">
        <div className="summary-card">
          <span>Total Deposits</span>
          <strong>{depositSummary.count}</strong>
          <p>{formatAmount(depositSummary.totalAmount)} successful</p>
        </div>
        <div className="summary-card">
          <span>Total Withdrawals</span>
          <strong>{withdrawalSummary.count}</strong>
          <p>{formatAmount(withdrawalSummary.totalAmount)} successful</p>
        </div>
        <div className="summary-card">
          <span>Total Transfers</span>
          <strong>{transferSummary.count}</strong>
          <p>{formatAmount(transferSummary.totalAmount)} successful</p>
        </div>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>New Transaction</h3>
            <p>Submit a transaction to the banking system</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="customer-form">
          <div className="form-group">
            <label htmlFor="transaction-type">Transaction Type</label>
            <select
              id="transaction-type"
              value={transactionType}
              onChange={(event) => {
                setTransactionType(event.target.value)
                setFormError('')
                setSuccessMessage('')
              }}
            >
              <option value="DEPOSIT">Deposit</option>
              <option value="WITHDRAW">Withdraw</option>
              <option value="TRANSFER">Transfer</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="transaction-account">
              {transactionType === 'TRANSFER'
                ? 'Source Account'
                : 'Select Account'}
            </label>
            <select
              id="transaction-account"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              required
            >
              <option value="">Choose an account</option>
              {accounts.map((account, index) => {
                const id = getField(account, 'accountId', 'account_id')
                return (
                  <option key={id ?? index} value={id ?? ''}>
                    {getAccountLabel(id)}
                  </option>
                )
              })}
            </select>
          </div>

          {transactionType === 'TRANSFER' && (
            <div className="form-group">
              <label htmlFor="transaction-destination">
                Destination Account
              </label>
              <select
                id="transaction-destination"
                value={toAccountId}
                onChange={(event) => setToAccountId(event.target.value)}
                required
              >
                <option value="">Choose destination account</option>
                {accounts
                  .filter(
                    (account) =>
                      String(getField(account, 'accountId', 'account_id')) !==
                      String(accountId)
                  )
                  .map((account, index) => {
                    const id = getField(account, 'accountId', 'account_id')
                    return (
                      <option key={id ?? index} value={id ?? ''}>
                        {getAccountLabel(id)}
                      </option>
                    )
                  })}
              </select>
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
              maxLength={250}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Enter transaction description"
            />
          </div>

          {formError && <p className="form-error">{formError}</p>}
          {successMessage && (
            <p className="success-message">{successMessage}</p>
          )}

          <button
            type="submit"
            className="view-button"
            disabled={saving || accounts.length === 0}
          >
            {saving
              ? 'Processing...'
              : transactionType === 'DEPOSIT'
                ? 'Submit Deposit'
                : transactionType === 'WITHDRAW'
                  ? 'Submit Withdrawal'
                  : 'Submit Transfer'}
          </button>

          {accounts.length === 0 && (
            <p className="form-error">
              Create an account before submitting a transaction.
            </p>
          )}
        </form>
      </div>

      <div className="panel" style={{ marginTop: '22px' }}>
        <div className="panel-heading">
          <div>
            <h3>Transaction History</h3>
            <p>Recent records from the main banking database</p>
          </div>
          <span className="date-label">
            Showing: {visibleTransactions.length}
          </span>
        </div>

        <div className="transaction-search-controls">
          <div className="form-group">
            <label htmlFor="transaction-search-mode">Search By</label>
            <select
              id="transaction-search-mode"
              value={searchMode}
              onChange={(event) => {
                setSearchMode(event.target.value)
                setSearchTerm('')
              }}
            >
              <option value="TRANSACTION_ID">Transaction ID (Exact)</option>
              <option value="ACCOUNT_NUMBER">Account Number (Partial)</option>
            </select>
          </div>

          <div className="form-group transaction-search">
            <label htmlFor="transaction-search">
              {searchMode === 'TRANSACTION_ID'
                ? 'Transaction ID'
                : 'Account Number'}
            </label>
            <input
              id="transaction-search"
              type="search"
              inputMode={searchMode === 'TRANSACTION_ID' ? 'numeric' : 'numeric'}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value.trimStart())}
              placeholder={
                searchMode === 'TRANSACTION_ID'
                  ? 'Enter exact transaction ID'
                  : 'Enter all or part of an account number'
              }
            />
          </div>
        </div>

        <div className="transaction-filters">
          <div className="form-group">
            <label htmlFor="filter-transaction-type">Filter by Type</label>
            <select
              id="filter-transaction-type"
              value={filterType}
              onChange={(event) => setFilterType(event.target.value)}
            >
              <option value="ALL">All Types</option>
              <option value="DEPOSIT">Deposit</option>
              <option value="WITHDRAWAL">Withdraw</option>
              <option value="TRANSFER">Transfer</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="filter-transaction-status">Filter by Status</label>
            <select
              id="filter-transaction-status"
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILED">Failed</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p>Loading transactions...</p>
        ) : visibleTransactions.length === 0 ? (
          <p>No transactions match the selected filters.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Account(s)</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {visibleTransactions.map((transaction, index) => {
                  const id = getField(
                    transaction,
                    'transactionId',
                    'transaction_id'
                  )
                  const status = String(
                    getField(transaction, 'status', 'outcome') || 'UNKNOWN'
                  ).toUpperCase()
                  const type = getField(
                    transaction,
                    'transactionType',
                    'transaction_type'
                  )
                  const createdAt = getField(
                    transaction,
                    'createdAt',
                    'created_at'
                  )

                  return (
                    <tr key={id ?? index}>
                      <td className="transaction-id">{id ?? '—'}</td>
                      <td>{getTransactionAccountLabel(transaction)}</td>
                      <td>
                        {type && type !== 'UNKNOWN'
                          ? type
                          : getField(transaction, 'description') || '—'}
                      </td>
                      <td className="amount">
                        {getField(transaction, 'amount') != null
                          ? formatAmount(getField(transaction, 'amount'))
                          : '—'}
                      </td>
                      <td>
                        <span
                          className={`status ${
                            status === 'SUCCESS' ? 'success' : 'failed'
                          }`}
                          style={
                            status === 'REJECTED'
                              ? { backgroundColor: '#fff0d6', color: '#9a6700' }
                              : undefined
                          }
                        >
                          {status}
                        </span>
                      </td>
                      <td>
                        {createdAt
                          ? new Date(createdAt).toLocaleString('en-IN')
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
    </section>
  )
}


// Banking reports: account activity plus the existing load-test report.
function ReportsPage({ accounts, customers, transactions }) {
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const accountActivity = new Map()

  accounts.forEach((account) => {
    const accountId = getField(account, 'accountId', 'account_id')
    if (accountId == null) return

    accountActivity.set(String(accountId), {
      accountId,
      accountNumber: getField(account, 'accountNumber', 'account_number') || '—',
      customerId: getField(account, 'customerId', 'customer_id'),
      transactionCount: 0,
      totalAmount: 0,
    })
  })

  transactions.forEach((transaction) => {
    const status = String(
      getField(transaction, 'status', 'outcome') || ''
    ).toUpperCase()

    // Account transaction volume counts completed transactions only.
    if (status !== 'SUCCESS') return

    const involvedIds = [
      getField(transaction, 'fromAccountId', 'from_account_id'),
      getField(transaction, 'toAccountId', 'to_account_id'),
      getField(transaction, 'accountId', 'account_id'),
    ]
      .filter((id) => id != null)
      .map(String)

    // Count a transaction once per participating account.
    const uniqueIds = [...new Set(involvedIds)]
    const amount = Number(getField(transaction, 'amount') || 0)

    uniqueIds.forEach((id) => {
      const activity = accountActivity.get(id)
      if (!activity) return
      activity.transactionCount += 1
      if (Number.isFinite(amount)) activity.totalAmount += amount
    })
  })

  const customerMap = new Map(
    customers.map((customer) => [
      String(getField(customer, 'customerId', 'customer_id')),
      getField(customer, 'fullName', 'full_name') || 'Unknown customer',
    ])
  )

  const topAccounts = [...accountActivity.values()]
    .filter((account) => account.transactionCount > 0)
    .sort((a, b) =>
      b.transactionCount - a.transactionCount ||
      b.totalAmount - a.totalAmount
    )
    .slice(0, 10)



  // Group technical failures by their stored reason. REJECTED business
  // validations are deliberately excluded from this report.
  const failedReasonMap = new Map()

  transactions.forEach((transaction) => {
    const status = String(
      getField(transaction, 'status', 'outcome') || ''
    ).toUpperCase()
    if (status !== 'FAILED') return

    const reason = String(
      getField(transaction, 'description', 'errorMessage', 'error_message') ||
      'Unspecified technical failure'
    ).trim()
    const timestamp = getField(
      transaction,
      'createdAt',
      'created_at',
      'attemptedAt',
      'attempted_at'
    )

    const existing = failedReasonMap.get(reason) || {
      reason,
      count: 0,
      latestOccurrence: null,
      latestTime: 0,
    }
    existing.count += 1

    const parsedTime = timestamp ? new Date(timestamp).getTime() : 0
    if (parsedTime > existing.latestTime) {
      existing.latestTime = parsedTime
      existing.latestOccurrence = timestamp
    }
    failedReasonMap.set(reason, existing)
  })

  const failedReasonGroups = [...failedReasonMap.values()].sort(
    (a, b) => b.count - a.count || a.reason.localeCompare(b.reason)
  )
  const totalFailedAttempts = failedReasonGroups.reduce(
    (total, group) => total + group.count,
    0
  )

  // Daily transaction totals are calculated from completed transactions only.
  // Each row represents one calendar day and transaction type.
  const dailyTypeMap = new Map()

  transactions.forEach((transaction) => {
    const status = String(
      getField(transaction, 'status', 'outcome') || ''
    ).toUpperCase()
    if (status !== 'SUCCESS') return

    const type = String(
      getField(transaction, 'transactionType', 'transaction_type') || 'UNKNOWN'
    ).toUpperCase()
    const timestamp = getField(transaction, 'createdAt', 'created_at')
    if (!timestamp) return

    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) return

    const dayKey = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-')
    const key = `${dayKey}|${type}`
    const existing = dailyTypeMap.get(key) || {
      dayKey,
      type,
      count: 0,
      totalAmount: 0,
    }

    existing.count += 1
    existing.totalAmount += Number(getField(transaction, 'amount') || 0)
    dailyTypeMap.set(key, existing)
  })

  const dailyTransactionGroups = [...dailyTypeMap.values()].sort(
    (a, b) => b.dayKey.localeCompare(a.dayKey) || a.type.localeCompare(b.type)
  )

  function formatReportDate(value) {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('en-IN')
  }

  function formatReportAmount(value) {
    return `₹${Number(value || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  return (
    <section className="page-placeholder">
      <div className="welcome-section">
        <div>
          <h2>Banking Reports</h2>
          <p>Account activity and system performance</p>
        </div>
        <span className="date-label">Live database data</span>
      </div>

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>Top 10 Accounts by Transaction Volume</h3>
            <p>
              Ranked by number of successful transactions. A transfer is
              counted for both participating accounts.
            </p>
          </div>
          <span className="date-label">{topAccounts.length} accounts</span>
        </div>

        {topAccounts.length === 0 ? (
          <p>No successful account transactions are available yet.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Account ID</th>
                  <th>Account Number</th>
                  <th>Customer</th>
                  <th>Transaction Count</th>
                  <th>Total Transaction Amount</th>
                </tr>
              </thead>
              <tbody>
                {topAccounts.map((account, index) => (
                  <tr key={account.accountId}>
                    <td>{index + 1}</td>
                    <td>{account.accountId}</td>
                    <td>{account.accountNumber}</td>
                    <td>
                      {customerMap.get(String(account.customerId)) || 'Unknown customer'}
                    </td>
                    <td>{account.transactionCount.toLocaleString('en-IN')}</td>
                    <td className="amount">
                      {formatReportAmount(account.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="panel-subtitle" style={{ marginTop: '14px' }}>
          Failed and rejected attempts are excluded from this report. Amounts
          represent the sum of successful transaction amounts involving each
          account; transfers contribute to both accounts.
        </p>
      </div>

      <div className="panel" style={{ marginTop: '22px' }}>
        <div className="panel-heading">
          <div>
            <h3>Failed Transactions Grouped by Reason</h3>
            <p>Technical failures grouped by the recorded error message. Rejected validation attempts are excluded.</p>
          </div>
          <span className="date-label">{totalFailedAttempts} failed attempts</span>
        </div>

        {failedReasonGroups.length === 0 ? (
          <p>No failed transaction records are available.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Failure Reason</th>
                  <th>Occurrences</th>
                  <th>Latest Occurrence</th>
                </tr>
              </thead>
              <tbody>
                {failedReasonGroups.map((group) => (
                  <tr key={group.reason}>
                    <td>{group.reason}</td>
                    <td>{group.count.toLocaleString('en-IN')}</td>
                    <td>{formatReportDate(group.latestOccurrence)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="panel-subtitle" style={{ marginTop: '14px' }}>
          Test-only simulated technical failures, when present, are identified in their reason text. Business-rule rejections are not counted as failures.
        </p>
      </div>

      <div className="panel" style={{ marginTop: '22px' }}>
        <div className="panel-heading">
          <div>
            <h3>Daily Transaction Amount by Type</h3>
            <p>Successful transaction totals grouped by calendar day and transaction type.</p>
          </div>
          <span className="date-label">{dailyTransactionGroups.length} daily groups</span>
        </div>

        {dailyTransactionGroups.length === 0 ? (
          <p>No successful transactions are available for this report yet.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Transaction Type</th>
                  <th>Transaction Count</th>
                  <th>Total Amount</th>
                </tr>
              </thead>
              <tbody>
                {dailyTransactionGroups.map((group) => (
                  <tr key={`${group.dayKey}-${group.type}`}>
                    <td>{new Date(`${group.dayKey}T00:00:00`).toLocaleDateString('en-IN')}</td>
                    <td>{group.type}</td>
                    <td>{group.count.toLocaleString('en-IN')}</td>
                    <td className="amount">{formatReportAmount(group.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="panel-subtitle" style={{ marginTop: '14px' }}>
          Failed and rejected attempts are excluded. Each successful transfer is counted once as a TRANSFER transaction.
        </p>
      </div>

      <div className="panel" style={{ marginTop: '22px' }}>
        <div className="panel-heading">
          <div>
            <h3>Complete Transaction History for a Customer</h3>
            <p>Select a customer to view transactions involving any of their accounts.</p>
          </div>
        </div>

        {customers.length === 0 ? (
          <p>No customer records are available.</p>
        ) : (
          <>
            <div style={{ marginBottom: '18px' }}>
              <label htmlFor="history-customer" style={{ display: 'block', fontWeight: 600, marginBottom: '8px' }}>
                Select Customer
              </label>
              <select
                id="history-customer"
                value={selectedCustomerId || String(getField(customers[0], 'customerId', 'customer_id') ?? '')}
                onChange={(event) => setSelectedCustomerId(event.target.value)}
                style={{ width: '100%', maxWidth: '520px', padding: '11px 12px', border: '1px solid #ded8ed', borderRadius: '8px', background: 'white', color: 'inherit' }}
              >
                {customers.map((customer) => {
                  const id = getField(customer, 'customerId', 'customer_id')
                  const name = getField(customer, 'fullName', 'full_name') || `Customer ${id}`
                  return (
                    <option key={id} value={String(id)}>
                      {name} (ID: {id})
                    </option>
                  )
                })}
              </select>
            </div>

            {(() => {
              const effectiveCustomerId = selectedCustomerId || String(getField(customers[0], 'customerId', 'customer_id') ?? '')
              const customerAccounts = accounts.filter((account) =>
                String(getField(account, 'customerId', 'customer_id')) === effectiveCustomerId
              )
              const customerAccountIds = new Set(
                customerAccounts
                  .map((account) => String(getField(account, 'accountId', 'account_id')))
              )
              const accountNumbers = new Map(
                customerAccounts.map((account) => [
                  String(getField(account, 'accountId', 'account_id')),
                  getField(account, 'accountNumber', 'account_number') || '—',
                ])
              )
              const customerHistory = transactions
                .filter((transaction) => {
                  const involved = [
                    getField(transaction, 'fromAccountId', 'from_account_id'),
                    getField(transaction, 'toAccountId', 'to_account_id'),
                    getField(transaction, 'accountId', 'account_id'),
                  ].filter((id) => id != null).map(String)
                  return involved.some((id) => customerAccountIds.has(id))
                })
                .sort((a, b) => {
                  const aTime = new Date(getField(a, 'createdAt', 'created_at', 'attemptedAt', 'attempted_at') || 0).getTime()
                  const bTime = new Date(getField(b, 'createdAt', 'created_at', 'attemptedAt', 'attempted_at') || 0).getTime()
                  return bTime - aTime
                })

              return (
                <>
                  <div className="panel-subtitle" style={{ marginBottom: '12px' }}>
                    {customerAccounts.length} account(s) · {customerHistory.length} matching transaction record(s)
                  </div>
                  {customerAccounts.length === 0 ? (
                    <p>This customer has no accounts yet.</p>
                  ) : customerHistory.length === 0 ? (
                    <p>No transactions are recorded for this customer's accounts.</p>
                  ) : (
                    <div className="table-wrapper">
                      <table>
                        <thead>
                          <tr>
                            <th>Transaction ID</th>
                            <th>Account(s)</th>
                            <th>Type / Reason</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {customerHistory.map((transaction, index) => {
                            const fromId = getField(transaction, 'fromAccountId', 'from_account_id')
                            const toId = getField(transaction, 'toAccountId', 'to_account_id')
                            const accountId = getField(transaction, 'accountId', 'account_id')
                            const accountLabels = [...new Set([fromId, toId, accountId].filter((id) => id != null).map((id) => `${accountNumbers.get(String(id)) || 'Account'} (ID: ${id})`))]
                            const status = String(getField(transaction, 'status', 'outcome') || 'UNKNOWN').toUpperCase()
                            const transactionType = getField(transaction, 'transactionType', 'transaction_type')
                            const reason = getField(transaction, 'description', 'errorMessage', 'error_message')
                            const timestamp = getField(transaction, 'createdAt', 'created_at', 'attemptedAt', 'attempted_at')
                            const transactionId = getField(transaction, 'transactionId', 'transaction_id')
                            const amount = getField(transaction, 'amount')
                            return (
                              <tr key={transactionId ?? transaction.historySourceId ?? `${status}-${timestamp}-${index}`}>
                                <td>{transactionId ?? '—'}</td>
                                <td>{accountLabels.join(' → ') || '—'}</td>
                                <td>{transactionType || reason || '—'}</td>
                                <td className="amount">{amount == null ? '—' : formatReportAmount(amount)}</td>
                                <td>
                                  <span className={`status ${status.toLowerCase() === 'success' ? 'success' : status.toLowerCase() === 'rejected' ? 'rejected' : 'failed'}`}>
                                    {status}
                                  </span>
                                </td>
                                <td>{formatReportDate(timestamp)}</td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="panel-subtitle" style={{ marginTop: '14px' }}>
                    History is matched using account IDs. Failed or rejected attempts that were saved without an account ID cannot be assigned to a specific customer and are therefore not shown here.
                  </p>
                </>
              )
            })()}
          </>
        )}
      </div>

      <PerformanceReport />
    </section>
  )
}

// Performance report loaded from the separate performance database.
function PerformanceReport() {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadPerformanceResults() {
      setLoading(true)
      setError('')

      try {
        const response = await apiFetch('/api/performance/results')

        if (!response.ok) {
          throw new Error('Could not load performance results.')
        }

        const data = await response.json()

        if (!Array.isArray(data)) {
          throw new Error('Invalid performance results received from API.')
        }

        setResults(data)
      } catch (err) {
        setError(
          err.message || 'Unable to connect to the performance API.'
        )
      } finally {
        setLoading(false)
      }
    }

    loadPerformanceResults()
  }, [])

  const totalTransactions = results.reduce(
    (total, item) =>
      total + Number(item.total_transactions || 0),
    0
  )

  const totalSuccessful = results.reduce(
    (total, item) =>
      total + Number(item.success_count || 0),
    0
  )

  const totalFailed = results.reduce(
    (total, item) =>
      total + Number(item.failed_count || 0),
    0
  )

  const bestResult = results.reduce(
    (best, item) =>
      Number(item.throughput_tps || 0) >
      Number(best?.throughput_tps || 0)
        ? item
        : best,
    null
  )

  // Used to scale every throughput bar against the best recorded TPS.
  const maxTPS = Math.max(
    ...results.map((item) => Number(item.throughput_tps || 0)),
    1
  )

  function formatNumber(value, decimals = 0) {
    const number = Number(value)

    if (!Number.isFinite(number)) return '—'

    return number.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  }

  if (loading) {
    return (
      <section className="panel page-placeholder">
        <h2>Performance Report</h2>
        <p>Loading benchmark results from the performance database...</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="panel page-placeholder">
        <h2>Performance Report</h2>
        <p>{error}</p>

        <button
          className="view-button"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    )
  }

  if (results.length === 0) {
    return (
      <section className="panel page-placeholder">
        <h2>Performance Report</h2>
        <p>No benchmark results are currently available.</p>
      </section>
    )
  }

  return (
    <section className="page-placeholder">
      <div className="welcome-section">
        <div>
          <h2>Performance Report</h2>
          <p>Banking system load testing results</p>
        </div>

        <span className="date-label">Benchmark Results</span>
      </div>

      <div className="stats-grid">
        <StatCard
          icon="⇄"
          title="Total Transactions"
          value={formatNumber(totalTransactions)}
          note="Across all benchmark runs"
        />

        <StatCard
          icon="✓"
          title="Successful"
          value={formatNumber(totalSuccessful)}
          note={`${formatNumber(totalFailed)} failed transactions`}
        />

        <StatCard
          icon="⚡"
          title="Best TPS"
          value={formatNumber(bestResult?.throughput_tps, 2)}
          note={`With ${bestResult?.worker_count ?? '—'} workers`}
        />

        <StatCard
          icon="♙"
          title="Worker Configurations"
          value={results.length}
          note="Recorded benchmark runs"
        />
      </div>

      <div className="panel" style={{ marginTop: '25px' }}>
        <div className="panel-heading">
          <div>
            <h3>Worker Performance Comparison</h3>
            <p>Results loaded from the performance database</p>
          </div>
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Workers</th>
                <th>Transactions</th>
                <th>Successful</th>
                <th>Failed</th>
                <th>Time (seconds)</th>
                <th>TPS</th>
              </tr>
            </thead>

            <tbody>
              {results.map((item) => (
                <tr
                  key={`${item.benchmark_name}-${item.worker_count}`}
                >
                  <td>{item.worker_count}</td>
                  <td>{formatNumber(item.total_transactions)}</td>
                  <td>{formatNumber(item.success_count)}</td>

                  <td>
                    <span
                      className={`status ${
                        Number(item.failed_count) === 0
                          ? 'success'
                          : 'failed'
                      }`}
                    >
                      {formatNumber(item.failed_count)}
                    </span>
                  </td>

                  <td>
                    {formatNumber(item.duration_seconds, 3)}
                  </td>

                  <td className="amount">
                    {formatNumber(item.throughput_tps, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel" style={{ marginTop: '20px' }}>
        <div className="panel-heading">
          <div>
            <h3>Throughput Analysis</h3>
            <p>Transactions processed per second by worker count</p>
          </div>
        </div>

        <div style={{ display: 'grid', gap: '22px', padding: '15px 0' }}>
          {results
            .slice()
            .sort(
              (a, b) => Number(a.worker_count) - Number(b.worker_count)
            )
            .map((item) => {
              const tps = Number(item.throughput_tps || 0)
              const width = Math.max(0, Math.min(100, (tps / maxTPS) * 100))

              return (
                <div key={`${item.benchmark_name}-${item.worker_count}-chart`}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '8px',
                    }}
                  >
                    <strong>{item.worker_count} Workers</strong>
                    <strong>{formatNumber(tps, 2)} TPS</strong>
                  </div>

                  <div
                    role="progressbar"
                    aria-label={`${item.worker_count} workers throughput`}
                    aria-valuemin={0}
                    aria-valuemax={maxTPS}
                    aria-valuenow={tps}
                    style={{
                      height: '13px',
                      background: '#e8edf5',
                      borderRadius: '20px',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${width}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #4776e6, #6c5ce7)',
                        borderRadius: '20px',
                        transition: 'width 0.5s ease',
                      }}
                    />
                  </div>
                </div>
              )
            })}
        </div>
      </div>

      <div className="panel" style={{ marginTop: '20px' }}>
        <h3>Performance Analysis</h3>

        <p>
          {bestResult
            ? `${formatNumber(
                bestResult.throughput_tps,
                2
              )} transactions per second was the highest recorded throughput, achieved with ${bestResult.worker_count} workers.`
            : 'No benchmark analysis is available.'}
        </p>

        <p>
          Compare the results across worker configurations to observe
          how increasing concurrency affects throughput.
        </p>

        <p>
          These figures are saved benchmark results from the separate
          performance database, not live banking transaction counts.
        </p>
      </div>
    </section>
  )
}

export default AdminDashboard