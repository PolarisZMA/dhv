Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
appDir = fso.BuildPath(rootDir, "app")
electron = fso.BuildPath(rootDir, "bin\electron\electron.exe")
If Not fso.FileExists(electron) Then
  MsgBox "�Ҳ�������� Electron��" & electron & vbCrLf & "��ȷ�� bin\electron ������", vbExclamation, "DHV"
  WScript.Quit 1
End If
sh.CurrentDirectory = rootDir
sh.Run """" & electron & """ """ & appDir & """", 1, False
