@echo off
chcp 65001 >nul
echo ============================================
echo   灵眸文档站 - 构建静态站点
echo ============================================
if not exist ".venv" (
    echo [1/3] 创建虚拟环境...
    python -m venv .venv
)
call .venv\Scripts\activate.bat
echo [2/3] 安装依赖...
python -m pip install -q -r requirements.txt
echo [3/3] 构建中...
python -m mkdocs build --clean
echo.
echo 构建完成，产物目录：site\
echo 可将 site\ 内容推送到 gh-pages 分支，或用 Nginx 指向该目录。
pause
