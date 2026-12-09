
const TOKEN_KEY = 'Finora_token'
const USER_KEY = 'Finora_user'

export function saveSession(loginResponse) {
  sessionStorage.setItem(TOKEN_KEY, loginResponse.token)

  sessionStorage.setItem(
    USER_KEY,
    JSON.stringify({
      username: loginResponse.username,
      role: String(loginResponse.role).toUpperCase(),
      customerId: loginResponse.customerId ?? null,
      mustChangePassword: Boolean(loginResponse.mustChangePassword),
    })
  )
}

export function readSession() {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const rawUser = sessionStorage.getItem(USER_KEY)

  if (!token || !rawUser) return null

  try {
    return { token, user: JSON.parse(rawUser) }
  } catch {
    clearSession()
    return null
  }
}

export function updateSessionUser(updates) {
  const rawUser = sessionStorage.getItem(USER_KEY)
  if (!rawUser) return

  try {
    const user = JSON.parse(rawUser)
    sessionStorage.setItem(USER_KEY, JSON.stringify({ ...user, ...updates }))
  } catch {
    clearSession()
  }
}

export function clearSession() {
  sessionStorage.removeItem(TOKEN_KEY)
  sessionStorage.removeItem(USER_KEY)
}

export async function apiFetch(url, options = {}) {
  const token = sessionStorage.getItem(TOKEN_KEY)
  const headers = new Headers(options.headers || {})

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  return fetch(url, { ...options, headers })
}

export async function responseMessage(response, fallback) {
  const text = await response.text()
  if (!text) return fallback

  try {
    const body = JSON.parse(text)
    return body.message || body.error || fallback
  } catch {
    return text
  }
}
