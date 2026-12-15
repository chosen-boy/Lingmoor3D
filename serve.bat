@echo off
chcp 65001 >nul
echo ============================================
echo   灵眸文档站 - 本地预览
echo   修改 docs\ 下的 md 文件后会自动刷新
echo ============================================
if not exist ".venv" (
    python -m venv .venv
)
call .venv\Scripts\activate.bat
python -m pip install -q -r requirements.txt
python -m mkdocs serve
pause
