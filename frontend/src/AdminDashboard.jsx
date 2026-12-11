import { useCallback, useEffect, useState } from 'react'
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

// Reusable client-side pagination for customer and account records.
function TablePagination({ page, pageSize, totalItems, onPageChange, itemLabel }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const currentPage = Math.min(page, totalPages - 1)
  const start = totalItems === 0 ? 0 : currentPage * pageSize + 1
  const end = Math.min((currentPage + 1) * pageSize, totalItems)

  return (
    <div className="table-pagination" style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: '12px', flexWrap: 'wrap', padding: '16px 4px 4px',
    }}>
      <span style={{ color: '#77758a', fontSize: '13px' }}>
        Showing {start}-{end} of {totalItems} {itemLabel}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button type="button" className="view-button"
          disabled={currentPage === 0}
          onClick={() => onPageChange(currentPage - 1)}>
          Previous
        </button>
        <span style={{ color: '#55516f', fontSize: '13px', minWidth: '76px', textAlign: 'center' }}>
          Page {currentPage + 1} of {totalPages}
        </span>
        <button type="button" className="view-button"
          disabled={currentPage >= totalPages - 1}
          onClick={() => onPageChange(currentPage + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}

function AdminDashboard({ user, onLogout }) {
  const [activePage, setActivePage] = useState('Dashboard')

  const [customers, setCustomers] = useState([])
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [transactionPage, setTransactionPage] = useState(0)
  const [transactionPageSize, setTransactionPageSize] = useState(10)
  const [transactionPageData, setTransactionPageData] = useState({
    content: [], page: 0, size: 10, totalElements: 0, totalPages: 0,
    first: true, last: true,
  })
  const [transactionPageLoading, setTransactionPageLoading] = useState(false)
  const [transactionPageError, setTransactionPageError] = useState('')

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
    { name: 'Performance Metrics', icon: '⚡' },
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

  // Load only the requested transaction page from the paginated admin API.
  const loadTransactionPage = useCallback(async () => {
    setTransactionPageLoading(true)
    setTransactionPageError('')

    try {
      const response = await apiFetch(
        `/api/transactions/paged?page=${transactionPage}&size=${transactionPageSize}`
      )

      const responseText = await response.text()
      let result = {}
      try {
        result = responseText ? JSON.parse(responseText) : {}
      } catch {
        result = { message: responseText }
      }

      if (!response.ok) {
        throw new Error(
          result.message || result.error || 'Could not load transactions.'
        )
      }

      setTransactionPageData({
        content: Array.isArray(result.content) ? result.content : [],
        page: Number(result.page ?? transactionPage),
        size: Number(result.size ?? transactionPageSize),
        totalElements: Number(result.totalElements ?? 0),
        totalPages: Number(result.totalPages ?? 0),
        first: Boolean(result.first),
        last: Boolean(result.last),
      })
    } catch (err) {
      setTransactionPageError(
        err.message || 'Could not load transaction records.'
      )
      setTransactionPageData((current) => ({ ...current, content: [] }))
    } finally {
      setTransactionPageLoading(false)
    }
  }, [transactionPage, transactionPageSize])

  useEffect(() => {
    if (activePage === 'Transactions') {
      loadTransactionPage()
    }
  }, [activePage, loadTransactionPage])

  function handleTransactionPageSizeChange(event) {
    setTransactionPageSize(Number(event.target.value))
    setTransactionPage(0)
  }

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
                  {accounts.slice(0, 10).map((account, index) => {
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

                  <span className="date-label">Read-only transaction overview</span>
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
            data={transactionPageData}
            loading={transactionPageLoading}
            error={transactionPageError}
            page={transactionPage}
            pageSize={transactionPageSize}
            onPageChange={setTransactionPage}
            onPageSizeChange={handleTransactionPageSizeChange}
            onRefresh={loadTransactionPage}
          />

        ) : activePage === 'Reports' ? (
          <ReportsPage
            accounts={accounts}
            customers={customers}
            transactions={transactions}
          />

        ) : activePage === 'Performance Metrics' ? (
          <PerformanceReport />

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

// Admin transaction list backed by the server-side pagination endpoint.
function TransactionsPage({
  data,
  loading,
  error,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  onRefresh,
}) {
  const rows = Array.isArray(data?.content) ? data.content : []
  const totalElements = Number(data?.totalElements || 0)
  const totalPages = Number(data?.totalPages || 0)
  const first = Boolean(data?.first)
  const last = Boolean(data?.last)

  function valueOf(transaction, ...keys) {
    return getField(transaction, ...keys)
  }

  function formatDate(value) {
    if (!value) return '—'
    const date = new Date(value)
    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleString('en-IN', {
          day: '2-digit', month: 'short', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        })
  }

  function formatMoney(value) {
    const amount = Number(value)
    if (!Number.isFinite(amount)) return '—'
    return `₹${amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
  }

  return (
    <section className="transactions-page">
      <div className="transactions-page-intro">
        <div>
          <h2>Transaction Management</h2>
          <p>Browse transaction records using server-side pagination.</p>
        </div>
        <button
          type="button"
          className="view-button"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : '↻ Refresh'}
        </button>
      </div>

      <div className="transaction-summary-grid">
        <div className="transaction-summary-card">
          <span>Total transactions</span>
          <strong>{totalElements.toLocaleString('en-IN')}</strong>
        </div>
        <div className="transaction-summary-card">
          <span>Current page</span>
          <strong>{totalPages === 0 ? '0' : `${page + 1} / ${totalPages}`}</strong>
        </div>
        <div className="transaction-summary-card">
          <span>Rows per page</span>
          <strong>{pageSize}</strong>
        </div>
      </div>

      <div className="panel transactions-table-panel">
        <div className="panel-heading transactions-toolbar">
          <div>
            <h3>All Transactions</h3>
            <p>
              {loading
                ? 'Loading transaction records...'
                : `Showing ${rows.length} of ${totalElements.toLocaleString('en-IN')} records`}
            </p>
          </div>
          <label className="page-size-control">
            <span>Rows per page</span>
            <select value={pageSize} onChange={onPageSizeChange} disabled={loading}>
              <option value="10">10</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </select>
          </label>
        </div>

        {error && <div className="transaction-page-error" role="alert">{error}</div>}

        <div className="table-wrapper">
          <table className="transactions-data-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>From Account</th>
                <th>To Account</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Date &amp; Time</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan="7" className="transactions-empty">Loading transactions...</td></tr>
              )}
              {!loading && !error && rows.length === 0 && (
                <tr><td colSpan="7" className="transactions-empty">No transactions found.</td></tr>
              )}
              {!loading && rows.map((transaction, index) => {
                const id = valueOf(transaction, 'transactionId', 'transaction_id')
                const status = String(valueOf(transaction, 'status', 'outcome') || 'UNKNOWN').toUpperCase()
                const statusClass = status === 'SUCCESS' ? 'success' :
                  (status === 'FAILED' || status === 'REJECTED') ? 'failed' : 'pending'
                return (
                  <tr key={id ?? `${page}-${index}`}>
                    <td className="transaction-id">{id ?? '—'}</td>
                    <td>{valueOf(transaction, 'fromAccountId', 'from_account_id') ?? '—'}</td>
                    <td>{valueOf(transaction, 'toAccountId', 'to_account_id') ?? '—'}</td>
                    <td>{String(valueOf(transaction, 'transactionType', 'transaction_type') || '—').replaceAll('_', ' ')}</td>
                    <td className="amount">{formatMoney(valueOf(transaction, 'amount'))}</td>
                    <td><span className={`status ${statusClass}`}>{status}</span></td>
                    <td>{formatDate(valueOf(transaction, 'createdAt', 'created_at'))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="transaction-pagination">
          <span className="pagination-caption">
            {totalElements === 0
              ? 'No records to display'
              : `Page ${page + 1} of ${totalPages} · ${totalElements.toLocaleString('en-IN')} total records`}
          </span>
          <div className="pagination-actions">
            <button
              type="button"
              className="pagination-button"
              onClick={() => onPageChange(Math.max(0, page - 1))}
              disabled={loading || first || page <= 0}
            >
              ← Previous
            </button>
            <span className="pagination-current">{totalPages === 0 ? 0 : page + 1}</span>
            <button
              type="button"
              className="pagination-button primary"
              onClick={() => onPageChange(page + 1)}
              disabled={loading || last || page + 1 >= totalPages}
            >
              Next →
            </button>
          </div>
        </div>
      </div>
    </section>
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
  const [customerPage, setCustomerPage] = useState(0)
  const customerPageSize = 10
  const customerPageCount = Math.max(1, Math.ceil(customers.length / customerPageSize))
  const safeCustomerPage = Math.min(customerPage, customerPageCount - 1)
  const paginatedCustomers = customers.slice(
    safeCustomerPage * customerPageSize,
    (safeCustomerPage + 1) * customerPageSize
  )
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')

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
    const trimmedUsername = username.trim()

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !trimmedUsername || !password) {
      setFormError('Please fill in all fields.')
      return
    }

    if (trimmedUsername.length < 4 || trimmedUsername.length > 80) {
      setFormError('Username must contain 4 to 80 characters.')
      return
    }

    if (!/^[A-Za-z0-9._-]+$/.test(trimmedUsername)) {
      setFormError('Username can contain letters, numbers, dots, underscores and hyphens only.')
      return
    }

    if (password.length < 12 || password.length > 72) {
      setFormError('Initial password must contain 12 to 72 characters.')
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
        username: trimmedUsername,
        password,
      })

      setFullName('')
      setEmail('')
      setPhone('')
      setUsername('')
      setPassword('')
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

            <div className="form-group">
              <label htmlFor="customer-username">Username</label>
              <input
                id="customer-username"
                type="text"
                placeholder="Create customer username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                minLength={4}
                maxLength={80}
                autoComplete="off"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="customer-password">Initial Password</label>
              <input
                id="customer-password"
                type="password"
                placeholder="Create initial password (12–72 characters)"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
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
          <>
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
                {paginatedCustomers.map((customer, index) => (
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
          <TablePagination
            page={safeCustomerPage}
            pageSize={customerPageSize}
            totalItems={customers.length}
            itemLabel="customers"
            onPageChange={setCustomerPage}
          />
          </>
        )}
      </div>
    </section>
  )
}

// Account management page with account creation and account listing.
function AccountsPage({ accounts, customers, loading, onAddAccount }) {
  const [showForm, setShowForm] = useState(false)
  const [accountPage, setAccountPage] = useState(0)
  const accountPageSize = 10
  const accountPageCount = Math.max(1, Math.ceil(accounts.length / accountPageSize))
  const safeAccountPage = Math.min(accountPage, accountPageCount - 1)
  const paginatedAccounts = accounts.slice(
    safeAccountPage * accountPageSize,
    (safeAccountPage + 1) * accountPageSize
  )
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
          <>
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
                {paginatedAccounts.map((account, index) => {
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
          <TablePagination
            page={safeAccountPage}
            pageSize={accountPageSize}
            totalItems={accounts.length}
            itemLabel="accounts"
            onPageChange={setAccountPage}
          />
          </>
        )}
      </div>
    </section>
  )
}

// Banking reports: account activity plus the existing load-test report.
function ReportsPage({ accounts, customers, transactions }) {
  const [selectedReport, setSelectedReport] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [historyPage, setHistoryPage] = useState(0)
  const historyPageSize = 10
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



  // Classify technical failures into meaningful categories while retaining
  // their original messages. REJECTED business validations are excluded.
  function getFailureCategory(reason) {
    const normalized = String(reason || '').toLowerCase()
    const isTestOnly = normalized.includes('test only')
    let category = 'Other technical failure'

    if (normalized.includes('connection')) {
      category = 'Database connection failure'
    } else if (normalized.includes('constraint')) {
      category = 'Database constraint failure'
    } else if (normalized.includes('timeout') || normalized.includes('timed out')) {
      category = 'Database timeout'
    } else if (normalized.includes('database') && normalized.includes('processing')) {
      category = 'Database processing failure'
    } else if (normalized.includes('transaction') && normalized.includes('processing')) {
      category = 'Transaction processing error'
    } else if (normalized.includes('unexpected') || normalized.includes('system error')) {
      category = 'Unexpected system error'
    }

    return isTestOnly ? `Test-only: ${category}` : category
  }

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
    const category = getFailureCategory(reason)
    const timestamp = getField(
      transaction,
      'createdAt',
      'created_at',
      'attemptedAt',
      'attempted_at'
    )

    const existing = failedReasonMap.get(category) || {
      category,
      reasons: new Set(),
      count: 0,
      latestOccurrence: null,
      latestTime: 0,
    }
    existing.reasons.add(reason)
    existing.count += 1

    const parsedTime = timestamp ? new Date(timestamp).getTime() : 0
    if (parsedTime > existing.latestTime) {
      existing.latestTime = parsedTime
      existing.latestOccurrence = timestamp
    }
    failedReasonMap.set(category, existing)
  })

  const failedReasonGroups = [...failedReasonMap.values()]
    .map((group) => ({
      ...group,
      reasons: [...group.reasons].sort((a, b) => a.localeCompare(b)),
    }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))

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

  // Compact overview metrics shown only on the Reports landing page.
  const successfulTransactions = transactions.filter((transaction) =>
    String(getField(transaction, 'status', 'outcome') || '').toUpperCase() === 'SUCCESS'
  )
  const failedTransactions = transactions.filter((transaction) =>
    String(getField(transaction, 'status', 'outcome') || '').toUpperCase() === 'FAILED'
  )
  const successfulAmountTotal = successfulTransactions.reduce(
    (total, transaction) => total + Number(getField(transaction, 'amount') || 0),
    0
  )
  const recentTransactions = [...transactions]
    .sort((a, b) => {
      const aTime = new Date(getField(a, 'createdAt', 'created_at', 'attemptedAt', 'attempted_at') || 0).getTime()
      const bTime = new Date(getField(b, 'createdAt', 'created_at', 'attemptedAt', 'attempted_at') || 0).getTime()
      return bTime - aTime
    })
    .slice(0, 5)

  const dailyOverviewMap = new Map()
  dailyTransactionGroups.forEach((group) => {
    const current = dailyOverviewMap.get(group.dayKey) || { dayKey: group.dayKey, count: 0, amount: 0 }
    current.count += group.count
    current.amount += group.totalAmount
    dailyOverviewMap.set(group.dayKey, current)
  })
  const dailyOverview = [...dailyOverviewMap.values()]
    .sort((a, b) => a.dayKey.localeCompare(b.dayKey))
    .slice(-7)
  const maxDailyCount = Math.max(1, ...dailyOverview.map((day) => day.count))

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
          <h2>{selectedReport ? ({
            'report-top-accounts': 'Top 10 Accounts',
            'report-failed': 'Failed Transactions',
            'report-daily': 'Daily Transactions',
            'report-customer-history': 'Customer History',
          }[selectedReport]) : 'Banking Reports'}</h2>
          <p>{selectedReport ? 'Detailed report view' : 'Choose a report to view its details'}</p>
        </div>
        {selectedReport ? (
          <button type="button" className="view-button" onClick={() => setSelectedReport('')}>
            ← Back to Reports
          </button>
        ) : (
          <span className="date-label">Live database data</span>
        )}
      </div>

      {!selectedReport && <div className="report-card-grid" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: '16px',
        marginBottom: '22px',
      }}>
        {[
          {
            id: 'report-top-accounts',
            title: 'Top 10 Accounts',
            description: 'Accounts ranked by successful transaction volume',
            icon: '🏦',
          },
          {
            id: 'report-failed',
            title: 'Failed Transactions',
            description: 'Technical failures grouped by category',
            icon: '⚠️',
          },
          {
            id: 'report-daily',
            title: 'Daily Transactions',
            description: 'Daily transaction totals by type',
            icon: '📊',
          },
          {
            id: 'report-customer-history',
            title: 'Customer History',
            description: 'Transactions associated with a customer',
            icon: '👤',
          },
        ].map((report) => (
          <button
            type="button"
            key={report.id}
            onClick={() => { setSelectedReport(report.id); setHistoryPage(0) }}
            style={{
              display: 'block',
              width: '100%',
              textAlign: 'left',
              cursor: 'pointer',
              minHeight: '132px',
              padding: '18px',
              background: '#ffffff',
              border: '1px solid #e5e0ed',
              borderRadius: '12px',
              textDecoration: 'none',
              color: '#302b43',
              boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
            }}
          >
            <div style={{ fontSize: '24px', marginBottom: '10px' }}>{report.icon}</div>
            <h3 style={{ margin: '0 0 7px', fontSize: '15px' }}>{report.title}</h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#817a98' }}>{report.description}</p>
          </button>
        ))}
      </div>}

      {!selectedReport && (
        <>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
            gap: '16px',
            marginBottom: '20px',
          }}>
            {[
              { label: 'Total Transactions', value: transactions.length.toLocaleString('en-IN'), note: 'All recorded transaction records', icon: '⇄' },
              { label: 'Successful', value: successfulTransactions.length.toLocaleString('en-IN'), note: 'Completed transactions', icon: '✓' },
              { label: 'Failed', value: failedTransactions.length.toLocaleString('en-IN'), note: 'Technical failures recorded', icon: '⚠' },
              { label: 'Successful Amount', value: formatReportAmount(successfulAmountTotal), note: 'Total successful transaction value', icon: '₹' },
            ].map((metric) => (
              <div key={metric.label} className="panel" style={{ padding: '18px', margin: 0, minHeight: '112px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                  <span style={{ color: '#817a98', fontSize: '13px' }}>{metric.label}</span>
                  <span style={{ display: 'grid', placeItems: 'center', width: '34px', height: '34px', borderRadius: '10px', background: '#f1eef9', color: '#5b5089', fontWeight: 700 }}>{metric.icon}</span>
                </div>
                <div style={{ marginTop: '10px', fontSize: '23px', lineHeight: 1.2, fontWeight: 700, color: '#302b43', overflowWrap: 'anywhere' }}>{metric.value}</div>
                <div style={{ marginTop: '5px', color: '#8a849b', fontSize: '11px' }}>{metric.note}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px', alignItems: 'stretch' }}>
            <div className="panel" style={{ margin: 0 }}>
              <div className="panel-heading">
                <div>
                  <h3>Daily Transaction Activity</h3>
                  <p>Successful transactions over the latest available days</p>
                </div>
                <span className="date-label">{dailyOverview.length} days</span>
              </div>
              {dailyOverview.length === 0 ? (
                <p>No daily transaction activity is available yet.</p>
              ) : (
                <div style={{ display: 'flex', alignItems: 'end', gap: '12px', minHeight: '190px', padding: '14px 4px 2px' }}>
                  {dailyOverview.map((day) => (
                    <div key={day.dayKey} title={`${day.count} successful transactions · ${formatReportAmount(day.amount)}`} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'end', gap: '8px', height: '180px' }}>
                      <strong style={{ fontSize: '11px', color: '#5b5089' }}>{day.count.toLocaleString('en-IN')}</strong>
                      <div style={{ width: 'min(34px, 75%)', height: `${Math.max(5, (day.count / maxDailyCount) * 125)}px`, minHeight: '5px', background: 'linear-gradient(180deg, #9184c5, #5b5089)', borderRadius: '7px 7px 2px 2px' }} />
                      <span style={{ fontSize: '10px', color: '#817a98', whiteSpace: 'nowrap' }}>{new Date(`${day.dayKey}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="panel" style={{ margin: 0 }}>
              <div className="panel-heading">
                <div>
                  <h3>Recent Transactions</h3>
                  <p>Latest five recorded transactions</p>
                </div>
                <span className="date-label">{recentTransactions.length} records</span>
              </div>
              {recentTransactions.length === 0 ? (
                <p>No transaction records are available yet.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr><th>ID</th><th>Type</th><th>Amount</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {recentTransactions.map((transaction, index) => {
                        const status = String(getField(transaction, 'status', 'outcome') || 'UNKNOWN').toUpperCase()
                        return (
                          <tr key={getField(transaction, 'transactionId', 'transaction_id') ?? `${status}-${index}`}>
                            <td>{getField(transaction, 'transactionId', 'transaction_id') ?? '—'}</td>
                            <td>{getField(transaction, 'transactionType', 'transaction_type') || '—'}</td>
                            <td className="amount">{getField(transaction, 'amount') == null ? '—' : formatReportAmount(getField(transaction, 'amount'))}</td>
                            <td><span className={`status ${status.toLowerCase() === 'success' ? 'success' : status.toLowerCase() === 'rejected' ? 'rejected' : 'failed'}`}>{status}</span></td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {selectedReport === 'report-top-accounts' && (
      <div className="panel" id="report-top-accounts">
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
      )}

      {selectedReport === 'report-failed' && (
      <div className="panel" id="report-failed" style={{ marginTop: '22px', scrollMarginTop: '24px' }}>
        <div className="panel-heading">
          <div>
            <h3>Failed Transactions Grouped by Category</h3>
            <p>Technical failures are grouped into distinct categories. Original error messages remain visible for traceability; rejected business validations are excluded.</p>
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
                  <th>Failure Category</th>
                  <th>Recorded Error Message(s)</th>
                  <th>Occurrences</th>
                  <th>Latest Occurrence</th>
                </tr>
              </thead>
              <tbody>
                {failedReasonGroups.map((group) => (
                  <tr key={group.category}>
                    <td>{group.category}</td>
                    <td>
                      <ul style={{ margin: 0, paddingLeft: '18px' }}>
                        {group.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                      </ul>
                    </td>
                    <td>{group.count.toLocaleString('en-IN')}</td>
                    <td>{formatReportDate(group.latestOccurrence)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="panel-subtitle" style={{ marginTop: '14px' }}>
          Test-only records are labelled separately from production technical failures. Each distinct failure category is displayed separately, with the original message retained. Business-rule rejections are not counted as technical failures.
        </p>
      </div>
      )}

      {selectedReport === 'report-daily' && (
      <div className="panel" id="report-daily" style={{ marginTop: '22px', scrollMarginTop: '24px' }}>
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
      )}

      {selectedReport === 'report-customer-history' && (
      <div className="panel" id="report-customer-history" style={{ marginTop: '22px', scrollMarginTop: '24px' }}>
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
                onChange={(event) => { setSelectedCustomerId(event.target.value); setHistoryPage(0) }}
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

              const totalHistoryPages = Math.max(1, Math.ceil(customerHistory.length / historyPageSize))
              const safeHistoryPage = Math.min(historyPage, totalHistoryPages - 1)
              const pagedCustomerHistory = customerHistory.slice(safeHistoryPage * historyPageSize, (safeHistoryPage + 1) * historyPageSize)

              return (
                <>
                  <div className="panel-subtitle" style={{ marginBottom: '12px' }}>
                    {customerAccounts.length} account(s) · {customerHistory.length} matching transaction record(s) · Page {safeHistoryPage + 1} of {totalHistoryPages}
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
                          {pagedCustomerHistory.map((transaction, index) => {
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
                  {customerHistory.length > historyPageSize && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginTop: '14px' }}>
                      <span className="panel-subtitle">Showing {safeHistoryPage * historyPageSize + 1}–{Math.min((safeHistoryPage + 1) * historyPageSize, customerHistory.length)} of {customerHistory.length}</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button type="button" className="view-button" disabled={safeHistoryPage === 0} onClick={() => setHistoryPage((page) => Math.max(0, page - 1))}>Previous</button>
                        <button type="button" className="view-button" disabled={safeHistoryPage >= totalHistoryPages - 1} onClick={() => setHistoryPage((page) => Math.min(totalHistoryPages - 1, page + 1))}>Next</button>
                      </div>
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
      )}

    </section>
  )
}

// Performance report loaded from the separate performance database.
function PerformanceReport() {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  // Reload saved results for the selected date range without refreshing the app.
  const loadPerformanceResults = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()
      if (startDate) params.set('startDate', startDate)
      if (endDate) params.set('endDate', endDate)
      const queryString = params.toString()
      const endpoint = queryString
        ? `/api/performance/results?${queryString}`
        : '/api/performance/results'
      const response = await apiFetch(endpoint)

      if (!response.ok) {
        throw new Error('Could not load performance results.')
      }

      const data = await response.json()

      if (!Array.isArray(data)) {
        throw new Error('Invalid performance results received from API.')
      }

      setResults(data)
      setLastRefreshedAt(new Date())
    } catch (err) {
      setError(err.message || 'Unable to connect to the performance API.')
    } finally {
      setLoading(false)
    }
  }, [startDate, endDate])

  useEffect(() => {
    loadPerformanceResults()
  }, [loadPerformanceResults])

  function formatNumber(value, decimals = 0) {
    const number = Number(value)
    if (!Number.isFinite(number)) return '—'

    return number.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })
  }

  function formatDateTime(value) {
    if (!value) return '—'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return '—'

    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  }

  const sortedByWorkers = [...results].sort(
    (a, b) => Number(a.worker_count) - Number(b.worker_count)
  )

  const sortedByThroughput = [...results].sort(
    (a, b) => Number(b.throughput_tps || 0) - Number(a.throughput_tps || 0)
  )

  const bestResult = sortedByThroughput[0] || null

  const latestResult = results.reduce((latest, item) => {
    if (!item.created_at) return latest
    if (!latest) return item
    return new Date(item.created_at) > new Date(latest.created_at)
      ? item
      : latest
  }, null)

  const totalTransactions = results.reduce(
    (total, item) => total + Number(item.total_transactions || 0), 0
  )
  const totalSuccessful = results.reduce(
    (total, item) => total + Number(item.success_count || 0), 0
  )
  const totalFailed = results.reduce(
    (total, item) => total + Number(item.failed_count || 0), 0
  )

  const maxTPS = Math.max(
    ...results.map(item => Number(item.throughput_tps || 0)),
    1
  )

  function getDifferenceFromBest(item) {
    const bestTPS = Number(bestResult?.throughput_tps || 0)
    const currentTPS = Number(item.throughput_tps || 0)
    if (bestTPS <= 0) return 0
    return ((bestTPS - currentTPS) / bestTPS) * 100
  }

  return (
    <section className="page-placeholder" id="report-performance" style={{ scrollMarginTop: '24px' }}>
      <div className="welcome-section">
        <div>
          <h2>Performance Report</h2>
          <p>Banking system load testing and throughput analysis</p>
          <p className="panel-subtitle">
            Last refreshed: {formatDateTime(lastRefreshedAt)}
          </p>
        </div>

        <button
          type="button"
          className="view-button"
          onClick={loadPerformanceResults}
          disabled={loading}
        >
          {loading ? 'Refreshing...' : '↻ Refresh Results'}
        </button>
      </div>

      <div className="panel" style={{ marginBottom: '22px' }}>
        <div className="panel-heading">
          <div>
            <h3>Filter by Execution Date</h3>
            <p>Choose a date range to update all performance metrics and charts.</p>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '14px' }}>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span>From date</span>
            <input
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </label>
          <label style={{ display: 'grid', gap: '6px' }}>
            <span>To date</span>
            <input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="view-button"
            onClick={() => { setStartDate(''); setEndDate('') }}
            disabled={!startDate && !endDate}
          >
            Clear dates
          </button>
        </div>
        <p className="panel-subtitle" style={{ marginTop: '10px' }}>
          {startDate || endDate
            ? `Showing benchmark runs ${startDate ? `from ${startDate}` : 'up to the selected end date'}${endDate ? ` through ${endDate}` : ''}.`
            : 'Showing all saved benchmark runs.'}
        </p>
      </div>

      {error && (
        <div className="panel">
          <p className="form-error">{error}</p>
          {results.length > 0 && (
            <p className="panel-subtitle">
              Previously loaded results are still displayed.
            </p>
          )}
          <button
            type="button"
            className="view-button"
            onClick={loadPerformanceResults}
            disabled={loading}
          >
            Retry
          </button>
        </div>
      )}

      {loading && results.length === 0 ? (
        <div className="panel">
          <h3>Loading Performance Report</h3>
          <p>Fetching benchmark results from the performance database...</p>
        </div>
      ) : results.length === 0 ? (
        <div className="panel">
          <h3>No Benchmark Results</h3>
          <p>No benchmark records are currently available.</p>
        </div>
      ) : (
        <>
          <div className="panel" style={{ marginBottom: '22px' }}>
            <div className="panel-heading">
              <div>
                <h3>Latest Benchmark Execution</h3>
                <p>Execution timestamp recorded by the database</p>
              </div>
              <span className="date-label">Latest Run</span>
            </div>

            <h2>{formatDateTime(latestResult?.created_at)}</h2>
            <p className="panel-subtitle">
              Benchmark: {latestResult?.benchmark_name || '—'}
              {' · '}
              Workers: {latestResult?.worker_count ?? '—'}
            </p>
          </div>

          <div className="stats-grid">
            <StatCard
              icon="⇄"
              title="Total Transactions"
              value={formatNumber(totalTransactions)}
              note="Across all recorded benchmark runs"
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
                <p>Execution duration, success counts and throughput</p>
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
                    <th>Duration (sec)</th>
                    <th>TPS</th>
                    <th>Execution Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedByWorkers.map(item => (
                    <tr key={`${item.benchmark_name}-${item.worker_count}`}>
                      <td>{item.worker_count}</td>
                      <td>{formatNumber(item.total_transactions)}</td>
                      <td>{formatNumber(item.success_count)}</td>
                      <td>
                        <span className={`status ${
                          Number(item.failed_count) === 0 ? 'success' : 'failed'
                        }`}>
                          {formatNumber(item.failed_count)}
                        </span>
                      </td>
                      <td>{formatNumber(item.duration_seconds, 3)}</td>
                      <td className="amount">
                        <strong>{formatNumber(item.throughput_tps, 2)}</strong>
                      </td>
                      <td>{formatDateTime(item.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: '22px' }}>
            <div className="panel-heading">
              <div>
                <h3>Worker Throughput Comparison</h3>
                <p>Transactions processed per second (TPS); longer bars indicate higher throughput</p>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '22px', padding: '15px 0' }}>
              {sortedByWorkers.map(item => {
                const tps = Number(item.throughput_tps || 0)
                const width = Math.max(0, Math.min(100, (tps / maxTPS) * 100))
                const isBest = item === bestResult

                return (
                  <div key={`${item.benchmark_name}-${item.worker_count}-chart`}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      marginBottom: '8px',
                    }}>
                      <strong>
                        {item.worker_count} Workers {isBest ? '★ Best' : ''}
                      </strong>
                      <strong>{formatNumber(tps, 2)} TPS</strong>
                    </div>

                    <div
                      role="progressbar"
                      aria-label={`${item.worker_count} workers throughput`}
                      aria-valuemin={0}
                      aria-valuemax={maxTPS}
                      aria-valuenow={tps}
                      style={{
                        height: '16px',
                        background: '#e8edf5',
                        borderRadius: '20px',
                        overflow: 'hidden',
                      }}
                    >
                      <div style={{
                        width: `${width}%`,
                        height: '100%',
                        background: isBest
                          ? 'linear-gradient(90deg, #159b75, #27ae60)'
                          : 'linear-gradient(90deg, #4776e6, #6c5ce7)',
                        borderRadius: '20px',
                        transition: 'width 0.5s ease',
                      }} />
                    </div>

                    <p className="panel-subtitle" style={{ marginTop: '6px' }}>
                      {isBest
                        ? 'Highest throughput in this recorded test'
                        : `${formatNumber(getDifferenceFromBest(item), 2)}% below the highest recorded throughput`}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="panel" style={{ marginTop: '22px' }}>
            <h3>Performance Analysis &amp; Insights</h3>

            {bestResult && (
              <>
                <p>
                  <strong>
                    {bestResult.worker_count} workers achieved the highest
                    recorded throughput of {formatNumber(bestResult.throughput_tps, 2)} TPS.
                  </strong>
                </p>

                <p>
                  This means that, among the configurations tested in this run,
                  {` ${bestResult.worker_count} workers `}processed the most
                  transactions per second.
                </p>

                <h4>Comparison with other configurations</h4>
                {sortedByThroughput.slice(1).map(item => (
                  <p key={`${item.benchmark_name}-${item.worker_count}-analysis`}>
                    {item.worker_count} workers achieved{' '}
                    {formatNumber(item.throughput_tps, 2)} TPS, which is{' '}
                    {formatNumber(getDifferenceFromBest(item), 2)}% below the
                    best recorded throughput.
                  </p>
                ))}

                <h4>Why more workers may not improve throughput</h4>
                <p>
                  Adding workers can increase concurrency, but it can also add
                  thread-scheduling overhead, database connection contention,
                  and competition for CPU or other shared resources. These
                  effects may offset the benefit of additional workers.
                </p>
                <p>
                  These are possible explanations, not proven causes from this
                  benchmark alone. The results do not establish the exact
                  bottleneck.
                </p>
              </>
            )}

            <div style={{
              marginTop: '18px',
              padding: '14px',
              background: '#f3f5fa',
              borderRadius: '10px',
            }}>
              <strong>Testing recommendation</strong>
              <p>
                Repeat each worker configuration several times under similar
                conditions. Compare average throughput and variation before
                choosing a configuration for production.
              </p>
            </div>

            <p className="panel-subtitle" style={{ marginTop: '15px' }}>
              These are saved benchmark results from the separate performance
              database, not live banking transaction counts. Refresh reloads
              saved results; it does not start a new benchmark.
            </p>
          </div>
        </>
      )}
    </section>
  )
}

export default AdminDashboard
