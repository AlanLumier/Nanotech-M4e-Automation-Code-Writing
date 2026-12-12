// 纳英特 M4e 代码编写系统安装器（单文件，自解压）
// 编译：csc /target:winexe /win32icon:tools\icon.ico /resource:payload.zip,payload.zip /resource:terms.txt,terms.txt ...
// 支持 /S 静默安装（M4E_INSTALL_DIR 可指定目录），/U 卸载。
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using Microsoft.Win32;

static class Installer
{
    const string AppName = "纳英特M4e代码编写系统";
    const string AppExe = "纳英特M4e代码编写系统.exe";
    const string Version = "3.3.3";
    const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\M4eCodeWriter";

    static readonly string LogPath = Path.Combine(Path.GetTempPath(), "m4e-install.log");

    static void Log(string message)
    {
        try { File.AppendAllText(LogPath, DateTime.Now.ToString("HH:mm:ss") + " " + message + Environment.NewLine); }
        catch { }
    }

    static string DefaultDir()
    {
        try
        {
            string beside = Path.GetDirectoryName(Application.ExecutablePath);
            if (!string.IsNullOrEmpty(beside)) return Path.Combine(beside, "M4eApp");
        }
        catch { }
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "nanotech-m4e-code-writer");
    }

    static string InstallDir()
    {
        string env = Environment.GetEnvironmentVariable("M4E_INSTALL_DIR");
        return string.IsNullOrEmpty(env) ? DefaultDir() : env;
    }

    static byte[] ReadResource(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null) throw new InvalidOperationException("缺少内置资源：" + name);
            using (MemoryStream ms = new MemoryStream())
            {
                s.CopyTo(ms);
                return ms.ToArray();
            }
        }
    }

    static void KillRunning()
    {
        int self = Process.GetCurrentProcess().Id;
        try
        {
            foreach (Process p in Process.GetProcesses())
            {
                try
                {
                    if (p.Id == self) continue;
                    string name = p.ProcessName;
                    bool target = string.Equals(name, AppName, StringComparison.Ordinal)
                        || name.StartsWith("Uninstall " + AppName, StringComparison.Ordinal)
                        || string.Equals(name, "Uninstall", StringComparison.OrdinalIgnoreCase);
                    if (target)
                    {
                        p.Kill();
                        p.WaitForExit(3000);
                    }
                }
                catch { }
            }
        }
        catch { }
    }

    // 先把内嵌 zip 落到临时文件，避免整包进内存；再按字节进度解压
    static void InstallCore(string dir, Action<int, string> report)
    {
        KillRunning();
        if (Directory.Exists(dir))
        {
            // 防止误选源码/项目目录导致整个目录被删除
            bool looksLikeSource = File.Exists(Path.Combine(dir, "index.html"))
                || File.Exists(Path.Combine(dir, "package.json"))
                || Directory.Exists(Path.Combine(dir, ".git"));
            if (looksLikeSource) throw new InvalidOperationException("安装目录不能是源码或项目目录，请新建一个空文件夹后再安装。");
            Directory.Delete(dir, true);
        }
        Directory.CreateDirectory(dir);
        string tempZip = Path.Combine(dir, ".m4e-payload-" + Guid.NewGuid().ToString("N") + ".zip");
        try
        {
            if (report != null) report(0, "正在准备安装包（首次读取约需几秒）…");
            using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            using (FileStream fs = new FileStream(tempZip, FileMode.Create, FileAccess.Write))
            {
                if (res == null) throw new InvalidOperationException("安装载荷缺失");
                res.CopyTo(fs);
            }
            long total = 0;
            using (ZipArchive zip = ZipFile.OpenRead(tempZip))
            {
                foreach (ZipArchiveEntry e in zip.Entries) total += e.Length;
                long written = 0;
                int lastPercent = -1;
                foreach (ZipArchiveEntry entry in zip.Entries)
                {
                    string target = Path.Combine(dir, entry.FullName.Replace('/', '\\'));
                    if (entry.FullName.EndsWith("/")) { Directory.CreateDirectory(target); continue; }
                    string parent = Path.GetDirectoryName(target);
                    if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
                    if (File.Exists(target)) File.SetAttributes(target, FileAttributes.Normal);
                    using (Stream input = entry.Open())
                    using (FileStream output = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None))
                    {
                        byte[] buffer = new byte[1024 * 1024];
                        int read;
                        while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
                        {
                            output.Write(buffer, 0, read);
                            written += read;
                            int percent = total > 0 ? (int)(written * 100 / total) : 100;
                            if (percent != lastPercent && report != null)
                            {
                                lastPercent = percent;
                                report(percent, entry.FullName);
                            }
                        }
                    }
                }
            }
        }
        finally
        {
            try { File.Delete(tempZip); } catch { }
        }
    }

    static void CreateShortcuts(string dir)
    {
        string exe = Path.Combine(dir, AppExe);
        if (!File.Exists(exe)) throw new FileNotFoundException("主程序未解压成功", exe);
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        object shell = Activator.CreateInstance(shellType);
        try
        {
            string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName);
            Directory.CreateDirectory(startMenu);
            string[] links = { Path.Combine(desktop, AppName + ".lnk"), Path.Combine(startMenu, AppName + ".lnk") };
            foreach (string link in links)
            {
                object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { link });
                shortcut.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { exe });
                shortcut.GetType().InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { dir });
                shortcut.GetType().InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { AppName + " V3.3.3" });
                shortcut.GetType().InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
        }
        finally
        {
            if (shell != null && Marshal.IsComObject(shell)) Marshal.ReleaseComObject(shell);
        }
    }

    static void WriteUninstallEntry(string dir)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallKey))
        {
            key.SetValue("DisplayName", AppName + " V3.3.3");
            key.SetValue("DisplayVersion", Version);
            key.SetValue("Publisher", "AlanLumier");
            key.SetValue("InstallLocation", dir);
            key.SetValue("DisplayIcon", Path.Combine(dir, AppExe));
            key.SetValue("UninstallString", "\"" + Path.Combine(dir, "uninstall.bat") + "\"");
            key.SetValue("NoModify", 1, RegistryValueKind.DWord);
            key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
        }
        string bat = "@echo off\r\n" +
            "taskkill /F /IM \"" + AppExe + "\" >nul 2>nul\r\n" +
            "timeout /t 1 >nul\r\n" +
            "reg delete \"HKCU\\" + UninstallKey + "\" /f >nul 2>nul\r\n" +
            "del /f /q \"%USERPROFILE%\\Desktop\\" + AppName + ".lnk\" >nul 2>nul\r\n" +
            "rmdir /s /q \"%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\" + AppName + "\" >nul 2>nul\r\n" +
            "rmdir /s /q \"" + dir + "\"\r\n";
        File.WriteAllText(Path.Combine(dir, "uninstall.bat"), bat, Encoding.GetEncoding(936));
    }

    static int SilentInstall()
    {
        try
        {
            Log("静默安装开始，目标=" + InstallDir());
            string dir = InstallDir();
            InstallCore(dir, null);
            Log("解压完成");
            try { CreateShortcuts(dir); } catch (Exception e) { Log("快捷方式失败（忽略）：" + e.Message); }
            try { WriteUninstallEntry(dir); } catch (Exception e) { Log("卸载信息失败（忽略）：" + e.Message); }
            Log("静默安装完成");
            return 0;
        }
        catch (Exception err)
        {
            Log("失败：" + err);
            File.WriteAllText(Path.Combine(Path.GetTempPath(), "m4e-install-error.txt"), err.ToString());
            return 1;
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool silent = Array.Exists(args, a => string.Equals(a, "/S", StringComparison.OrdinalIgnoreCase));
        bool uninstall = Array.Exists(args, a => string.Equals(a, "/U", StringComparison.OrdinalIgnoreCase));
        Log("启动 args=" + string.Join(" ", args) + " silent=" + silent);
        if (uninstall) { try { Process.Start(Path.Combine(InstallDir(), "uninstall.bat")); } catch { } return 0; }
        if (silent) return SilentInstall();
        Application.ThreadException += (s, e) => Log("UI 异常：" + e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (s, e) => Log("未处理异常：" + e.ExceptionObject);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new SetupForm());
        return 0;
    }

    sealed class SetupForm : Form
    {
        readonly Panel licensePage = new Panel();
        readonly Panel pathPage = new Panel();
        readonly Panel installPage = new Panel();
        readonly Panel donePage = new Panel();
        readonly RichTextBox terms = new RichTextBox();
        readonly Button agree = new Button();
        readonly CheckBox agreeCheck = new CheckBox();
        readonly TextBox pathBox = new TextBox();
        readonly ProgressBar bar = new ProgressBar();
        readonly Label status = new Label();
        bool installing;

        public SetupForm()
        {
            Text = AppName + " V3.3.3 安装";
            ClientSize = new Size(680, 560);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(244, 246, 249);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }
            BuildLicense();
            BuildPath();
            BuildInstall();
            BuildDone();
            Controls.Add(licensePage);
            Controls.Add(pathPage);
            Controls.Add(installPage);
            Controls.Add(donePage);
            ShowPage(pathPage);
        }

        void ShowPage(Panel page)
        {
            foreach (Control c in Controls) if (c is Panel) c.Visible = false;
            page.Visible = true;
        }

        static Label Title(string text, int y)
        {
            return new Label { Text = text, Font = new Font("Microsoft YaHei UI", 14F, FontStyle.Bold), AutoSize = true, Left = 24, Top = y, ForeColor = Color.FromArgb(17, 24, 39) };
        }

        void BuildLicense()
        {
            licensePage.Dock = DockStyle.Fill;
            licensePage.Controls.Add(Title("服务条款", 18));
            terms.Left = 24; terms.Top = 58; terms.Width = 632; terms.Height = 380;
            terms.ReadOnly = true; terms.BorderStyle = BorderStyle.FixedSingle; terms.Font = new Font("Microsoft YaHei UI", 9F);
            terms.BackColor = Color.White;
            try { terms.Text = Encoding.UTF8.GetString(ReadResource("terms.txt")); } catch { terms.Text = "服务条款读取失败"; }
            licensePage.Controls.Add(terms);
            Label hint = new Label { Text = "请阅读条款；同意后勾选下方复选框继续", Left = 24, Top = 446, AutoSize = true, ForeColor = Color.FromArgb(107, 114, 128) };
            licensePage.Controls.Add(hint);
            agreeCheck.Text = "我已阅读并同意《服务条款》";
            agreeCheck.Left = 24; agreeCheck.Top = 480; agreeCheck.Width = 340; agreeCheck.AutoSize = true;
            agreeCheck.CheckedChanged += (s, e) => { agree.Enabled = agreeCheck.Checked; };
            licensePage.Controls.Add(agreeCheck);
            agree.Text = "下一步"; agree.Width = 150; agree.Height = 34; agree.Left = 506; agree.Top = 476;
            agree.Enabled = false;
            agree.Click += (s, e) => { ShowPage(pathPage); };
            Button cancel = new Button { Text = "退出", Width = 90, Height = 34, Left = 400, Top = 476 };
            cancel.Click += (s, e) => Close();
            licensePage.Controls.Add(agree);
            licensePage.Controls.Add(cancel);
        }

        void BuildPath()
        {
            pathPage.Dock = DockStyle.Fill;
            pathPage.Controls.Add(Title("选择安装位置", 18));
            pathBox.Left = 24; pathBox.Top = 70; pathBox.Width = 530; pathBox.Text = DefaultDir();
            Button browse = new Button { Text = "浏览...", Left = 562, Top = 68, Width = 94, Height = 28 };
            browse.Click += (s, e) =>
            {
                using (FolderBrowserDialog dlg = new FolderBrowserDialog())
                {
                    dlg.SelectedPath = pathBox.Text;
                    if (dlg.ShowDialog(this) == DialogResult.OK) pathBox.Text = dlg.SelectedPath;
                }
            };
            pathPage.Controls.Add(pathBox);
            pathPage.Controls.Add(browse);
            Button next = new Button { Text = "开始安装", Left = 506, Top = 480, Width = 150, Height = 34 };
            next.Click += (s, e) => { ShowPage(installPage); StartInstall(); };
            Button back = new Button { Text = "上一步", Left = 400, Top = 480, Width = 90, Height = 34 };
            back.Visible = false;
            pathPage.Controls.Add(next);
            pathPage.Controls.Add(back);
        }

        void BuildInstall()
        {
            installPage.Dock = DockStyle.Fill;
            installPage.Controls.Add(Title("正在安装", 18));
            bar.Left = 24; bar.Top = 90; bar.Width = 632; bar.Height = 22;
            status.Left = 24; status.Top = 124; status.Width = 632; status.Height = 40; status.AutoEllipsis = true;
            installPage.Controls.Add(bar);
            installPage.Controls.Add(status);
        }

        void BuildDone()
        {
            donePage.Dock = DockStyle.Fill;
            donePage.Controls.Add(Title("安装完成", 24));
            Label text = new Label
            {
                Text = "程序已安装，可在桌面或开始菜单打开「" + AppName + "」。",
                Left = 24, Top = 80, Width = 620, Height = 50, Font = new Font("Microsoft YaHei UI", 10F)
            };
            donePage.Controls.Add(text);
            Button open = new Button { Text = "完成", Left = 506, Top = 480, Width = 150, Height = 34 };
            open.Click += (s, e) => Close();
            Button run = new Button { Text = "立即运行", Left = 400, Top = 480, Width = 90, Height = 34 };
            run.Click += (s, e) =>
            {
                try { Process.Start(Path.Combine(pathBox.Text, AppExe)); } catch { }
                Close();
            };
            donePage.Controls.Add(open);
            donePage.Controls.Add(run);
        }

        void StartInstall()
        {
            if (installing) return;
            installing = true;
            string dir = pathBox.Text.Trim();
            if (dir.Length == 0)
            {
                MessageBox.Show(this, "请选择安装位置", AppName);
                ShowPage(pathPage);
                installing = false;
                return;
            }
            Log("GUI 开始安装，目标=" + dir);
            bar.Style = ProgressBarStyle.Marquee;
            bar.MarqueeAnimationSpeed = 24;
            status.Text = "正在准备安装包…";
            System.Threading.Thread worker = new System.Threading.Thread(() =>
            {
                try
                {
                    InstallCore(dir, (percent, name) =>
                    {
                        try
                        {
                            BeginInvoke((Action)(() =>
                            {
                                if (bar.Style != ProgressBarStyle.Continuous)
                                {
                                    bar.Style = ProgressBarStyle.Continuous;
                                    bar.Value = 0;
                                }
                                bar.Value = Math.Min(100, Math.Max(0, percent));
                                status.Text = "正在解压：" + name;
                            }));
                        }
                        catch { }
                    });
                    Log("解压完成");
                    BeginInvoke((Action)(() => { status.Text = "正在创建快捷方式…"; }));
                    try { CreateShortcuts(dir); Log("快捷方式完成"); }
                    catch (Exception shortcutErr) { Log("快捷方式失败（忽略）：" + shortcutErr.Message); }
                    try { WriteUninstallEntry(dir); Log("卸载信息完成"); }
                    catch (Exception regErr) { Log("卸载信息失败（忽略）：" + regErr.Message); }
                    Log("安装完成");
                    BeginInvoke((Action)(() =>
                    {
                        bar.Style = ProgressBarStyle.Continuous;
                        bar.Value = 100;
                        status.Text = "安装完成";
                        installing = false;
                        ShowPage(donePage);
                    }));
                }
                catch (Exception err)
                {
                    Log("GUI 安装失败：" + err);
                    string log = Path.Combine(Path.GetTempPath(), "m4e-install-error.txt");
                    try { File.WriteAllText(log, err.ToString()); } catch { }
                    try
                    {
                        BeginInvoke((Action)(() =>
                        {
                            installing = false;
                            MessageBox.Show(this, "安装失败：" + err.Message + "\n\n详细信息：" + log, AppName);
                            ShowPage(pathPage);
                        }));
                    }
                    catch { }
                }
            });
            worker.IsBackground = true;
            worker.Start();
        }
    }
}
