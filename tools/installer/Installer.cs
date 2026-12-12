// 纳英特 M4e 代码编写系统安装器（单文件，自解压）
// 编译：csc /target:winexe /resource:payload.zip,payload.zip /resource:terms.txt,terms.txt ...
// 支持 /S 静默安装（可用环境变量 M4E_INSTALL_DIR 指定目录），/U 卸载。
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
    const string Version = "3.1.0";
    const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\M4eCodeWriter";
    const int SB_VERT = 1;

    [DllImport("user32.dll")] static extern int GetScrollPos(IntPtr hWnd, int bar);
    [DllImport("user32.dll")] static extern bool GetScrollRange(IntPtr hWnd, int bar, out int min, out int max);

    static string DefaultDir()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "Programs", "nanotech-m4e-code-writer");
    }

    static string InstallDir()
    {
        string env = Environment.GetEnvironmentVariable("M4E_INSTALL_DIR");
        return string.IsNullOrEmpty(env) ? DefaultDir() : env;
    }

    static readonly string LogPath = Path.Combine(Path.GetTempPath(), "m4e-install.log");

    static void Log(string message)
    {
        try { File.AppendAllText(LogPath, DateTime.Now.ToString("HH:mm:ss") + " " + message + Environment.NewLine); }
        catch { }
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
        try
        {
            foreach (Process p in Process.GetProcesses())
            {
                try
                {
                    if (p.ProcessName.IndexOf("纳英特", StringComparison.Ordinal) >= 0 ||
                        p.ProcessName.StartsWith("Uninstall", StringComparison.OrdinalIgnoreCase))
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

    static void WriteWithRetry(ZipArchiveEntry entry, string target)
    {
        for (int attempt = 1; ; attempt++)
        {
            try
            {
                using (Stream input = entry.Open())
                using (FileStream output = new FileStream(target, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    input.CopyTo(output);
                }
                return;
            }
            catch (Exception err)
            {
                bool retryable = err is IOException || err is UnauthorizedAccessException;
                if (!retryable || attempt >= 6) throw;
                Log("写入重试 " + attempt + "：" + target + " / " + err.Message);
                System.Threading.Thread.Sleep(700);
            }
        }
    }

    static void ExtractAll(string dir, Action<int, string> progress)
    {
        KillRunning();
        if (Directory.Exists(dir)) Directory.Delete(dir, true);
        Directory.CreateDirectory(dir);
        byte[] zipBytes = ReadResource("payload.zip");
        using (MemoryStream ms = new MemoryStream(zipBytes))
        using (ZipArchive zip = new ZipArchive(ms, ZipArchiveMode.Read))
        {
            int total = zip.Entries.Count;
            int done = 0;
            foreach (ZipArchiveEntry entry in zip.Entries)
            {
                string target = Path.Combine(dir, entry.FullName.Replace('/', '\\'));
                if (entry.FullName.EndsWith("/"))
                {
                    Directory.CreateDirectory(target);
                }
                else
                {
                    string parent = Path.GetDirectoryName(target);
                    if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
                    if (File.Exists(target)) File.SetAttributes(target, FileAttributes.Normal);
                    WriteWithRetry(entry, target);
                }
                done++;
                if (progress != null) progress(done * 100 / Math.Max(1, total), entry.FullName);
            }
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
                object shortcut = shellType.InvokeMember("CreateShortcut",
                    BindingFlags.InvokeMethod, null, shell, new object[] { link });
                shortcut.GetType().InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { exe });
                shortcut.GetType().InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { dir });
                shortcut.GetType().InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { AppName + " " + Version });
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
            key.SetValue("DisplayName", AppName + " V3.1");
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
            ExtractAll(dir, (percent, name) => { if (percent % 20 == 0) Log("解压 " + percent + "% " + name); });
            Log("解压完成");
            try { CreateShortcuts(dir); Log("快捷方式完成"); }
            catch (Exception shortcutErr) { Log("创建快捷方式失败（忽略）：" + shortcutErr.Message); }
            try { WriteUninstallEntry(dir); Log("卸载信息完成"); }
            catch (Exception regErr) { Log("写入卸载信息失败（忽略）：" + regErr.Message); }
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
        readonly TextBox pathBox = new TextBox();
        readonly ProgressBar bar = new ProgressBar();
        readonly Label status = new Label();

        public SetupForm()
        {
            Text = AppName + " V3.1 安装";
            ClientSize = new Size(680, 560);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(244, 246, 249);
            BuildLicense();
            BuildPath();
            BuildInstall();
            BuildDone();
            Controls.Add(licensePage);
            Controls.Add(pathPage);
            Controls.Add(installPage);
            Controls.Add(donePage);
            ShowPage(licensePage);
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
            terms.VScroll += (s, e) => UpdateAgree();
            terms.TextChanged += (s, e) => UpdateAgree();
            licensePage.Controls.Add(terms);
            Label hint = new Label { Text = "请滚动阅读至条款末尾后继续", Left = 24, Top = 446, AutoSize = true, ForeColor = Color.FromArgb(107, 114, 128) };
            licensePage.Controls.Add(hint);
            agree.Text = "同意条款并继续"; agree.Width = 150; agree.Height = 34; agree.Left = 506; agree.Top = 480;
            agree.Enabled = false;
            agree.Click += (s, e) => { ShowPage(pathPage); };
            Button cancel = new Button { Text = "退出", Width = 90, Height = 34, Left = 400, Top = 480 };
            cancel.Click += (s, e) => Close();
            licensePage.Controls.Add(agree);
            licensePage.Controls.Add(cancel);
            Shown += (s, e) => UpdateAgree();
        }

        void UpdateAgree()
        {
            if (!terms.IsHandleCreated) return;
            int min, max;
            GetScrollRange(terms.Handle, SB_VERT, out min, out max);
            int pos = GetScrollPos(terms.Handle, SB_VERT);
            agree.Enabled = max <= 0 || pos >= max - 4;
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
            back.Click += (s, e) => ShowPage(licensePage);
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
            string dir = pathBox.Text.Trim();
            if (dir.Length == 0) { MessageBox.Show(this, "请选择安装位置", AppName); ShowPage(pathPage); return; }
            UseWaitCursor = true;
            try
            {
                ExtractAll(dir, (percent, name) =>
                {
                    bar.Value = Math.Min(100, percent);
                    status.Text = "正在解压：" + name;
                    Application.DoEvents();
                });
                status.Text = "正在创建快捷方式…";
                Application.DoEvents();
                CreateShortcuts(dir);
                WriteUninstallEntry(dir);
                bar.Value = 100;
                status.Text = "安装完成";
                ShowPage(donePage);
            }
            catch (Exception err)
            {
                string log = Path.Combine(Path.GetTempPath(), "m4e-install-error.txt");
                File.WriteAllText(log, err.ToString());
                MessageBox.Show(this, "安装失败：" + err.Message + "\n\n详细信息：" + log, AppName);
                ShowPage(pathPage);
            }
            finally
            {
                UseWaitCursor = false;
            }
        }
    }
}
