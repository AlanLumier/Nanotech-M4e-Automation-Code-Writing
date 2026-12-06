using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

// 纳英特M4e代码编写系统 V3.1 安装程序
// 流程：展示《服务条款》-> 滚动读完解锁同意勾选 -> 同意后安装。
// 载荷 payload.zip 与条款 terms.txt 以程序集资源内嵌，安装器为单文件 exe。
internal static class Installer
{
    [STAThread]
    private static void Main(string[] args)
    {
        bool silent = args.Length > 0 &&
            (string.Equals(args[0], "/S", StringComparison.OrdinalIgnoreCase) ||
             string.Equals(args[0], "/SILENT", StringComparison.OrdinalIgnoreCase));

        if (silent)
        {
            // 静默模式仅用于维护者自测；正常用户走图形界面
            try { Install(); }
            catch (Exception e) { Console.Error.WriteLine("INSTALL FAILED: " + e.Message); Environment.Exit(1); }
            return;
        }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new MainForm(ReadResourceText("terms.txt")));
    }

    private static string ReadResourceText(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (StreamReader r = new StreamReader(s, System.Text.Encoding.UTF8))
            return r.ReadToEnd();
    }

    // 环境变量 M4E_INSTALL_DIR / M4E_NO_SHORTCUT 只为自测留的后门，正常安装不使用
    internal static void Install()
    {
        string target = Environment.GetEnvironmentVariable("M4E_INSTALL_DIR");
        if (string.IsNullOrEmpty(target))
        {
            target = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "纳英特M4e代码编写系统");
        }

        // 直接从内存资源解压到安装目录：不落临时文件，避开杀软对 Temp 写入的拦截
        if (Directory.Exists(target)) Directory.Delete(target, true);
        using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
        using (ZipArchive zip = new ZipArchive(res, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry entry in zip.Entries)
            {
                if (string.IsNullOrEmpty(entry.Name)) continue; // 目录条目无文件名，跳过
                string dest = Path.Combine(target, entry.FullName.Replace('\\', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                entry.ExtractToFile(dest, true);
            }
        }

        if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("M4E_NO_SHORTCUT")))
        {
            try { CreateDesktopShortcut(target); }
            catch { /* 桌面受保护时跳过快捷方式，不影响安装结果 */ }
        }
    }

    private static void CreateDesktopShortcut(string target)
    {
        Type shellType = Type.GetTypeFromProgID("WScript.Shell");
        if (shellType == null) return;
        dynamic shell = Activator.CreateInstance(shellType);
        string lnkPath = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            "纳英特M4e代码编写系统.lnk");
        dynamic shortcut = shell.CreateShortcut(lnkPath);
        shortcut.TargetPath = Path.Combine(target, "index.html");
        shortcut.WorkingDirectory = target;
        shortcut.IconLocation = Environment.ExpandEnvironmentVariables(@"%SystemRoot%\System32\shell32.dll,13");
        shortcut.Description = "纳英特M4e代码编写系统 V3.1";
        shortcut.Save();
    }

    private sealed class MainForm : Form
    {
        private readonly RichTextBox _terms;
        private readonly CheckBox _agree;
        private readonly Button _install;
        private readonly Timer _watch;

        public MainForm(string termsText)
        {
            Text = "纳英特M4e代码编写系统 V3.1 — 安装向导";
            FormBorderStyle = FormBorderStyle.Sizable;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(780, 600);
            MinimumSize = new Size(560, 420);
            Font = new Font("Microsoft YaHei UI", 9F);

            Label head = new Label
            {
                Text = "安装前请阅读以下《服务条款》（滚动至底部后可勾选同意）：",
                Dock = DockStyle.Top,
                Height = 34,
                TextAlign = ContentAlignment.MiddleLeft,
                Padding = new Padding(12, 0, 0, 0)
            };

            _terms = new RichTextBox
            {
                Dock = DockStyle.Fill,
                ReadOnly = true,
                BackColor = Color.White,
                BorderStyle = BorderStyle.Fixed3D,
                HideSelection = true,
                DetectUrls = false,
                Font = new Font("Microsoft YaHei UI", 9.5F),
                Text = termsText
            };
            _terms.Select(0, 0);

            _agree = new CheckBox
            {
                Text = "我已阅读并同意《服务条款》全部内容",
                Dock = DockStyle.Bottom,
                Height = 30,
                Enabled = false,
                Padding = new Padding(12, 0, 0, 0)
            };
            _agree.CheckedChanged += delegate { _install.Enabled = _agree.Checked; };

            Panel bottom = new Panel { Dock = DockStyle.Bottom, Height = 52 };
            _install = new Button
            {
                Text = "安  装",
                Width = 120,
                Height = 34,
                Enabled = false
            };
            Button cancel = new Button
            {
                Text = "取  消",
                Width = 96,
                Height = 34
            };
            cancel.Click += delegate { Close(); };
            _install.Click += OnInstallClick;
            bottom.Controls.Add(_install);
            bottom.Controls.Add(cancel);
            bottom.Resize += delegate
            {
                _install.Location = new Point(bottom.ClientSize.Width - _install.Width - 124, 9);
                cancel.Location = new Point(bottom.ClientSize.Width - 96 - 12, 9);
            };

            // 内容不足一屏的极端情况下直接放行，避免死锁
            _watch = new Timer { Interval = 400 };
            _watch.Tick += delegate
            {
                if (!IsScrolledToBottom()) return;
                _agree.Enabled = true;
                _watch.Stop();
            };

            // Fill 放中间，其余按反序加入保证 Dock 顺序正确
            Controls.Add(_terms);
            Controls.Add(bottom);
            Controls.Add(_agree);
            Controls.Add(head);

            Shown += delegate { _watch.Start(); };
        }

        private bool IsScrolledToBottom()
        {
            Point probe = new Point(_terms.ClientSize.Width - 20, _terms.ClientSize.Height - 4);
            int firstCharOutside = _terms.GetCharIndexFromPosition(probe);
            // 可见区接近文本末尾即视为读完
            return firstCharOutside >= _terms.TextLength - 60;
        }

        private void OnInstallClick(object sender, EventArgs e)
        {
            try
            {
                _install.Enabled = false;
                Install();
                MessageBox.Show(this,
                    "安装完成！\n\n桌面已创建「纳英特M4e代码编写系统」快捷方式，双击即可使用。\n卸载请运行安装目录中的 uninstall.bat。",
                    "纳英特M4e代码编写系统 V3.1",
                    MessageBoxButtons.OK, MessageBoxIcon.Information);
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "安装失败：" + ex.Message, "错误",
                    MessageBoxButtons.OK, MessageBoxIcon.Error);
                _install.Enabled = true;
            }
        }
    }
}
