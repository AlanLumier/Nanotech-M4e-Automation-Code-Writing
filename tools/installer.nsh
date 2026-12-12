; 安装前强制结束旧版主程序与卸载器，避免 NSIS 写入卸载器时报「不能打开要写入的文件」
!macro customInit
  nsExec::Exec 'taskkill /F /IM "Uninstall 纳英特M4e代码编写系统.exe"'
  nsExec::Exec 'taskkill /F /IM "纳英特M4e代码编写系统.exe"'
!macroend
