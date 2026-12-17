using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Windows.Forms;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("听屿")]
[assembly: AssemblyProduct("听屿 TINGYU")]
[assembly: AssemblyDescription("离线环境声与音乐工作室")]
[assembly: AssemblyVersion("2.1.0.0")]
[assembly: AssemblyFileVersion("2.1.0.0")]
[assembly: AssemblyInformationalVersion("2.1.0")]

namespace Tingyu {
    internal static class App {
        internal static string BaseDir;
        internal static string Profile;
        internal static bool Testing;
        internal static int ExitCode = 1;
        internal static string Report;
        internal static string Root;
        internal static string Shortcut {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "听屿 TINGYU.lnk"); }
        }
        internal static string Installed {
            get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", "TingyuStudio", "听屿.exe"); }
        }
        internal static string Maintenance {
            get { return Path.Combine(Root, "Runtime", "TingyuMaintenance.exe"); }
        }
        static int FinishRemoval(int pid) {
            if (!String.Equals(Application.ExecutablePath, Maintenance, StringComparison.OrdinalIgnoreCase)) return 1;
            try {
                try {
                    using (var app = System.Diagnostics.Process.GetProcessById(pid)) {
                        if (!app.WaitForExit(15000)) throw new IOException("请先退出听屿，再尝试卸载。");
                    }
                } catch (ArgumentException) { }
                if (MessageBox.Show("卸载当前用户安装的听屿和开始菜单快捷方式？\n\n" + Installed +
                    "\n\n将保留作品、偏好和本地数据。", "卸载听屿", MessageBoxButtons.YesNo,
                    MessageBoxIcon.Question) != DialogResult.Yes) return 0;
                RemoveFiles(Installed, Shortcut);
                MessageBox.Show("听屿已卸载。作品和偏好已保留。", "听屿");
                return 0;
            } catch (Exception e) {
                MessageBox.Show(e.GetBaseException().Message, "无法卸载听屿", MessageBoxButtons.OK, MessageBoxIcon.Error);
                return 1;
            }
        }
        internal static void RemoveFiles(string target, string shortcut) {
            if (File.Exists(target)) File.Delete(target);
            if (File.Exists(shortcut)) File.Delete(shortcut);
            string folder = Path.GetDirectoryName(target);
            if (Directory.Exists(folder) && Directory.GetFileSystemEntries(folder).Length == 0)
                Directory.Delete(folder, false);
        }
        static readonly Assembly Self = Assembly.GetExecutingAssembly();

        static byte[] Resource(string key) {
            using (Stream source = Self.GetManifestResourceStream(key))
            using (MemoryStream buffer = new MemoryStream()) {
                if (source == null) throw new InvalidDataException(key);
                source.CopyTo(buffer);
                return buffer.ToArray();
            }
        }
        internal static string Digest(byte[] data) {
            using (SHA256 hash = SHA256.Create()) {
                return BitConverter.ToString(hash.ComputeHash(data)).Replace("-", "");
            }
        }
        static void Unpack(string key, string path) {
            byte[] buffer = Resource(key);
            if (File.Exists(path) && Digest(File.ReadAllBytes(path)) == Digest(buffer)) return;
            string tmp = path + "." + Guid.NewGuid().ToString("N");
            File.WriteAllBytes(tmp, buffer);
            if (File.Exists(path)) File.Replace(tmp, path, null);
            else File.Move(tmp, path);
        }
        static Assembly Resolve(object sender, ResolveEventArgs args) {
            string name = new AssemblyName(args.Name).Name;
            if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
            return Assembly.Load(Resource(name + ".dll"));
        }
        internal static void Log(string message) {
            if (Testing) File.AppendAllText(Report, message + Environment.NewLine);
        }
        internal static void Error(Exception e) {
            ExitCode = 1;
            if (Testing) Log(e.ToString());
            else MessageBox.Show("暂时无法打开听屿。请确认系统已安装 Microsoft Edge WebView2 运行时，并且本地磁盘有足够空间。\n\n" +
                e.GetBaseException().Message, "听屿", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
        [STAThread]
        static int Main(string[] args) {
            Testing = Array.IndexOf(args, "--smoke-test") >= 0;
            Root = Testing ? Path.Combine(Path.GetTempPath(), "TingyuCheck-" + Guid.NewGuid().ToString("N")) :
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TingyuStudio");
            if (Testing) Report = Path.Combine(Environment.CurrentDirectory, "tingyu-smoke.log");
            int parent;
            if (!Testing && args.Length == 2 && args[0] == "--finish-removal" && Int32.TryParse(args[1], out parent))
                return FinishRemoval(parent);
            string key = @"Local\TingyuStudio-8fe926b2" + (Testing ? Guid.NewGuid().ToString("N") : "");
            bool first;
            using (EventWaitHandle show = new EventWaitHandle(false, EventResetMode.AutoReset, key, out first)) {
                if (!first) {
                    show.Set();
                    return 0;
                }
                try {
                    AppDomain.CurrentDomain.AssemblyResolve += Resolve;
                    Application.EnableVisualStyles();
                    Application.SetCompatibleTextRenderingDefault(false);
                    if (Testing) File.WriteAllText(Report, "Tingyu desktop self-test" + Environment.NewLine);
                    BaseDir = Path.Combine(Root, "Runtime");
                    Profile = Path.Combine(Root, "Profile");
                    Directory.CreateDirectory(Path.Combine(BaseDir, "app"));
                    Unpack("index.html", Path.Combine(BaseDir, "app", "index.html"));
                    Unpack("WebView2Loader.dll", Path.Combine(BaseDir, "WebView2Loader.dll"));
                    Unpack("Notices.txt", Path.Combine(BaseDir, "Notices.txt"));
                    Run(show);
                } catch (Exception e) {
                    Error(e);
                } finally {
                    if (Testing) {
                        for (int i = 0; i < 24; i++) {
                            try { if (Directory.Exists(Root)) Directory.Delete(Root, true); break; }
                            catch (IOException) { Thread.Sleep(120); }
                            catch (UnauthorizedAccessException) { Thread.Sleep(120); }
                        }
                    }
                }
            }
            return ExitCode;
        }
        [MethodImpl(MethodImplOptions.NoInlining)]
        static void Run(EventWaitHandle show) {
            CoreWebView2Environment.SetLoaderDllFolderPath(BaseDir);
            using (Player player = new Player(show)) Application.Run(player);
        }
    }

    sealed class Player : Form {
        const string Host = "studio.tingyu.local";
        const string StartPage = "https://" + Host + "/index.html";
        readonly WebView2 view = new WebView2();
        readonly NotifyIcon tray = new NotifyIcon();
        readonly ContextMenuStrip trayMenu = new ContextMenuStrip();
        readonly System.Windows.Forms.Timer activation = new System.Windows.Forms.Timer();
        readonly System.Windows.Forms.Timer timeout = new System.Windows.Forms.Timer();
        readonly TaskCompletionSource<string> downloaded = new TaskCompletionSource<string>();
        readonly ToolStripMenuItem install = new ToolStripMenuItem();
        readonly ToolStripMenuItem remove = new ToolStripMenuItem("卸载听屿…");
        bool ready, stopping, inspecting, fullscreen;
        Rectangle normalBounds;
        FormWindowState normalState;

        public Player(EventWaitHandle show) {
            Text = "听屿  ·  TINGYU";
            BackColor = Color.FromArgb(17, 34, 45);
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.CenterScreen;
            Rectangle screen = Screen.PrimaryScreen.WorkingArea;
            float scale;
            using (Graphics g = CreateGraphics()) scale = g.DpiX / 96.0f;
            MinimumSize = new Size(Math.Min(screen.Width, (int)(740*scale)), Math.Min(screen.Height, (int)(560*scale)));
            Size = new Size(Math.Min(screen.Width - 32, (int)(1360*scale)), Math.Min(screen.Height - 32, (int)(860*scale)));
            if (App.Testing) {
                ShowInTaskbar = false;
                Opacity = 0;
                StartPosition = FormStartPosition.Manual;
                Location = new Point(-28000, -28000);
                timeout.Interval = 35000;
                timeout.Tick += delegate { Fail(new TimeoutException("WebView startup or playback timed out.")); };
                timeout.Start();
            } else {
                tray.Icon = Icon;
                tray.Text = "听屿 · 双击打开，右键控制播放";
                trayMenu.Items.Add("打开听屿", null, delegate { RestoreWindow(); });
                trayMenu.Items.Add("播放 / 暂停", null, delegate { Press("play"); });
                trayMenu.Items.Add("上一个频道", null, delegate { Press("prev"); });
                trayMenu.Items.Add("下一个频道", null, delegate { Press("next"); });
                trayMenu.Items.Add(new ToolStripSeparator());
                UpdateInstallLabel();
                install.Click += UpdateInstallation;
                trayMenu.Items.Add(install);
                remove.Click += Uninstall;
                trayMenu.Items.Add(remove);
                trayMenu.Items.Add("软件许可", null, delegate {
                    System.Diagnostics.Process.Start("notepad.exe", "\"" + Path.Combine(App.BaseDir, "Notices.txt") + "\"");
                });
                trayMenu.Items.Add("退出听屿", null, delegate { Close(); });
                tray.ContextMenuStrip = trayMenu;
                tray.DoubleClick += delegate { RestoreWindow(); };
                tray.Visible = true;
                Resize += delegate { if (WindowState == FormWindowState.Minimized && ready) Hide(); };
                activation.Interval = 350;
                activation.Tick += delegate { if (show.WaitOne(0)) RestoreWindow(); };
                activation.Start();
            }
            view.Dock = DockStyle.Fill;
            view.DefaultBackgroundColor = BackColor;
            Controls.Add(view);
            Shown += Initialize;
            FormClosing += delegate {
                stopping = true;
                activation.Stop();
                timeout.Stop();
                tray.Visible = false;
            };
        }
        void UpdateInstallLabel() {
            install.Available = !File.Exists(App.Shortcut) || !string.Equals(Application.ExecutablePath,App.Installed,StringComparison.OrdinalIgnoreCase);
            install.Text = File.Exists(App.Shortcut) ? "更新开始菜单版本…" : "安装到开始菜单…";
            remove.Available = File.Exists(App.Installed);
        }
        void Uninstall(object sender, EventArgs args) {
            RestoreWindow();
            try {
                File.Copy(Application.ExecutablePath, App.Maintenance, true);
                System.Diagnostics.Process.Start(App.Maintenance, "--finish-removal " + System.Diagnostics.Process.GetCurrentProcess().Id);
                Close();
            } catch (Exception error) { MessageBox.Show(this, error.Message, "无法启动卸载程序"); }
        }
        void UpdateInstallation(object sender, EventArgs args) {
            RestoreWindow();
            if (MessageBox.Show(this, "将程序复制到当前用户的应用文件夹，并创建开始菜单快捷方式？\n\n" + App.Installed +
                "\n\n如已安装听屿，将更新程序并保留本地作品。", "安装听屿", MessageBoxButtons.YesNo,
                MessageBoxIcon.Question) != DialogResult.Yes) return;
            try {
                InstallFiles(App.Installed, App.Shortcut);
                UpdateInstallLabel();
                MessageBox.Show(this, "已安装。下次可以直接在开始菜单搜索「听屿」。", "听屿");
            } catch (Exception error) { MessageBox.Show(this, error.GetBaseException().Message, "未能安装听屿"); }
        }
        static void InstallFiles(string installed, string shortcut) {
            object shell = null, link = null;
            try {
                Directory.CreateDirectory(Path.GetDirectoryName(installed));
                if (!string.Equals(Application.ExecutablePath, installed, StringComparison.OrdinalIgnoreCase)) {
                    string temp = Path.Combine(Path.GetDirectoryName(installed), "听屿." + Guid.NewGuid().ToString("N") + ".tmp");
                    File.Copy(Application.ExecutablePath, temp);
                    if (File.Exists(installed)) File.Replace(temp, installed, null);
                    else File.Move(temp, installed);
                }
                Type type = Type.GetTypeFromProgID("WScript.Shell", true);
                shell = Activator.CreateInstance(type);
                link = type.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[]{shortcut});
                Type linkType = link.GetType();
                linkType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, link, new object[]{installed});
                linkType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, link, new object[]{Path.GetDirectoryName(installed)});
                linkType.InvokeMember("Description", BindingFlags.SetProperty, null, link, new object[]{"听屿 · 离线声音工作室"});
                linkType.InvokeMember("Save", BindingFlags.InvokeMethod, null, link, null);
            }
            finally {
                if (link != null) Marshal.ReleaseComObject(link);
                if (shell != null) Marshal.ReleaseComObject(shell);
            }
        }
        protected override void Dispose(bool disposing) {
            if (disposing) {
                tray.Dispose();
                trayMenu.Dispose();
                activation.Dispose();
                timeout.Dispose();
            }
            base.Dispose(disposing);
        }
        void Fail(Exception e) {
            if (stopping) return;
            timeout.Stop();
            App.Error(e);
            Close();
        }
        void RestoreWindow() {
            if (stopping) return;
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();
            view.Focus();
        }
        static string PressScript(string id) {
            return "(function(){const button=document.getElementById('" + id + "'); if(!button||button.disabled)return false; button.click();return true;})()";
        }
        async void Press(string id) {
            if (!ready || stopping) return;
            try { await view.ExecuteScriptAsync(PressScript(id)); }
            catch (InvalidOperationException) { if (!stopping) RestoreWindow(); }
        }
        void SetFullscreen(bool value) {
            if (value == fullscreen) return;
            fullscreen = value;
            if (value) {
                normalState = WindowState;
                WindowState = FormWindowState.Normal;
                normalBounds = Bounds;
                FormBorderStyle = FormBorderStyle.None;
                Bounds = Screen.FromControl(this).Bounds;
            } else {
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = normalBounds;
                WindowState = normalState;
            }
        }
        async void Initialize(object sender, EventArgs args) {
            try {
                var options = new CoreWebView2EnvironmentOptions();
                options.AdditionalBrowserArguments = "--autoplay-policy=no-user-gesture-required";
                var env = await CoreWebView2Environment.CreateAsync(null, App.Profile, options);
                if (stopping) return;
                await view.EnsureCoreWebView2Async(env);
                if (stopping) return;
                CoreWebView2 core = view.CoreWebView2;
                App.Log("WebView2 " + env.BrowserVersionString);
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsWebMessageEnabled = false;
                core.Settings.IsZoomControlEnabled = true;
                core.IsMuted = App.Testing;
                core.SetVirtualHostNameToFolderMapping(Host, Path.Combine(App.BaseDir,"app"), CoreWebView2HostResourceAccessKind.DenyCors);
                core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) {
                    if (e.Uri.Split('#')[0] != StartPage) e.Cancel = true;
                    else ready = false;
                };
                core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
                core.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e) {
                    e.SavesInProfile = false;
                    e.State = CoreWebView2PermissionState.Deny;
                    if (App.Testing || e.PermissionKind != CoreWebView2PermissionKind.Microphone ||
                        !String.Equals(new Uri(e.Uri).GetLeftPart(UriPartial.Authority), "https://" + Host,
                            StringComparison.OrdinalIgnoreCase)) return;
                    var prompt = e.GetDeferral();
                    BeginInvoke((Action)delegate {
                        try {
                            if (!stopping && MessageBox.Show(this, "允许听屿在本次录音中使用麦克风吗？",
                                "听屿 · 麦克风", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
                                e.State = CoreWebView2PermissionState.Allow;
                        } finally { prompt.Complete(); }
                    });
                };
                core.DocumentTitleChanged += delegate {
                    if (stopping || App.Testing || String.IsNullOrWhiteSpace(core.DocumentTitle)) return;
                    Text = core.DocumentTitle;
                    tray.Text = Text.Substring(0,Math.Min(63, Text.Length));
                };
                core.ContainsFullScreenElementChanged += delegate { SetFullscreen(core.ContainsFullScreenElement); };
                core.DownloadStarting += SaveDownload;
                core.NavigationCompleted += Loaded;
                core.Navigate(StartPage);
            } catch (Exception e) { Fail(e); }
        }
        void SaveDownload(object sender, CoreWebView2DownloadStartingEventArgs e) {
            var deferral = e.GetDeferral();
            BeginInvoke((Action)delegate {
                try {
                    string name = Path.GetFileName(e.ResultFilePath);
                    e.Handled = true;
                    if (App.Testing) {
                        string target = Path.Combine(App.Root,"download.txt");
                        e.ResultFilePath = target;
                        var job = e.DownloadOperation;
                        job.StateChanged += delegate {
                            if (job.State == CoreWebView2DownloadState.Completed) downloaded.TrySetResult(target);
                            else if (job.State == CoreWebView2DownloadState.Interrupted)
                                downloaded.TrySetException(new IOException(job.InterruptReason.ToString()));
                        };
                        return;
                    }
                    RestoreWindow();
                    using (SaveFileDialog picker = new SaveFileDialog()) {
                        picker.Title = "保存听屿作品";
                        picker.FileName = name;
                        picker.DefaultExt = Path.GetExtension(name).TrimStart('.');
                        picker.RestoreDirectory = true;
                        picker.OverwritePrompt = true;
                        if (picker.ShowDialog(this) == DialogResult.OK) e.ResultFilePath = picker.FileName;
                        else e.Cancel = true;
                    }
                    if (!e.Cancel) {
                        var download = e.DownloadOperation;
                        download.StateChanged += delegate {
                            if (!stopping && download.State == CoreWebView2DownloadState.Interrupted)
                                tray.ShowBalloonTip(3500, "听屿", "保存未完成，请检查保存位置和可用空间。", ToolTipIcon.Warning);
                        };
                    }
                } catch (Exception error) {
                    e.Cancel = true;
                    if (App.Testing) downloaded.TrySetException(error);
                    else MessageBox.Show(this, error.Message, "无法保存");
                } finally { deferral.Complete(); }
            });
        }
        async void Loaded(object sender, CoreWebView2NavigationCompletedEventArgs e) {
            if (stopping) return;
            if (!e.IsSuccess) { Fail(new IOException("本地页面加载失败，" + e.WebErrorStatus)); return; }
            ready = true;
            if (!App.Testing) {
                App.ExitCode = 0;
                view.Focus();
                return;
            }
            try {
                if (inspecting) {
                    await Verify("saved preferences across reload", "localStorage.getItem('tingyu.desktop.check')==='ready'");
                    await Verify("saved sound across reload", "document.querySelector('#title').textContent==='雾隐松林' && document.querySelector('#melody').value==='0'");
                    await Verify("no automatic recording on reload", "document.getElementById('clipTrack').hidden");
                    await Verify("saved work across reload", "(document.querySelector('#library').click(),document.querySelector('.work .meta b')?.textContent==='松林测试')");
                    await Verify("load saved recording", "(document.querySelector('.work .listen').click(),true)");
                    await WaitFor("recording level and playback restored",
                        "!document.getElementById('shelf').open && !document.getElementById('clipTrack').hidden && " +
                        "document.getElementById('clipLevel').value==='37' && document.getElementById('play').getAttribute('aria-label').includes('暂停')");
                    await Verify("edit saved recording", PressScript("clipButton"));
                    await Verify("only selected ten seconds retained",
                        "document.getElementById('clipStart').value==='0' && document.getElementById('clipEnd').value==='10' && " +
                        "document.getElementById('clipEnd').max==='10'");
                    string target = Path.Combine(App.Root, "TestPrograms", "听屿.exe");
                    string shortcut = Path.Combine(App.Root, "听屿 TINGYU.lnk");
                    InstallFiles(target, shortcut);
                    if (!File.Exists(target) || !File.Exists(shortcut)) throw new IOException("Shortcut not created");
                    InstallFiles(target, shortcut);
                    App.RemoveFiles(target, shortcut);
                    if (File.Exists(target) || File.Exists(shortcut) || !Directory.Exists(App.Profile))
                        throw new IOException("Unexpected files after uninstall");
                    App.Log("isolated install, update and uninstall OK");
                    App.Log("PASS");
                    App.ExitCode = 0;
                    Close();
                    return;
                }
                inspecting = true;
                await Verify("player ready", "document.readyState==='complete' && !!document.querySelector('#play') && !!document.querySelector('#next') && !!document.querySelector('#prev')");
                await Verify("local media APIs", "isSecureContext && !!window.AudioContext && !!window.OfflineAudioContext && !!indexedDB && !!crypto.subtle");
                await Verify("storage", "(localStorage.setItem('tingyu.desktop.check','ready'),true)");
                Hide();
                await Verify("play", PressScript("play"));
                await Task.Delay(480);
                await Verify("playback state", "document.getElementById('play').getAttribute('aria-label').includes('暂停')");
                await Verify("pause", PressScript("play"));
                await Verify("pause state", "document.getElementById('play').getAttribute('aria-label').includes('播放')");
                await Verify("initial channel", "(window.initialChannel=document.getElementById('title')?.textContent || document.title, !!window.initialChannel)");
                await Verify("change channel", PressScript("next"));
                await Task.Delay(300);
                await Verify("channel changed", "(document.getElementById('title')?.textContent || document.title) !== window.initialChannel");
                await Verify("restore channel", PressScript("prev"));
                await Task.Delay(300);
                await Verify("channel restored", "(document.getElementById('title')?.textContent || document.title) === window.initialChannel");
                Show();
                await Verify("open tuning", PressScript("prompt"));
                await Verify("adjust ambience", "(document.getElementById('words').value='到松林听小雨，关掉旋律',document.getElementById('apply').click(),document.getElementById('melody').value==='0')");
                await Verify("open recording editor", PressScript("clipButton"));
                await Verify("generate train example", PressScript("clipDemo"));
                await WaitFor("train example ready", "!document.getElementById('clipEditor').hidden && document.getElementById('clipEnd').max==='22'");
                await Verify("trim and adjust level", @"(() => {
                    for (const [id,value] of [['clipStart',2.5],['clipEnd',12.5],['clipGain',37]]) {
                        const input=document.getElementById(id);
                        input.value=value;
                        input.dispatchEvent(new Event('input',{bubbles:true}));
                    }
                    document.getElementById('clipApply').click();
                    return !document.getElementById('clipBox').open && document.getElementById('clipLevel').value==='37';
                })()");
                await Verify("start saving work", "(document.getElementById('collect').click(),document.getElementById('workName').value='松林测试',document.getElementById('confirmSave').click(),true)");
                await WaitFor("save work with recording", "!document.getElementById('collectBox').open");
                await Verify("open shelf", PressScript("library"));
                await Verify("start file export", PressScript("backup"));
                string path = await downloaded.Task;
                string backup = File.ReadAllText(path);
                int wav = backup.IndexOf("UklGR", StringComparison.Ordinal);
                if (!backup.Contains("松林测试") || !backup.Contains("\"recordings\"") || wav < 0)
                    throw new IOException("Backup missing work or WAV recording");
                byte[] samples = Convert.FromBase64String(backup.Substring(wav, backup.IndexOf('"', wav) - wav));
                // The train example uses stereo PCM16 at 24 kHz. Only the selection belongs in the backup.
                if (samples.Length != 44 + 10 * 24000 * 4 || !backup.Contains(App.Digest(samples).ToLowerInvariant()))
                    throw new IOException("Backup recording length or digest mismatch");
                App.Log("File export with selected recording OK");
                view.Reload();
            } catch (Exception error) { Fail(error); }
        }
        // WebView2 executes a click before async hashing and IndexedDB transactions finish.
        async Task WaitFor(string label, string condition) {
            for (int i = 0; i < 100; i++) {
                if (await view.ExecuteScriptAsync(condition) == "true") {
                    App.Log(label + " OK");
                    return;
                }
                await Task.Delay(50);
            }
            throw new TimeoutException(label + " timed out.");
        }
        async Task Verify(string label, string script) {
            string result = await view.ExecuteScriptAsync(script);
            if (result != "true") throw new Exception(label + " failed: " + result);
            App.Log(label + " OK");
        }
    }
}
