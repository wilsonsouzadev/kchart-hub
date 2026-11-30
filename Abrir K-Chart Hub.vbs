Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

' Inicia o servidor em segundo plano caso ainda nao esteja rodando e abre o navegador
WshShell.CurrentDirectory = scriptDir
WshShell.Run "pythonw """ & scriptDir & "\server.py""", 0, False
WScript.Sleep 1800
WshShell.Run "http://localhost:8765"
