@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==========================================
echo   行迹 · 重新生成 index.html
echo ==========================================
echo.
node src\_build.js
if errorlevel 1 (
  echo.
  echo [失败] 检查 Node.js 是否安装：node --version
) else (
  echo.
  echo [完成] 三个 index*.html 已更新，双击 index.html 看效果
)
echo.
pause
