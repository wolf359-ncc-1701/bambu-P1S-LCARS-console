import { client } from '../printer'
import { iosSuspended, suspendIOSPrinter, usePrinterStore } from '../stores/printer'
import { getCurrentDevice } from '../utils/device'
import { getCloudUser } from '../utils/user'
import { clearIOSPrint, expireIOSPrint, LIVE_MS, restoreIOSPrint } from './iosRecovery'

// UIKit and WebKit can notify in either order. Page state is saved as it changes,
// since neither callback is guaranteed to run before WebContent is reclaimed.
export function installIOSLifecycle(connectCurrent: () => void) {
  const { fresh } = usePrinterStore()
  const device = getCurrentDevice()
  if (device?.serial && device.from === getCloudUser()?.region) restoreIOSPrint()
  else clearIOSPrint()

  let suspendedAt = 0
  let watchdog: ReturnType<typeof setTimeout> | undefined
  const suspend = () => {
    if (iosSuspended.value) return
    clearTimeout(watchdog)
    suspendedAt = Date.now()
    suspendIOSPrinter()
  }
  const resume = () => {
    if (document.hidden || !iosSuspended.value) return
    const elapsed = Date.now() - suspendedAt
    expireIOSPrint()
    iosSuspended.value = false
    if (client.isDemo) return
    const link = client.mqttClient
    if (!link || elapsed >= LIVE_MS || elapsed < 0) {
      connectCurrent()
      return
    }
    if (!link.connected) {
      if (client.retryAt) client.retryNow() // otherwise a login is already in flight
      return
    }
    // A suspended socket can still say connected. Probe it once, then replace only
    // that same silent link; a version reply or MQTT ACK cannot make the UI live.
    void client.request('pushing.pushall', undefined, 5000).catch(() => {})
    watchdog = setTimeout(() => {
      if (!iosSuspended.value && !document.hidden && client.mqttClient === link && link.connected && !fresh.value) {
        connectCurrent()
      }
    }, 5000)
  }
  const visibility = () => document.hidden ? suspend() : resume()
  window.__P1ScreenOnAppLifecycle = state => state === 'background' ? suspend() : resume()
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('pageshow', resume)
  visibility()
}
