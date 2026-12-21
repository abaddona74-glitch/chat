# Prints the programs that fill a whole screen, one a line: a game, or a film. Nothing is printed when there are none.
Add-Type -TypeDefinition @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class FullScreen {
  public struct Rect { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct Info { public int Size; public Rect Screen, Work; public int Flags; }
  delegate bool Each(IntPtr w, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr w, out Rect r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr w, int i);
  [DllImport("user32.dll")] static extern IntPtr MonitorFromWindow(IntPtr w, int f);
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr m, ref Info i);
  [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr w, out int id);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr w, int a, out int v, int n);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  public static int[] Find() {
    SetProcessDPIAware();
    var found = new List<int>();
    EnumWindows((w, p) => {
      if (!IsWindowVisible(w) || IsIconic(w)) return true;
      // With a title bar it is an ordinary window, however large.
      if ((GetWindowLong(w, -16) & 0xC00000) == 0xC00000) return true;
      // Tool windows, those that let the mouse through and those that never take the keyboard: overlays.
      if ((GetWindowLong(w, -20) & (0x80 | 0x20 | 0x8000000)) != 0) return true;
      int hidden; if (DwmGetWindowAttribute(w, 14, out hidden, 4) == 0 && hidden != 0) return true;
      var name = new StringBuilder(64); GetClassName(w, name, 64);
      if (name.ToString() == "Progman" || name.ToString() == "WorkerW" || name.ToString() == "Shell_TrayWnd") return true;
      Rect r; GetWindowRect(w, out r);
      var i = new Info { Size = Marshal.SizeOf(typeof(Info)) };
      if (!GetMonitorInfo(MonitorFromWindow(w, 2), ref i)) return true;
      if (r.L <= i.Screen.L && r.T <= i.Screen.T && r.R >= i.Screen.R && r.B >= i.Screen.B) { int id; GetWindowThreadProcessId(w, out id); found.Add(id); }
      return true;
    }, IntPtr.Zero);
    return found.ToArray();
  }
}
'@
[FullScreen]::Find() | Sort-Object -Unique | ForEach-Object { (Get-Process -Id $_ -ErrorAction SilentlyContinue).ProcessName } |
  Where-Object { $_ -and $_ -ne 'explorer' }
