@echo off
setlocal
set "TARGET=%LOCALAPPDATA%\纳英特M4e代码编写系统"
if not exist "%TARGET%" (
    echo 未找到安装目录，可能已经卸载。
    pause
    exit /b 0
)
choice /c YN /m "确认卸载纳英特M4e代码编写系统？本地保存的参数与方案将一并删除"
if errorlevel 2 exit /b 0
rmdir /s /q "%TARGET%"
del /q "%USERPROFILE%\Desktop\纳英特M4e代码编写系统.lnk" 2>nul
echo 已卸载。
pause
exit /b 0
