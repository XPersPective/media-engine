Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
mode = "studio"
If WScript.Arguments.Count > 0 Then mode = WScript.Arguments(0)
cmd = "node.exe """ & scriptDir & "\launch.mjs"" " & mode
shell.Run cmd, 0, False
