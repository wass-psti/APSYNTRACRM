import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "frontend/apps/Intracom/ui/generated/**",
      "frontend/apps/MaterialSourcing/ui/generated/**",
      "frontend/apsyntra-styles.bundle.css",
    ],
  },
  {
    files: [
      "frontend/fm1/**/*.js",
      "frontend/tests/fm1-*.test.mjs",
      "scripts/fm1-browser-acceptance.mjs",
      "vite.config.js",
      "frontend/apps/Intracom/ui/**/*.js",
      "frontend/react/host/mount-react-host.js",
      "frontend/tests/react-host-contract.test.mjs",
      "frontend/global-search.js",
      "frontend/global-search-react-host.js",
      "frontend/apps/CrmShell/ui/mount.js",
      "frontend/tests/global-search-react-host.test.mjs",
      "scripts/build-global-search-react-host.mjs",
      "scripts/cp-crm-global-search-02a-browser.mjs",
      "frontend/tests/intracom-react-foundation.test.mjs",
      "frontend/tests/fixtures/intracom-react-foundation.js",
      "scripts/cp-intracom-ui-01-browser.mjs",
      "frontend/tradelink/draft-recovery-*.js",
      "frontend/tests/tradelink-recovery-controller.test.mjs",
      "frontend/tests/tradelink-save-recovery.test.mjs",
      "scripts/cp-tl-autosave-05-browser.mjs",
      "frontend/apps/TimeTracker/ui/components/TimeTrackerLog*.js",
      "frontend/tests/cp-crm-fe-mod-01e2-log-react.test.mjs",
      "scripts/cp-crm-fe-mod-01e2-worker-browser.mjs",
      "frontend/apps/MaterialSourcing/ui/**/*.js",
      "frontend/material-sourcing-react-host.js",
      "scripts/build-material-registry-react-host.mjs",
      "scripts/cp-crm-fe-mod-02a-worker-browser.mjs",
      "frontend/tests/material-sourcing-react-host.test.mjs",
      "frontend/tests/cp-crm-fe-mod-02a-react.test.mjs",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
    },
  },
];
