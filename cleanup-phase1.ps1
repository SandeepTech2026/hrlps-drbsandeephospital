# Tidies the project after the Phase 1 clean-up (2026-11-30).
#
# It MOVES old files that are no longer used into  _backups\removed-phase1\
# keeping their folder structure. Nothing is deleted: to undo, move a file or
# folder back to where it was.
#
# What is moved:
#   1. Old copies of other departments' pages inside each role app. They are
#      already blocked ("This page is not available") and nothing links to them.
#   2. Old Docker files, replaced by the  deploy\  folder.
#   3. Stray one-off scripts and .sql files left at the project root and in
#      apps\api (including cleanup.sql, which empties the Patient table).
#
# What is NOT touched: the hidden Phase 2 modules (admissions, operation
# theatre, accounts, HR, insurance, notifications, owner leakage). They stay
# for later work.
#
# How to run (from the project folder, with the apps stopped):
#   See what would be moved, without moving anything:
#       powershell -ExecutionPolicy Bypass -File cleanup-phase1.ps1 -Preview
#   Move the files:
#       powershell -ExecutionPolicy Bypass -File cleanup-phase1.ps1

param([switch]$Preview)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$dest = Join-Path $root '_backups\removed-phase1'

# 1. Leftover page folders (relative to the project folder).
$folders = @(
  'apps\reception-web\src\app\dashboard\accounts',
  'apps\reception-web\src\app\dashboard\consultations',
  'apps\reception-web\src\app\dashboard\reports',
  'apps\reception-web\src\app\dashboard\settings',
  'apps\doctor-web\src\app\dashboard\accounts',
  'apps\doctor-web\src\app\dashboard\consultations',
  'apps\doctor-web\src\app\dashboard\lab',
  'apps\doctor-web\src\app\dashboard\op',
  'apps\doctor-web\src\app\dashboard\pharmacy',
  'apps\doctor-web\src\app\dashboard\reports',
  'apps\doctor-web\src\app\dashboard\settings',
  'apps\pharmacy-web\src\app\dashboard\accounts',
  'apps\pharmacy-web\src\app\dashboard\consultations',
  'apps\pharmacy-web\src\app\dashboard\lab',
  'apps\pharmacy-web\src\app\dashboard\op',
  'apps\pharmacy-web\src\app\dashboard\patient',
  'apps\pharmacy-web\src\app\dashboard\reports',
  'apps\pharmacy-web\src\app\dashboard\settings',
  'apps\lab-web\src\app\dashboard\accounts',
  'apps\lab-web\src\app\dashboard\consultations',
  'apps\lab-web\src\app\dashboard\op',
  'apps\lab-web\src\app\dashboard\patient',
  'apps\lab-web\src\app\dashboard\pharmacy',
  'apps\lab-web\src\app\dashboard\reports',
  'apps\lab-web\src\app\dashboard\settings',
  'apps\admin-web\src\app\dashboard\consultations'
)

# 2. Old Docker files and one named stray script.
$files = @(
  'docker-compose.yml',
  'apps\api\Dockerfile',
  'apps\admin-web\Dockerfile',
  'apps\api\src\check.ts'
)

# 3. Stray scripts, looked for in the project folder and in apps\api only
#    (never inside src, prisma, deploy or node_modules).
$strayPatterns = @('*.sql', 'fix.js', 'query*.ts', 'get_token.ts', 'test_workflow.ts', 'seed_medicines.ts', 'seed-beds.js')
foreach ($dir in @($root, (Join-Path $root 'apps\api'))) {
  foreach ($pattern in $strayPatterns) {
    foreach ($item in @(Get-ChildItem -LiteralPath $dir -Filter $pattern -File -ErrorAction SilentlyContinue)) {
      $files += $item.FullName.Substring($root.Length + 1)
    }
  }
}

$moved = 0
$missing = 0
foreach ($relative in ($folders + $files)) {
  $source = Join-Path $root $relative
  if (-not (Test-Path -LiteralPath $source)) {
    $missing++
    continue
  }
  $target = Join-Path $dest $relative
  if ($Preview) {
    Write-Host "would move  $relative"
  } else {
    if (Test-Path -LiteralPath $target) {
      Write-Host "skipped (already in the backup folder)  $relative"
      continue
    }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    Move-Item -LiteralPath $source -Destination $target
    Write-Host "moved  $relative"
  }
  $moved++
}

Write-Host ''
if ($Preview) {
  Write-Host "$moved item(s) would be moved to _backups\removed-phase1. $missing listed item(s) are not present. Nothing was changed."
} else {
  Write-Host "$moved item(s) moved to _backups\removed-phase1. $missing listed item(s) were not present."
  Write-Host 'Start the apps again as usual. If anything is missing, move it back from that folder.'
}
