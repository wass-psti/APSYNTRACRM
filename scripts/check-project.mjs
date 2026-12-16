// Cross-platform equivalent of the original npm check command.
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const operations = [
  {"check":"frontend/board/presentation/subitems.js"},
  {"check":"frontend/tests/revision135-subitems.test.mjs"},
  {
    "check": "frontend/session.js"
  },
  {
    "check": "frontend/data.js"
  },
  {
    "check": "frontend/app.js"
  },
  {
    "check": "frontend/dropdown-manager.js"
  },
  {
    "check": "frontend/dropdown-experience.js"
  },
  {
    "check": "frontend/foreground-overlay.js"
  },
  {
    "check": "frontend/select-experience.js"
  },
  {
    "check": "frontend/action-menu-experience.js"
  },
  {
    "check": "frontend/search-experience.js"
  },
  {
    "check": "frontend/shell-navigation.js"
  },
  {
    "check": "frontend/board/presentation/toolbar-popovers.js"
  },
  {
    "check": "frontend/teams/teams-controller.js"
  },
  {
    "check": "frontend/tradelink-draft-workspace.js"
  },
  {
    "check": "frontend/tests/dropdown-manager.test.mjs"
  },
  {
    "check": "frontend/tests/dropdown-experience.test.mjs"
  },
  {
    "fm1": true
  },
  {
    "check": "frontend/tests/board-overhaul-experience.test.mjs"
  },
  {
    "check": "scripts/cp-crm-boards-overhaul-01-browser.mjs"
  },
  {
    "check": "frontend/tests/cp-crm-item-details-overlay-01.test.mjs"
  },
  {
    "check": "scripts/cp-crm-item-details-overlay-01-browser.mjs"
  },
  {
    "check": "frontend/tests/cp-crm-boards-uiverse-overhaul-02.test.mjs"
  },
  {
    "check": "frontend/tests/cp-crm-boards-uiverse-overhaul-03.test.mjs"
  },
  {
    "check": "frontend/tests/cp-crm-overview-redesign-01.test.mjs"
  },
  {
    "check": "frontend/tests/cp-crm-ui-restore-01.test.mjs"
  },
  {
    "check": "scripts/cp-crm-ui-restore-01-browser.mjs"
  },
  {
    "check": "scripts/cp-crm-ui-restore-01-boards-browser.mjs"
  },
  {
    "check": "scripts/cp-crm-ui-restore-01-mobile-browser.mjs"
  },
  {
    "check": "frontend/mobile-home.js"
  },
  {
    "check": "frontend/tests/mobile-home.test.mjs"
  },
  {
    "check": "scripts/cp-mobile-workspace-switch-01-browser.mjs"
  },
  {
    "check": "scripts/fixtures/cp-mobile-workspace-switch-01-harness.js"
  },
  {
    "check": "frontend/fueltrans/app.js"
  },
  {
    "check": "frontend/fueltrans/workflow-domain.js"
  },
  {
    "check": "frontend/fueltrans/analytics-domain.js"
  },
  {
    "check": "frontend/fueltrans/lifecycle-export.js"
  },
  {
    "check": "frontend/fueltrans/report-pdf.js"
  },
  {
    "check": "frontend/tests/fueltrans-m7-acceptance.test.mjs"
  },
  {
    "check": "frontend/tests/fueltrans-workflow04-disposable.test.mjs"
  },
  {
    "check": "scripts/cp-ft-ui06-two-session.mjs"
  },
  {
    "check": "scripts/cp-ft-ui07-real-browser.mjs"
  },
  {
    "check": "scripts/cp-ft-ui09-browser.mjs"
  },
  {
    "check": "frontend/fueltrans/ticket-create16.js"
  },
  {
    "check": "scripts/cp-ft-ui08-browser.mjs"
  },
  {
    "check": "frontend/fueltrans/ticket-domain.js"
  },
  {
    "shellCheck": "scripts/cp-ft-ui06-gotrue-postgrest.sh"
  },
  {
    "check": "scripts/verify-migration-source-manifest.mjs"
  },
  {
    "run": "scripts/verify-migration-source-manifest.mjs"
  },
  {
    "check": "frontend/intracom-host.js"
  },
  {
    "check": "frontend/apps/Intracom/ui/components.js"
  },
  {
    "check": "frontend/apps/Intracom/ui/IntracomApp.js"
  },
  {
    "check": "frontend/apps/Intracom/ui/mount.js"
  },
  {
    "check": "frontend/tests/intracom-react-foundation.test.mjs"
  },
  {
    "check": "frontend/tests/fixtures/intracom-react-foundation.js"
  },
  {
    "check": "scripts/cp-intracom-ui-01-browser.mjs"
  },
  {
    "check": "frontend/react/host/mount-react-host.js"
  },
  {
    "check": "frontend/tests/react-host-contract.test.mjs"
  },
  {
    "check": "frontend/chatroom-route.js"
  },
  {
    "check": "frontend/chatroom-host.js"
  },
  {
    "check": "scripts/build-chatroom-react-host.mjs"
  },
  {
    "check": "frontend/tests/chatroom-foundation.test.mjs"
  },
  {
    "check": "frontend/apps/Intracom/command-recovery.js"
  },
  {
    "check": "frontend/tests/intracom-command-recovery.test.mjs"
  },
  {
    "check": "frontend/apps/Intracom/ui/NativePortal.js"
  },
  {
    "check": "frontend/apps/Intracom/attachments.js"
  },
  {
    "check": "frontend/apps/Intracom/ui/AttachmentPanel.js"
  },
  {
    "check": "frontend/tests/intracom-attachments.test.mjs"
  },
  {
    "check": "scripts/intracom-attachments-01a-browser.mjs"
  },
  {
    "check": "scripts/intracom-attachments-01a-browser-page.js"
  },
  {
    "check": "frontend/apps/Intracom/native-portal.js"
  },
  {
    "check": "frontend/apps/Intracom/contracts.js"
  },
  {
    "check": "frontend/tests/intracom-ui-05a.test.mjs"
  },
  {
    "check": "scripts/intracom-native-gotrue.mjs"
  },
  {
    "check": "frontend/tradelink-react-host.js"
  },
  {
    "check": "frontend/apps/TradeLink/ui/TradeLinkApp.js"
  },
  {
    "check": "frontend/apps/TradeLink/ui/mount.js"
  },
  {
    "check": "scripts/build-tradelink-react-host.mjs"
  },
  {
    "check": "scripts/cp-tl-react-02a-browser.mjs"
  },
  {
    "check": "frontend/tests/tradelink-react-02a.test.mjs"
  },
  {
    "check": "frontend/tests/tradelink-save-recovery.test.mjs"
  },
  {
    "check": "frontend/global-search-react-host.js"
  },
  {
    "check": "scripts/build-global-search-react-host.mjs"
  }
];

function execute(program, args) {
  return spawnSync(program, args, { cwd: root, stdio: "inherit", shell: false });
}
function requireSuccess(result, label) {
  if (result.error || result.status !== 0) {
    console.error(`[check] Failed: ${label}`, result.error?.message ?? result.signal ?? "");
    process.exit(result.status || 1);
  }
}
function nodeCheck(file) {
  requireSuccess(execute(process.execPath, ["--check", file]), file);
}
function checkShell(file) {
  const candidates = ["sh"];
  if (process.platform === "win32") {
    candidates.push("bash");
    for (const base of [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs")]) {
      if (!base) continue;
      const gitSh = join(base, "Git", "bin", "sh.exe");
      if (existsSync(gitSh)) candidates.push(gitSh);
    }
  }
  for (const executable of candidates) {
    // Probe availability first; never treat a shell syntax failure as a missing shell.
    const probe = spawnSync(executable, ["-c", "exit 0"], { cwd: root, stdio: "ignore", shell: false });
    if (probe.error || probe.status !== 0) continue;
    requireSuccess(execute(executable, ["-n", file]), file);
    return true;
  }
  if (process.platform !== "win32") {
    console.error(`[check] POSIX shell required to validate ${file}`);
    process.exit(1);
  }
  console.warn(`[check] SKIPPED shell syntax only: ${file} (install Git for Windows or expose sh on PATH).`);
  return false;
}
let syntaxCount = 0;
let shellSkipped = false;
for (const operation of operations) {
  if (operation.check) {
    nodeCheck(operation.check);
    syntaxCount++;
  } else if (operation.fm1) {
    for (const dir of ["frontend/fm1", "frontend/fm1/domain"]) {
      const files = readdirSync(resolve(root, dir), { withFileTypes: true })
        .filter(entry => entry.isFile() && entry.name.endsWith(".js"))
        .map(entry => entry.name).sort();
      if (!files.length) throw new Error(`No JavaScript files found in ${dir}`);
      for (const file of files) {
        nodeCheck(`${dir}/${file}`);
        syntaxCount++;
      }
    }
  } else if (operation.run) {
    requireSuccess(execute(process.execPath, [operation.run]), operation.run);
  } else if (operation.shellCheck) {
    if (!checkShell(operation.shellCheck)) shellSkipped = true;
  }
}
console.log(`[check] Passed ${syntaxCount} JavaScript syntax checks and migration manifest verification.${shellSkipped ? " One POSIX shell syntax check was skipped." : " POSIX shell syntax check passed."}`);
