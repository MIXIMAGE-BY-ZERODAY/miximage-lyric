$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

Write-Host '[1/3] Building production bundle with Vite...' -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Vite build failed (exit $LASTEXITCODE)" }

$distDir = Join-Path $projectRoot 'dist'
Copy-Item (Join-Path $distDir 'index.html') (Join-Path $distDir '404.html') -Force

$remoteUrl = (git remote get-url origin).Trim()
if (-not $remoteUrl) { throw 'Git remote origin is not configured.' }

Write-Host '[2/3] Preparing gh-pages worktree...' -ForegroundColor Cyan
$tempDir = Join-Path $env:TEMP ("gh-pages-" + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

try {
  Copy-Item -Path (Join-Path $distDir '*') -Destination $tempDir -Recurse -Force
  if (Test-Path (Join-Path $distDir '.nojekyll')) {
    Copy-Item -Path (Join-Path $distDir '.nojekyll') -Destination $tempDir -Force
  }

  Set-Location $tempDir
  git init -b gh-pages | Out-Null
  git config user.name 'MIXIMAGE-BY-ZERODAY'
  git config user.email 'miximage.art@gmail.com'
  git add -A
  git commit -m 'deploy: publish miximage-lyric to gh-pages (lyric.miximage.shop)' | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "git commit failed (exit $LASTEXITCODE)" }

  Write-Host '[3/3] Pushing to GitHub Pages (gh-pages branch)...' -ForegroundColor Cyan
  git -c http.sslBackend=openssl push --force $remoteUrl gh-pages:gh-pages
  if ($LASTEXITCODE -ne 0) { throw "git push gh-pages failed (exit $LASTEXITCODE)" }

  Write-Host 'Deployed successfully to https://lyric.miximage.shop/' -ForegroundColor Green
} finally {
  Set-Location $projectRoot
  if (Test-Path $tempDir) {
    Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}
