param(
  [Parameter(Mandatory = $true)]
  [string]$ItchUser,
  [string]$GameSlug = "faceroll",
  [string]$Version = "1.0.0"
)

$ErrorActionPreference = "Stop"
$projRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..\..")
Set-Location $projRoot

Write-Host "1/2 构建生产包 dist/ ..."
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "2/2 使用 butler 推送至 itch.io ($ItchUser/$GameSlug`:html) ..."
butler push "$projRoot\dist" "$ItchUser/$GameSlug`:html" --userversion $Version
Write-Host "推送完成！请前往 itch.io Edit game 页面确认 Kind=HTML 且勾选 Playable in browser 并保存。"
