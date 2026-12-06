# 一键部署到 Hugging Face Space
# 用法：右键这个文件 →「使用 PowerShell 运行」，或者在终端里
#   powershell -ExecutionPolicy Bypass -File .\一键部署.ps1

$ErrorActionPreference = "Stop"
chcp 65001 > $null
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"

Write-Host ""
Write-Host "  行迹 · 一键部署到 Hugging Face" -ForegroundColor Cyan
Write-Host "  需要：HF 账号 + Access Token（Write 权限）"
Write-Host ""

# 找 Python
$py = $null
foreach ($cand in @("python", "py", "python3")) {
  $cmd = Get-Command $cand -ErrorAction SilentlyContinue
  if ($cmd) { $py = $cmd.Source; break }
}
if (-not $py) {
  Write-Host "没有找到 Python。" -ForegroundColor Red
  Write-Host "去 https://www.python.org/downloads/ 装一个，安装时勾选 Add Python to PATH，然后重新运行本脚本。"
  Read-Host "按回车退出"
  exit 1
}

Write-Host "使用 Python：$py"
& $py -m pip install --quiet --disable-pip-version-check huggingface_hub
if ($LASTEXITCODE -ne 0) {
  Write-Host "装 huggingface_hub 失败，检查网络后重试。" -ForegroundColor Red
  Read-Host "按回车退出"
  exit 1
}

Push-Location $PSScriptRoot
try {
  & $py ".\deploy.py"
} finally {
  Pop-Location
}

Write-Host ""
Read-Host "按回车关闭窗口"
