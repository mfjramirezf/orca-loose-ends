# Prototipo de la ventana flotante del recap.
# Cada segundo busca en Orca el cuadro donde se escribe y la pestaña de chat a la vista: se ubica
# justo encima del cuadro (y lo sigue si Orca se mueve o cambia de tamaño), se esconde si Orca se
# minimiza y muestra el último recap de ese chat. Para pasar del título de la pestaña al historial
# usa recap-actual.mjs, que solo lee. No llama a ningún modelo.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File ventana-flotante.ps1
Add-Type -AssemblyName System.Windows.Forms, System.Drawing

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing, System.Web.Extensions, UIAutomationClient, UIAutomationTypes, WindowsBase -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;

public class RecapStrip : Form {
    [DllImport("gdi32.dll")] static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
    [DllImport("user32.dll")] static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
    const uint GW_OWNER = 4; const int GWLP_HWNDPARENT = -8;
    const int WS_EX_NOACTIVATE = 0x08000000, WS_EX_TOOLWINDOW = 0x80;
    const int Gap = 10, MaxHeight = 170;

    volatile IntPtr owner;
    readonly string helper;
    readonly Label header = new Label(), body = new Label(), close = new Label();
    string title, recapText, chatName;
    DateTime lastRead = DateTime.MinValue;

    public RecapStrip(IntPtr owner, string helper) {
        this.owner = owner;
        this.helper = helper;
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(38, 38, 44);
        Opacity = 0.96;
        Padding = new Padding(14, 8, 14, 8);
        Bounds = new Rectangle(-2000, -2000, 400, 60);

        header.Dock = DockStyle.Top;
        header.ForeColor = Color.FromArgb(150, 150, 165);
        header.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
        header.AutoEllipsis = true;
        header.Height = header.Font.Height + 6; // el alto de la letra cambia con la escala de la pantalla
        body.Dock = DockStyle.Fill;
        body.ForeColor = Color.FromArgb(225, 225, 232);
        body.Font = new Font("Segoe UI", 10f);
        body.AutoEllipsis = true;
        close.Text = "✕"; close.AutoSize = true; close.Cursor = Cursors.Hand;
        close.ForeColor = Color.FromArgb(150, 150, 165);
        close.Font = new Font("Segoe UI", 9f);
        close.Click += delegate { Application.Exit(); };
        Controls.Add(body); Controls.Add(header); Controls.Add(close);
        close.BringToFront();

        var loop = new Thread(Follow) { IsBackground = true };
        Load += delegate { loop.Start(); };
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            var cp = base.CreateParams;
            cp.ExStyle |= WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
            // Ventana "propiedad" de Orca: queda sobre Orca, no sobre otros programas.
            cp.Parent = owner;
            return cp;
        }
    }

    // Corre fuera de la ventana: leer la pantalla de Orca tarda unos 250 ms y no debe trabarla.
    void Follow() {
        while (true) {
            Rectangle? composer = null;
            string activeTitle = null;
            try {
                // Orca puede reemplazar su ventana principal (al restaurarla, por ejemplo): se busca
                // en cada vuelta.
                var orca = FindOrcaWindow();
                if (orca != IntPtr.Zero) owner = orca;
                if (orca != IntPtr.Zero && !IsIconic(owner) && IsWindowVisible(owner)) {
                    var window = AutomationElement.FromHandle(owner);
                    composer = FindComposer(window);
                    if (composer != null) activeTitle = FindActiveTitle(window);
                }
            } catch (Exception) {
                composer = null; // Orca cerró o rehízo su ventana; se reintenta en la próxima vuelta.
            }
            if (activeTitle != null && (activeTitle != title || DateTime.Now - lastRead > TimeSpan.FromSeconds(3))) {
                title = activeTitle;
                recapText = ReadRecap(activeTitle);
                lastRead = DateTime.Now;
            }
            if (Environment.GetEnvironmentVariable("RECAP_FRANJA_DEBUG") != null)
                System.IO.File.AppendAllText(Environment.GetEnvironmentVariable("RECAP_FRANJA_DEBUG"),
                    DateTime.Now.ToString("HH:mm:ss") + " cuadro=" + composer + " chat=" + activeTitle + " recap=" + recapText + "\r\n");
            var place = composer;
            var text = recapText;
            var name = activeTitle == null ? null : (chatName ?? activeTitle);
            try { BeginInvoke((Action)(() => Show(place, name, text))); } catch (Exception) { return; }
            Thread.Sleep(1000);
        }
    }

    static IntPtr FindOrcaWindow() {
        foreach (var process in Process.GetProcessesByName("Orca")) {
            using (process) { if (process.MainWindowHandle != IntPtr.Zero) return process.MainWindowHandle; }
        }
        return IntPtr.Zero;
    }

    // WinForms reasigna el dueño de una ventana sin barra de tareas al mostrarla; sin Orca como
    // dueña, la franja queda detrás de Orca.
    void KeepOwner() {
        if (GetWindow(Handle, GW_OWNER) != owner) SetWindowLongPtr(Handle, GWLP_HWNDPARENT, owner);
    }

    static Rectangle? FindComposer(AutomationElement window) {
        var edits = window.FindAll(TreeScope.Descendants,
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
        AutomationElement best = null;
        foreach (AutomationElement e in edits) {
            var c = e.Current;
            if (c.IsOffscreen || c.ClassName == null || !c.ClassName.Contains("ProseMirror")) continue;
            if (c.HasKeyboardFocus) { best = e; break; }
            if (best == null || c.BoundingRectangle.Width > best.Current.BoundingRectangle.Width) best = e;
        }
        if (best == null) return null;
        var r = best.Current.BoundingRectangle;
        return new Rectangle((int)r.X, (int)r.Y, (int)r.Width, (int)r.Height);
    }

    // La pestaña activa es la que Orca pinta como activa; su nombre es "<título> Close tab <título>".
    static string FindActiveTitle(AutomationElement window) {
        var buttons = window.FindAll(TreeScope.Descendants,
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button));
        foreach (AutomationElement b in buttons) {
            var c = b.Current;
            if (c.ClassName == null || !c.ClassName.Contains("text-tab-active-foreground")) continue;
            int cut = c.Name.IndexOf(" Close tab ", StringComparison.Ordinal);
            if (cut > 0) return c.Name.Substring(0, cut);
        }
        return null;
    }

    string ReadRecap(string chatTitle) {
        try {
            var start = new ProcessStartInfo("node", "--no-warnings \"" + helper + "\" \"" + chatTitle.Replace("\"", "\\\"") + "\"") {
                UseShellExecute = false, RedirectStandardOutput = true, CreateNoWindow = true,
                StandardOutputEncoding = Encoding.UTF8
            };
            using (var process = Process.Start(start)) {
                var output = process.StandardOutput.ReadToEnd();
                process.WaitForExit(5000);
                var result = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(output);
                var provider = result["provider"] as string;
                object name;
                chatName = result.TryGetValue("name", out name) ? name as string : null;
                var recap = result["recap"] as string;
                if (recap != null) return recap;
                if (provider == "codex") return "Este chat es de Codex: el recap por ahora solo funciona en los chats de Claude.";
                if (provider == null) return "No encontré este chat en el registro de Orca.";
                return "Este chat todavía no tiene recap.";
            }
        } catch (Exception error) {
            return "No se pudo leer el recap: " + error.Message;
        }
    }

    void Show(Rectangle? composer, string chatTitle, string text) {
        if (composer == null || chatTitle == null) { Hide(); return; }
        header.Text = "Recap · " + chatTitle;
        body.Text = text ?? "";
        var c = composer.Value;
        int width = c.Width + 24;
        var measured = TextRenderer.MeasureText(body.Text, body.Font, new Size(width - Padding.Horizontal, int.MaxValue),
            TextFormatFlags.WordBreak | TextFormatFlags.TextBoxControl);
        int height = Math.Min(MaxHeight, Padding.Vertical + header.Height + measured.Height + 4);
        var bounds = new Rectangle(c.X - 12, c.Y - 12 - Gap - height, width, height);
        if (Bounds != bounds) {
            Bounds = bounds;
            Region = Region.FromHrgn(CreateRoundRectRgn(0, 0, Width + 1, Height + 1, 14, 14));
            close.Location = new Point(Width - close.Width - 10, 4);
        }
        if (!Visible) base.Show();
        KeepOwner();
        if (Environment.GetEnvironmentVariable("RECAP_FRANJA_DEBUG") != null)
            System.IO.File.AppendAllText(Environment.GetEnvironmentVariable("RECAP_FRANJA_DEBUG"),
                "  ventana=" + Bounds + " visible=" + Visible + " opacidad=" + Opacity + "\r\n");
    }
}
'@

Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.U]::SetProcessDPIAware() | Out-Null

$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $orca) { throw 'Orca no está abierto.' }
$helper = Join-Path $PSScriptRoot 'recap-actual.mjs'
[System.Windows.Forms.Application]::EnableVisualStyles()
[System.Windows.Forms.Application]::Run((New-Object RecapStrip $orca.MainWindowHandle, $helper))
