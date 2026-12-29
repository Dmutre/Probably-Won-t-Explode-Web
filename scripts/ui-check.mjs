// Visual check of the stand UI in a headless browser.
//
//   npm run dev                      # in another terminal
//   npm run ui:check [-- <url>]      # default http://localhost:5173/
//   npm run ui:check -- <url> 1366   # one screen width only, to run the two side by side
//
// For every scenario (both languages, every module selected, the part picker, a failure, x-ray, exploded
// view) at two screen sizes, it reports elements that spill out of their panel, panels that overlap, and
// console errors, and saves a screenshot to .ui-check/ to look at. Exit code 1 when anything is wrong.
// First run: `npx playwright install chromium`.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://localhost:5173/'
const outDir = '.ui-check'
const onlyWidth = Number(process.argv[3] ?? 0)
const viewports = [
  { width: 1366, height: 768 },
  { width: 1920, height: 1080 },
].filter(({ width }) => !onlyWidth || width === onlyWidth)
/** Software rendering runs the world slower than real time. */
const MAX_WAIT_MS = 180_000
const slots = ['pistons', 'cam', 'plugs', 'fuelSystem', 'boost', 'exhaust', 'cooling']
const carSlots = ['gearbox', 'drive', 'suspension', 'wheels', 'tyres', 'brakes']

const scenarios = [
  { name: 'idle', run: () => {} },
  ...slots.map((slot) => ({
    name: `select-${slot}`,
    arg: slot,
    run: (s, picked) => s.getState().selectSlot(picked),
  })),
  {
    name: 'v8-running',
    run: (s) => {
      s.getState().selectSlot(null)
      s.getState().selectBlock('v8')
      s.getState().start()
      s.getState().setThrottle(0.6)
    },
  },
  { name: 'xray', run: (s) => s.getState().toggleXray() },
  {
    name: 'exploded',
    run: (s) => {
      s.getState().toggleXray()
      s.getState().toggleExploded()
    },
  },
  {
    name: 'car',
    run: (s) => {
      s.getState().toggleExploded()
      s.getState().selectSlot(null)
      window.gameStore.getState().setGarageView('car')
    },
  },
  ...carSlots.map((slot) => ({
    name: `car-${slot}`,
    arg: slot,
    run: (_, picked) => window.gameStore.getState().selectCarSlot(picked),
  })),
  {
    // Every warning the garage can give at once: the weakest engine, 4x4 and sand, then drums on a fast car.
    name: 'car-warnings',
    run: (s) => {
      const game = window.gameStore.getState()
      s.getState().selectBlock('single')
      game.selectCarSlot('drive')
      game.installCarPart('drive', 'fourByFour')
      game.setGarageGround('softSand')
    },
  },
  {
    name: 'car-hot-brakes',
    run: (s) => {
      const game = window.gameStore.getState()
      s.getState().selectBlock('v8')
      game.installCarPart('drive', 'twoWheel')
      game.installCarPart('brakes', 'drum')
      game.selectCarSlot('brakes')
      game.setGarageGround('asphalt')
    },
  },
  {
    // The whole line of jobs open, with the longest offer.
    name: 'jobs',
    run: (s) => {
      s.getState().selectBlock('inline4')
      window.gameStore.getState().installCarPart('brakes', 'disc')
      window.careerStore.setState({
        finishedJobs: ['milk', 'medicine', 'planks', 'antenna', 'goat', 'pump'],
        inventory: { ...window.careerStore.getState().inventory, washers: 12345 },
      })
      window.gameStore.getState().setGarageView('jobs')
      window.jobStore.getState().select('goat')
    },
  },
  {
    name: 'free-garage',
    run: () => window.careerStore.getState().toggleFreeGarage(),
  },
  {
    name: 'job-offer',
    run: () => window.careerStore.getState().toggleFreeGarage(),
  },
  {
    name: 'job-start',
    run: () => document.querySelector('.job-offer .primary').click(),
    until: () => window.gameStore.getState().mode === 'drive' && window.jobStore.getState().distanceM > 0,
    waitMs: 3000,
  },
  {
    name: 'job-spilled',
    run: () => window.jobStore.setState((s) => ({ run: { ...s.run, status: 'cargo' } })),
  },
  {
    name: 'job-paid',
    run: () =>
      window.jobStore.setState((s) => ({
        run: { ...s.run, status: 'done' },
        pay: ['job', 'onTime', 'intact', 'noStall'].map((line) => ({ line, washers: 150 })),
      })),
  },
  {
    name: 'drive',
    run: (s) => {
      const st = s.getState()
      window.jobStore.getState().drop()
      window.gameStore.getState().setMode('garage')
      st.selectSlot(null)
      st.selectBlock('inline4')
      s.getState().installPart('cooling', 'M')
      window.gameStore.getState().setMode('drive')
    },
    // Software rendering needs a few seconds to build the world; earlier the screenshot shows an empty sky.
    waitMs: 7000,
  },
  {
    name: 'stalled',
    // First gear with the clutch held, then let go without any gas.
    run: () => {
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }))
      key('keydown', 'ShiftLeft')
      setTimeout(() => key('keydown', 'KeyE'), 300)
      setTimeout(() => key('keyup', 'ShiftLeft'), 600)
    },
    waitMs: 3500,
  },
  {
    name: 'overheating',
    // Wheels spinning against the brakes until the radiator steams, then boils over.
    run: () => {
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }))
      window.driveStore.getState().requestReset()
      key('keydown', 'ShiftLeft')
      key('keydown', 'KeyW')
      setTimeout(() => key('keydown', 'KeyE'), 1000)
      setTimeout(() => key('keyup', 'ShiftLeft'), 2500)
      setTimeout(() => key('keydown', 'KeyS'), 5000)
    },
    until: () => window.driveStore.getState().strain?.level === 'powerLoss',
  },
  {
    name: 'boiled-over',
    run: () => {},
    until: () => window.standStore.getState().stand.failure !== null,
  },
  {
    name: 'back-to-garage',
    run: (s) => {
      for (const code of ['KeyW', 'KeyS']) window.dispatchEvent(new KeyboardEvent('keyup', { code }))
      s.getState().clearFailure()
      s.getState().installPart('cooling', 'M')
      window.gameStore.getState().setGarageView('engine')
      window.gameStore.getState().setMode('garage')
    },
  },
  {
    name: 'failure',
    run: (s) => {
      const st = s.getState()
      st.stop()
      st.selectBlock('inline4')
      s.getState().installPart('pistons', 'std')
      s.getState().installPart('boost', 'big')
      s.getState().installPart('cam', 'sport')
      s.getState().start()
      s.getState().setThrottle(1)
    },
    waitMs: 9000,
  },
]

/** Runs in the page: elements outside their panel, and panels covering each other. */
function findLayoutProblems() {
  const problems = []
  const panels = [...document.querySelectorAll('.panel')].filter((p) => p.getBoundingClientRect().width > 0)
  const tolerance = 1
  for (const panel of panels) {
    const box = panel.getBoundingClientRect()
    const name = panel.className
    for (const el of panel.querySelectorAll('*')) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const style = getComputedStyle(el)
      if (style.position === 'absolute' && el.classList.contains('sr-only')) continue
      const outside =
        r.left < box.left - tolerance ||
        r.right > box.right + tolerance ||
        r.top < box.top - tolerance ||
        r.bottom > box.bottom + tolerance
      if (outside) problems.push(`${name}: <${el.tagName.toLowerCase()} class="${el.className}"> spills out`)
      const clipsText = el.scrollWidth > el.clientWidth + tolerance && style.textOverflow !== 'ellipsis'
      if (clipsText && style.overflow !== 'visible')
        problems.push(`${name}: text cut in <${el.tagName.toLowerCase()}>`)
    }
    if (panel.scrollHeight > panel.clientHeight + tolerance) problems.push(`${name}: scrolls`)
  }
  for (let i = 0; i < panels.length; i++) {
    for (let j = i + 1; j < panels.length; j++) {
      const a = panels[i].getBoundingClientRect()
      const b = panels[j].getBoundingClientRect()
      const overlaps = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
      const isDialog = panels[i].closest('.failure') || panels[j].closest('.failure')
      if (overlaps && !isDialog) problems.push(`"${panels[i].className}" overlaps "${panels[j].className}"`)
    }
  }
  return problems
}

mkdirSync(outDir, { recursive: true })
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
let failures = 0

for (const viewport of viewports) {
  for (const locale of ['en', 'uk']) {
    const page = await browser.newPage({ viewport })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.goto(url, { waitUntil: 'networkidle' })
    if (!(await page.evaluate(() => 'standStore' in window))) {
      console.error('window.standStore is missing: run this against `npm run dev`, not a production build.')
      process.exit(1)
    }
    if (locale === 'uk') await page.getByRole('button', { name: 'УКР' }).click()

    for (const scenario of scenarios) {
      // Scenario functions run in the page, so their inputs travel as an argument, not a closure.
      await page.evaluate(({ code, arg }) => new Function(`return (${code})`)()(window.standStore, arg), {
        code: scenario.run.toString(),
        arg: scenario.arg,
      })
      if (scenario.until) await page.waitForFunction(scenario.until, null, { timeout: MAX_WAIT_MS })
      await page.waitForTimeout(scenario.waitMs ?? (scenario.until ? 0 : 1800))
      const tag = `${viewport.width}x${viewport.height}-${locale}-${scenario.name}`
      await page.screenshot({ path: `${outDir}/${tag}.png` })
      const problems = [...(await page.evaluate(findLayoutProblems)), ...errors.splice(0)]
      if (problems.length > 0) {
        failures += problems.length
        console.log(`✗ ${tag}`)
        for (const p of [...new Set(problems)]) console.log(`    ${p}`)
      } else {
        console.log(`✓ ${tag}`)
      }
    }
    await page.close()
  }
}

await browser.close()
console.log(failures === 0 ? '\nUI check passed.' : `\n${failures} problem(s). Screenshots in ${outDir}/`)
process.exit(failures === 0 ? 0 : 1)
