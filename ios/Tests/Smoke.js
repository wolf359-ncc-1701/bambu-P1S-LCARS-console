// This file is added only to the simulator product, never to either device package.
(() => {
  localStorage.setItem('app_locale', 'zh')
  let done = false, shared
  const report = result => {
    if (done) return
    done = true
    if (!result.startsWith('PASS')) result += '\nAutomatic sync: '+shared
    window.webkit.messageHandlers.lcars.postMessage({ op: 'testResult', result })
  }
  window.addEventListener('error', e => {
    if (e.message) report('ERROR ' + String(e.message) + ' ' + (e.filename || '') + ':' + e.lineno)
  })
  window.addEventListener('unhandledrejection', e => report('REJECTION ' + String(e.reason)))
  const sleep = n => new Promise(r => setTimeout(r,n))
  const wait = async test => {
    for (let i = 0; i < 360; i++) { if (test()) return; await sleep(125) }
    throw Error('timeout ' + location.href + ' ' + document.body.innerText.slice(-130))
  }
  async function start() {
    if (localStorage.getItem('test-reopen') === 'settings') {
      await wait(() => window.lcarsIOS?.navigate && location.hash.includes('/setting?v=chamber') &&
        document.querySelector('.g7 .line b')?.innerText.includes('已同步'))
      if ((await window.lcarsIOS.call({op:'bootstrap'})).chamberHost !== '127.0.0.1') throw Error('lost G7')
      await sleep(1100)
      window.lcarsIOS.navigate('chamber')
      await wait(() => document.querySelector('.ch .fan[aria-pressed=true]:enabled'))
      localStorage.removeItem('test-reopen')
      report('PASS cold launch, settings tab, restored G7 session and observed fan state')
      return
    }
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
    await app.call({ op: 'user', user: JSON.stringify({region:'china',accessToken:'fixture'}) })
    shared = await app.call({op:'testShared'}).catch(error=>String(error))
    if (shared !== true) console.warn('shared session', shared)
    await app.call({ op: 'user', user: '' })
    await app.call({ op: 'testNavigate', target: 'p1slcars://chamber' })
    await wait(() => location.hash.includes('/control?m=chamber') && document.querySelector('.ch .unset'))
    await sleep(1150)
    const frame = document.querySelector('.lcars').getBoundingClientRect()
    if ([frame.left,frame.top,frame.right-innerWidth,frame.bottom-innerHeight].some(x=>Math.abs(x)>2))
      throw Error('stage margins '+JSON.stringify(frame))
    const audio = await app.call({op:'sound', file:'keyok1', volume:0.12, rate:1})
    if (audio !== true) throw Error('native audio could not play')
    if (document.querySelector('.cf') || document.querySelector('.kp')) throw Error('confirmation opened')
    document.querySelector('.ch .go-cfg').click()
    await wait(() => document.querySelector('.g7 .more'))
    await sleep(900)
    document.querySelector('.g7 .more').click()
    await wait(() => document.querySelector('.g7 .pair-file'))
    await sleep(1200)
    document.querySelector('.g7 .pair-file').click()
    await wait(() => document.querySelector('.g7 .line b')?.innerText.includes('同步'))
    if ((await app.call({op:'bootstrap'})).chamberHost !== '127.0.0.1') throw Error('G7 keychain')
    app.navigate('temperature')
    await wait(() => location.hash.includes('m=chamber') && document.querySelector('.ch .fan:enabled'))
    await sleep(1200)
    document.querySelector('.ch .fan').click()
    await wait(() => document.querySelector('.ch .fan[aria-pressed=true]:enabled'))
    await app.call({ op: 'testNavigate', target: 'p1slcars://camera' })
    await wait(() => document.querySelector('.ios-pane input[type=password]'))
    await snapshot('connection')
    app.navigate('home')
    await wait(() => document.querySelector('.home'))
    location.hash = '#/setting/device/add'
    await wait(() => document.querySelector('.cloud-login-form input'))
    await snapshot('login')
    app.navigate('chamber')
    await wait(() => document.querySelector('.ch .fan[aria-pressed=true]:enabled'))
    const width = window.innerWidth, height = window.innerHeight
    if (width <= height) throw Error('orientation ' + width + 'x' + height)
    const screen = document.querySelector('.ch')
    const previousRoute = location.hash
    window.__P1ScreenOnAppLifecycle('background')
    await sleep(200)
    window.__P1ScreenOnAppLifecycle('foreground')
    await sleep(400)
    if (screen !== document.querySelector('.ch') || previousRoute !== location.hash) throw Error('lost active screen')
    await snapshot('chamber')
    const activity = await app.call({ op: 'testActivity' })
    if (shared !== true || activity.includes('missing')) throw Error('G7 ' + shared + ' · ' + activity)
    app.navigate('connection')
    await wait(() => document.querySelector('.ios-pane'))
    await sleep(1100)
    document.querySelectorAll('.ops .sub-b')[2].click()
    await wait(() => localStorage.getItem('lcars_ios_page_v1') === '/setting?v=chamber' &&
      document.querySelector('.g7 .line b')?.innerText.includes('已同步'))
    localStorage.setItem('test-reopen','settings')
    report('PASS WKWebView ' + width + 'x' + height + ' fonts=' + document.fonts.size + ' home, keychain, transport restrictions, playback, automatic G7 + progress via WebSocket, paired G7 (Java + CryptoKit), chamber control, camera setup, cloud login, navigation intent · ' + activity)
  }
  window.addEventListener('DOMContentLoaded', () => { start().catch(e => report(String(e))) })
})()
