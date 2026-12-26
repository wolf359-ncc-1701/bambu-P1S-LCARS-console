import { clearIOSPrint } from '../lcars/iosRecovery'

export type ServerRegion = 'china' | 'global'

export type UserRecord = {
  accessToken: string
  account: string
  avatar?: string
  id?: string
  nickname?: string
  region: ServerRegion
  username: string
}

export const CLOUD_USER_STORAGE_KEY = 'user'

const normalizeCloudUser = (value: unknown): UserRecord => {
  const data = value as Record<string, unknown>
  const region = data?.region === 'global' ? 'global' : 'china'

  return {
    accessToken: String(data?.accessToken ?? ''),
    account: String(data?.account ?? '').trim(),
    region,
    username: String(data?.username ?? '').trim(),
  }
}

export const getCloudUser = (): UserRecord | null => {
  try {
    const raw = window.lcarsIOS ? window.lcarsIOS.user : localStorage.getItem(CLOUD_USER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null

    const user = normalizeCloudUser(parsed)
    if (!user.accessToken || !user.account || !user.username) {
      return null
    }
    return user
  } catch {
    return null
  }
}

export const setCloudUser = (user: UserRecord) => {
  const json = JSON.stringify(normalizeCloudUser(user))
  const app = window.lcarsIOS
  if (app) {
    clearIOSPrint()
    return app.call({ op: 'user', user: json }).then(() => { app.user = json; window.dispatchEvent?.(new Event('lcars-account-changed')) })
  }
  localStorage.setItem(CLOUD_USER_STORAGE_KEY, json)
}

export const removeCloudUser = () => {
  const app = window.lcarsIOS
  if (app) {
    clearIOSPrint()
    return app.call({ op: 'user', user: '' }).then(() => { app.user = ''; window.dispatchEvent?.(new Event('lcars-account-changed')) })
  }
  localStorage.removeItem(CLOUD_USER_STORAGE_KEY)
}

export const getCloudUserId = (username: string) => {
  const id = username.replace(/^u_/, '')
  return id || username
}

export const getCloudUserAvatarText = (user: UserRecord) => {
  return (user.nickname || user.id || user.username || user.account).slice(0, 1).toUpperCase()
}
