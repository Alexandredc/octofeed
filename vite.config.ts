import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The daily pass (src/routes/api/cron/daily.ts), and the hourly matinal one (cleanup, then today's at the brief time).
// 800 s: the longest a Pro function can run, for a matinal that waits on its voices.
// Functions run in Frankfurt, next to the Turso database.
const VERCEL_NITRO = {
  // @simplewebauthn/server pulls in tsyringe, which needs this loaded first; bundled, only the entry runs early enough.
  polyfills: ['reflect-metadata'],
  vercel: { config: { version: 3 as const, crons: [{ path: '/api/cron/daily', schedule: '0 5 * * *' }, { path: '/api/cron/matinal', schedule: '50 * * * *' }] }, functions: { maxDuration: 800, regions: ['fra1'] } },
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  // Pre-bundled together at startup: discovering them one by one mid-session leaves the
  // browser with outdated chunks (504) and can split @ui-sdk/core into two copies.
  optimizeDeps: {
    include: [
      'alert-dialog', 'button', 'checkbox', 'collapsible', 'combobox', 'dialog', 'drawer', 'input', 'menu', 'meter', 'popover', 'radio',
      'segmented-control', 'select', 'slider', 'switch', 'tabs', 'textarea', 'toast', 'toggle', 'tooltip',
    ].map((entry) => `@ui-sdk/react/${entry}`),
  },
  // On Vercel (VERCEL=1 during its build), Nitro packages the app as Vercel functions; on the Mac, scripts/serve.ts serves dist/.
  plugins: [devtools(), tailwindcss(), tanstackStart(), ...(process.env.VERCEL ? [nitro(VERCEL_NITRO)] : []), viteReact()],
})

export default config
