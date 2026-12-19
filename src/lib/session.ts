const sessionStorageKey = 'carecompass.sessionId'
const sessionIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function getOrCreateSessionId() {
  try {
    const storedId = window.localStorage.getItem(sessionStorageKey)
    if (storedId && sessionIdPattern.test(storedId)) return storedId

    const sessionId = window.crypto.randomUUID()
    window.localStorage.setItem(sessionStorageKey, sessionId)
    return sessionId
  } catch {
    throw new Error('CareCompass needs browser storage to protect your request session. Enable local storage and reload.')
  }
}
