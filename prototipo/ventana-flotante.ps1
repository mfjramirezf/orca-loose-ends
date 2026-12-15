# Prototipo de la ventana flotante del recap.
# Se ubica una vez, al abrirse, justo encima del cuadro donde se escribe en Orca. No sigue a Orca
# si se mueve: es una prueba de cómo se ve. Muestra el último recap escrito en cualquier chat
# de Orca, leído de los historiales de Claude. No llama a ningún modelo.
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File ventana-flotante.ps1
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing, System.Web.Extensions -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public class RecapStrip : Form {
    [DllImport("gdi32.dll")] static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);
    const int WS_EX_NOACTIVATE = 0x08000000, WS_EX_TOOLWINDOW = 0x80;

    readonly string projects;
    readonly IntPtr owner;
    readonly Label header = new Label(), body = new Label(), close = new Label();
    readonly Timer timer = new Timer { Interval = 2000 };
    string shownFile; DateTime shownWrite;

    public RecapStrip(IntPtr owner, Rectangle above) {
        this.owner = owner;
        projects = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude", "projects");
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(38, 38, 44);
        Opacity = 0.96;
        Bounds = above;
        Padding = new Padding(14, 8, 14, 10);

        header.Dock = DockStyle.Top; header.Height = 22;
        header.ForeColor = Color.FromArgb(150, 150, 165);
        header.Font = new Font("Segoe UI", 9f, FontStyle.Bold);
        header.Text = "Recap";
        body.Dock = DockStyle.Fill;
        body.ForeColor = Color.FromArgb(225, 225, 232);
        body.Font = new Font("Segoe UI", 10f);
        body.AutoEllipsis = true;
        body.Text = "Esperando el primer recap…";
        close.Text = "✕"; close.AutoSize = true; close.Cursor = Cursors.Hand;
        close.ForeColor = Color.FromArgb(150, 150, 165);
        close.Font = new Font("Segoe UI", 9f);
        close.Click += delegate { Close(); };
        Controls.Add(body); Controls.Add(header); Controls.Add(close);
        close.BringToFront();
        Load += delegate {
            close.Location = new Point(Width - close.Width - 10, 6);
            Region = Region.FromHrgn(CreateRoundRectRgn(0, 0, Width + 1, Height + 1, 14, 14));
            Refresh(null, null);
        };
        timer.Tick += Refresh;
        timer.Start();
    }

    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams {
        get {
            var cp = base.CreateParams;
            cp.ExStyle |= WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW;
            // Ventana "propiedad" de Orca: queda sobre Orca, no sobre otros programas, y se
            // minimiza con ella.
            cp.Parent = owner;
            return cp;
        }
    }

    void Refresh(object sender, EventArgs e) {
        try {
            // El historial modificado más recientemente; las conversaciones de subagentes viven
            // en subcarpetas y quedan fuera.
            var newest = Directory.GetDirectories(projects)
                .SelectMany(d => Directory.GetFiles(d, "*.jsonl"))
                .Select(f => new FileInfo(f))
                .OrderByDescending(f => f.LastWriteTimeUtc)
                .Take(5);
            foreach (var file in newest) {
                if (file.FullName == shownFile && file.LastWriteTimeUtc == shownWrite) return;
                var found = LastRecap(file.FullName);
                if (found == null) continue;
                shownFile = file.FullName; shownWrite = file.LastWriteTimeUtc;
                header.Text = "Recap · " + found.Item1;
                body.Text = found.Item2;
                return;
            }
        } catch (Exception error) {
            header.Text = "Recap · no se pudo leer el historial";
            body.Text = error.Message;
        }
    }

    // Lee solo el final del archivo: los historiales pesan varios megabytes.
    static Tuple<string, string> LastRecap(string path) {
        string tail;
        using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) {
            long size = Math.Min(stream.Length, 400000);
            stream.Seek(-size, SeekOrigin.End);
            var buffer = new byte[size];
            int read = 0;
            while (read < size) { int n = stream.Read(buffer, read, (int)size - read); if (n == 0) break; read += n; }
            tail = Encoding.UTF8.GetString(buffer, 0, read);
        }
        var json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        foreach (var line in tail.Split('\n').Reverse()) {
            if (!line.Contains("\"type\":\"assistant\"") || !line.Contains("Recap:**")) continue;
            Dictionary<string, object> entry;
            try { entry = json.Deserialize<Dictionary<string, object>>(line); } catch { continue; }
            var message = entry["message"] as Dictionary<string, object>;
            foreach (var part in ((System.Collections.ArrayList)message["content"]).Cast<Dictionary<string, object>>()) {
                object text;
                if (!part.TryGetValue("text", out text)) continue;
                var s = (string)text;
                int start = s.LastIndexOf("**Recap:**");
                if (start < 0) continue;
                var recap = s.Substring(start + 10).Trim();
                recap = Regex.Split(recap, @"\r?\n\s*\r?\n")[0];
                recap = Regex.Replace(recap, @"\*\*|`", "").Trim();
                object cwd;
                string project = entry.TryGetValue("cwd", out cwd) ? Path.GetFileName(((string)cwd).TrimEnd('\\', '/')) : "";
                return Tuple.Create(project, recap);
            }
        }
        return null;
    }
}
'@

Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[W.U]::SetProcessDPIAware() | Out-Null

# Ubicar el cuadro de texto del chat a la vista.
$A = [System.Windows.Automation.AutomationElement]
$orca = Get-Process Orca | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
if (-not $orca) { throw 'Orca no está abierto.' }
$win = $A::FromHandle($orca.MainWindowHandle)
$isEdit = New-Object System.Windows.Automation.PropertyCondition($A::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
$boxes = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, $isEdit) |
  Where-Object { $_.Current.ClassName -like '*ProseMirror*' -and -not $_.Current.IsOffscreen }
$box = ($boxes | Where-Object { $_.Current.HasKeyboardFocus } | Select-Object -First 1)
if (-not $box) { $box = $boxes | Sort-Object { $_.Current.BoundingRectangle.Width } -Descending | Select-Object -First 1 }
if (-not $box) { throw 'No encontré el cuadro de texto del chat.' }
$r = $box.Current.BoundingRectangle

# La franja: el ancho del cuadro más su borde, y 3 líneas de alto, dejando un margen arriba del cuadro.
$height = 96
$bounds = New-Object System.Drawing.Rectangle ([int]$r.X - 12), ([int]$r.Y - 12 - $height - 10), ([int]$r.Width + 24), $height
[System.Windows.Forms.Application]::EnableVisualStyles()
"franja en $bounds"
[System.Windows.Forms.Application]::Run((New-Object RecapStrip $orca.MainWindowHandle, $bounds))
