[Setup]
AppName=纳英特M4e代码编写系统
AppVerName=纳英特M4e代码编写系统
AppVersion=3.2.2
DefaultDirName={localappdata}\Programs\nanotech-m4e-code-writer
DefaultGroupName=纳英特M4e代码编写系统
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
DisableDirPage=no
AllowNoIcons=yes
OutputDir=C:\Users\19577\Desktop\Nanotech M4e Automation Code Writing\dist
OutputBaseFilename=纳英特M4e代码编写系统安装程序
SetupIconFile=C:\Users\19577\Desktop\Nanotech M4e Automation Code Writing\tools\icon.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
UninstallDisplayIcon={app}\纳英特M4e代码编写系统.exe
UninstallDisplayName=纳英特M4e代码编写系统

[Languages]
Name: "chs"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[Files]
Source: "C:\Users\19577\Desktop\Nanotech M4e Automation Code Writing\dist\desktop\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autodesktop}\纳英特M4e代码编写系统"; Filename: "{app}\纳英特M4e代码编写系统.exe"
Name: "{group}\纳英特M4e代码编写系统"; Filename: "{app}\纳英特M4e代码编写系统.exe"

[Run]
Filename: "{app}\纳英特M4e代码编写系统.exe"; Description: "立即运行"; Flags: nowait postinstall skipifsilent