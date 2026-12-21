// This file is added only to the simulator product, never to either device package.
(() => {
  localStorage.setItem('app_locale', 'zh')
  let done = false
  const report = result => {
    if (done) return
    done = true
    window.webkit.messageHandlers.lcars.postMessage({ op: 'testResult', result })
  }
  window.addEventListener('error', e => {
    if (e.message) report('ERROR ' + String(e.message) + ' ' + (e.filename || '') + ':' + e.lineno)
  })
  window.addEventListener('unhandledrejection', e => report('REJECTION ' + String(e.reason)))
  const sleep = n => new Promise(r => setTimeout(r,n))
  const wait = async test => {
    for (let i = 0; i < 120; i++) { if (test()) return; await sleep(125) }
    throw Error('timeout ' + location.href + ' ' + document.body.innerText.slice(-130))
  }
  async function start() {
    await wait(() => window.lcarsIOS?.navigate && document.querySelector('.home'))
    await document.fonts.ready
    await sleep(750)
    const app = window.lcarsIOS
    const snapshot = async name => {
      await sleep(950)
      await app.call({ op: 'testScreen', name })
    }
    await snapshot('home')
    if (location.host !== 'localhost') throw Error('wrong host')
    if (!document.querySelector('.home .stg')) throw Error('missing motion')
    window.__P1ScreenOnAppLifecycle?.('foreground')
    // Prove both directions of the privilege boundary without sending credentials.
    for (const request of [
      { op: 'testNavigate', target: 'p1slcars://chamber?heater=on' },
      { op: 'testNavigate', target: 'p1slcars://stop' },
      { op: 'http', host: 'invalid.invalid', path: '/v1/user-service/my/tasks', method: 'GET', headers:{} },
      { op: 'open', host: '127.0.0.1', id: 7 },
      { op: 'relay', origin: 'http://invalid.invalid', serial:'TEST',token:'x'.repeat(64) },
    ]) {
      const allowed = await app.call(request).then(() => true, () => false)
      if (allowed) throw Error('unexpected transport permission')
    }
    await app.call({ op: 'user', user: '{"test":true}' })
    if ((await app.call({op:'bootstrap'})).user !== '{"test":true}') throw Error('keychain')
    await app.call({ op: 'user', user: '' })
    await app.call({ op: 'testNavigate', target: 'p1slcars://chamber' })
    await wait(() => location.hash.includes('/setting?v=chamber') && document.querySelector('.ops input[maxlength="17"]'))
    if (document.querySelector('.cf') || document.querySelector('.kp')) throw Error('confirmation opened')
    app.navigate('temperature')
    await wait(() => location.hash.includes('m=chamber') && document.querySelector('.ch .unset'))
    await app.call({ op: 'testNavigate', target: 'p1slcars://camera' })
    await wait(() => document.querySelector('.ios-pane input[type=password]'))
    await snapshot('connection')
    app.navigate('home')
    await wait(() => document.querySelector('.home'))
    location.hash = '#/setting/device/add'
    await wait(() => document.querySelector('.cloud-login-form input'))
    await snapshot('login')
    app.navigate('chamber')
    await wait(() => document.querySelector('.ops input[maxlength="17"]'))
    const width = window.innerWidth, height = window.innerHeight
    if (width <= height) throw Error('orientation ' + width + 'x' + height)
    await snapshot('chamber')
    const activity = await app.call({ op: 'testActivity' })
    if (activity.includes('missing')) throw Error(activity)
    report('PASS WKWebView ' + width + 'x' + height + ' fonts=' + document.fonts.size + ' home, keychain, transport restrictions, settings, chamber, camera setup, cloud login, navigation intent · ' + activity)
  }
  window.addEventListener('DOMContentLoaded', () => { start().catch(e => report(String(e))) })
})()
