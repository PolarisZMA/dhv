$ErrorActionPreference = 'SilentlyContinue'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class DhvFgWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
}
"@
Add-Type -AssemblyName System.Windows.Forms
$wa = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
while ($true) {
  $line = '0|unknown|'
  try {
    $h = [DhvFgWin]::GetForegroundWindow()
    if ($h -ne [IntPtr]::Zero) {
      $r = New-Object DhvFgWin+RECT
      [void][DhvFgWin]::GetWindowRect($h, [ref]$r)
      $procId = [uint32]0
      [void][DhvFgWin]::GetWindowThreadProcessId($h, [ref]$procId)
      $p = Get-Process -Id ([int]$procId) -ErrorAction SilentlyContinue
      $name = ''
      $path = ''
      if ($p) {
        $name = [string]$p.ProcessName
        try { $path = [string]$p.Path } catch {}
      }
      $w = $r.R - $r.L
      $hgt = $r.B - $r.T
      $full = ($w -ge [int]($wa.Width * 0.92)) -and ($hgt -ge [int]($wa.Height * 0.85)) -and ($r.L -le ($wa.Left + 8)) -and ($r.T -le ($wa.Top + 8))
      $line = $(if ($full) { '1' } else { '0' }) + '|' + $name + '|' + $path
    }
  } catch {}
  [Console]::Out.WriteLine($line)
  Start-Sleep -Milliseconds 700
}
