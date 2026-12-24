# Runs one ExtendScript in InDesign through COM. Script arrives on stdin, result leaves on stdout.
# Both directions are plain ASCII (the server escapes everything else), so code pages cannot corrupt text.
param([string]$ProgId = 'InDesign.Application')
$ErrorActionPreference = 'Stop'
$app = $null
function Fail([string]$code, [string]$message) {
    $ascii = [regex]::Replace($message, '[^\x20-\x7e]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
    [Console]::Error.WriteLine("BRIDGE_ERROR:${code}:$ascii")
    exit 1
}
$source = [Console]::In.ReadToEnd()
if (-not (Get-Process -Name 'InDesign' -ErrorAction SilentlyContinue)) {
    Fail 'NOT_RUNNING' 'InDesign is not running.'
}
try {
    # InDesign is single-instance, so this attaches to the copy that is already open.
    $app = New-Object -ComObject $ProgId
} catch {
    Fail 'CONNECT_FAILED' $_.Exception.Message
}
try {
    $javascript = 1246973031  # ScriptLanguage.JAVASCRIPT
    $result = $app.DoScript($source, $javascript)
    [Console]::Out.Write([string]$result)
} catch {
    Fail 'SCRIPT_FAILED' $_.Exception.Message
} finally {
    if ($null -ne $app -and [System.Runtime.InteropServices.Marshal]::IsComObject($app)) {
        [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($app)
    }
}
