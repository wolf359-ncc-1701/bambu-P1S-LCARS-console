import { shallowRef, triggerRef } from 'vue'
import { PrinterEvent, type DevicePrint, type Module } from '@bambulab-p1screen/printer-api'
import { client } from '../printer'
import { LIVE_MS, rememberIOSPrint, validIOSStatus } from '../lcars/iosRecovery'

// The status object is replaced wholesale on every push, so a shallow ref is enough:
// views re-render once per push without Vue building deep proxies over the payload.
const print = shallowRef<DevicePrint | undefined>(client.device.print)
const modules = shallowRef<Module[] | undefined>(client.device.module)
// bumps on every connection state change, so link status re-renders even when no data changed
const linkVersion = shallowRef(0)
const fresh = shallowRef(false)
export const iosSuspended = shallowRef(false)
const iosPrinter = () => typeof window !== 'undefined' && !!window.lcarsIOS && !client.isDemo
let expiry: ReturnType<typeof setTimeout> | undefined
const invalidate = () => {
  clearTimeout(expiry)
  fresh.value = false
  if (iosPrinter()) {
    // Do not merge post-resume deltas into an old job or expose it to controls.
    client.lastPrintStatusAt = 0
    client.device.print = undefined
    print.value = undefined
  }
}

export const suspendIOSPrinter = () => {
  iosSuspended.value = true
  if (iosPrinter()) invalidate()
}

let bound = false

const syncClientState = () => {
  print.value = client.device.print
  modules.value = client.device.module
}

const handleMqttStateChange = () => {
  if (!client.mqttClient?.connected) invalidate()
  syncClientState()
  linkVersion.value++
}

const handlePrintPushStatus = (patch?: Partial<DevicePrint>) => {
  if (iosPrinter()) {
    const p = client.device.print
    // PrinterClient also emits for empty pushes. Require a new baseline on every link
    // and after every suspension, then accept the printer's normal incremental reports.
    if (iosSuspended.value || document.hidden || !client.mqttClient?.connected || !p ||
        !client.lastPrintStatusAt || !validIOSStatus(p) || (!fresh.value && (!patch || !validIOSStatus(patch)))) {
      invalidate()
      return
    }
    if (!patch || !Object.keys(patch).length) return
    // onConnect waits for the version reply. A print report may get here first,
    // while connected's last evaluation short-circuited on the non-reactive socket.
    if (!fresh.value) linkVersion.value++
    rememberIOSPrint(p, client.lastPrintStatusAt)
  }
  syncClientState()
  clearTimeout(expiry)
  fresh.value = !!print.value
  expiry = setTimeout(invalidate, LIVE_MS)
}

export const bindPrinterClient = () => {
  if (bound) return
  bound = true
  syncClientState()
  if (document.documentElement.hasAttribute('data-chrome-layout-diff-fixture')) handlePrintPushStatus()

  client.on(PrinterEvent.MQTT_STATE_CHANGE, handleMqttStateChange)
  client.on(PrinterEvent.PRINT_PUSH_STATUS, handlePrintPushStatus)
}

export const unbindPrinterClient = () => {
  if (!bound) return
  bound = false
  invalidate()

  client.off(PrinterEvent.MQTT_STATE_CHANGE, handleMqttStateChange)
  client.off(PrinterEvent.PRINT_PUSH_STATUS, handlePrintPushStatus)
}

/**
 * Re-renders views after a command patched the client's state in place
 * (lights, fan gear, filament settings), without waiting for the next push.
 */
export const refreshPrinter = () => {
  syncClientState()
  triggerRef(print)
  triggerRef(modules)
}

export const usePrinterStore = () => ({
  device: print,
  fresh,
  modules,
  linkVersion,
})
