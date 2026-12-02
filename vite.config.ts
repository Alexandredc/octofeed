import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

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
  plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
})

export default config
