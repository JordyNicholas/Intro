param([Parameter(Mandatory=$true)][string]$Fixture, [string]$MockProvider, [string]$NodeExe)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class NativeClick {
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint data, UIntPtr extra);
}
'@
$script:gui = $null
$desktop = [System.Windows.Automation.AutomationElement]::RootElement
$treeScope = [System.Windows.Automation.TreeScope]::Descendants
$always = [System.Windows.Automation.Condition]::TrueCondition
$invoke = [System.Windows.Automation.InvokePattern]::Pattern
$scroll = [System.Windows.Automation.ScrollItemPattern]::Pattern
$bin = Join-Path $env:RUNNER_TEMP 'intro-installed/intro.exe'
$downloads = Join-Path $env:USERPROFILE 'Downloads'
$verified = Join-Path $env:RUNNER_TEMP 'intro-verified-downloads'
$runtime = Join-Path $env:APPDATA 'app.intro.desktop/runtime/bun/bun.exe'
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP 'intro-clean-webview'
$env:Path = "$env:SystemRoot\System32;$env:SystemRoot"
Remove-Item Env:INTRO_REPO_ROOT -ErrorAction SilentlyContinue
$keys = New-Object -ComObject WScript.Shell
New-Item $verified -ItemType Directory -Force | Out-Null
function Port { Get-NetTCPConnection -State Listen -LocalPort 4317 -ErrorAction SilentlyContinue }
function Start-Intro {
 if (Port) { throw 'The Studio port was occupied before launch.' }
 $timer = [Diagnostics.Stopwatch]::StartNew()
 $script:gui = Start-Process $bin -WorkingDirectory (Split-Path $bin) -PassThru
 for ($i=0;$i -lt 225;$i++) {
   $state = @(Port)
   if ($state.Count -eq 1 -and $state[0].LocalAddress -eq '127.0.0.1') {
     $process = Get-Process -Id $state[0].OwningProcess
     if ($process.Path -ne $runtime) { throw "Unexpected runtime $($process.Path)" }
     Write-Host "Listener ready in $($timer.ElapsedMilliseconds)ms"
     Write-Host "Installed Intro PID $($script:gui.Id) with packaged Bun PID $($process.Id)"
     $challenge = 'a' * 64
     $health = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:4317/api/studio/health?challenge=$challenge" -TimeoutSec 5
     if ($health.StatusCode -ne 204 -or $health.Headers['x-intro-studio-proof'] -notmatch '^[a-f0-9]{64}$') { throw 'Missing owned Studio proof.' }
     try {
       $null = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:4317/api/sync" -Headers @{Origin='https://foreign.invalid'} -TimeoutSec 5
       throw 'Foreign origin unexpectedly accepted.'
     } catch {
       if (!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 403) { throw }
     }
     Write-Host 'Owned Studio challenge and foreign-origin denial verified.'
     return
   }
   Start-Sleep -Milliseconds 400
 }
 throw 'Installed Intro never reached Studio.'
}
function Stop-Intro {
 if ($script:gui -and !$script:gui.HasExited) {
   $null = $script:gui.CloseMainWindow()
   if (!$script:gui.WaitForExit(12000)) { throw 'Installed GUI did not close normally.' }
 }
 for ($i=0;$i -lt 30 -and (Port);$i++) { Start-Sleep -Milliseconds 400 }
 if (Port) { throw 'Owned Studio child did not exit after GUI close.' }
 Write-Host 'Installed GUI and child exited.'
}
function Credential-Present {
 # On this fresh disposable Windows account, query only keyring's exact
 # target (keyring 3.6.3 uses user.service) and never display the listing.
 $listing = & "$env:SystemRoot\System32\cmdkey.exe" /list:api-key.intro.ai 2>&1 | Out-String
 return $listing -match '(?im)^\s*Target:\s*(?:[^=\r\n]*=)?api-key\.intro\.ai\s*$'
}
function Verify-CredentialStore {
 $probe = 'intro-qa-probe-' + [Guid]::NewGuid().ToString('N')
 $null = & "$env:SystemRoot\System32\cmdkey.exe" "/generic:$probe" /user:fixture /pass:fictional
 try {
   $listing = & "$env:SystemRoot\System32\cmdkey.exe" "/list:$probe" 2>&1 | Out-String
   if ($listing -notmatch [Regex]::Escape($probe)) { throw 'Disposable native store probe failed.' }
 } finally {
   $null = & "$env:SystemRoot\System32\cmdkey.exe" "/delete:$probe"
 }
 Write-Host 'Disposable Windows Credential Manager can write and list its own test target.'
}
function Open-SavedApplication {
 # Actual native navigation; do not use a storage or JavaScript injection.
 $saved = $null
 for ($attempt=0; $attempt -lt 3 -and !$saved; $attempt++) {
   $open = @(Nodes | Where-Object { $_.Current.Name -eq 'Open studio' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Hyperlink' }) | Select-Object -First 1
   if ($open) { Click-Node $open -mouse }
   for ($i=0; $i -lt 25 -and !$saved; $i++) {
     $saved = @(Nodes | Where-Object { $_.Current.Name -match 'Platform Engineer' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Hyperlink' }) | Select-Object -First 1
     if (!$saved) { Start-Sleep -Milliseconds 300 }
   }
 }
 if (!$saved) { throw 'Saved application did not appear after opening Studio.' }
 Click-Node $saved
 $draft = @(Nodes | Where-Object { $_.Current.Name -eq 'Draft' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
 if ($draft) { Click-Node $draft }
 Look 'Experience reviewed.'
}
function Test-NativeCredential {
 Verify-CredentialStore
 if (Credential-Present) { throw 'Expected empty Intro credential slot before test.' }
 $fixtureKey = 'fixture-' + [Guid]::NewGuid().ToString('N')
 $events = Join-Path $env:RUNNER_TEMP 'intro-key-accepted.txt'
 $ready = Join-Path $env:RUNNER_TEMP 'intro-key-port.txt'
 $env:INTRO_QA_KEY = $fixtureKey
 $env:INTRO_QA_EVENTS = $events
 $env:INTRO_QA_READY = $ready
 $stub = Start-Process $NodeExe -ArgumentList ('"' + $MockProvider + '"') -PassThru -WindowStyle Hidden
 Remove-Item Env:INTRO_QA_KEY, Env:INTRO_QA_EVENTS, Env:INTRO_QA_READY
 try {
   for ($i=0; $i -lt 40 -and !(Test-Path $ready); $i++) { Start-Sleep -Milliseconds 200 }
   $port = [int](Get-Content $ready)
   if ($port -lt 1024 -or $port -gt 65535) { throw 'Invalid fixture loopback port.' }
   $url = "http://127.0.0.1:$port/v1"
   Hit '^Change connection$' 'Hyperlink'
   Hit '^Change connection$' 'Button'
   Hit '^API( |$)' 'Button'
   Hit '^OpenAI$' 'Button'
   Type-Into (Select-Node '^API key$' 'Edit') $fixtureKey
   [System.Windows.Forms.Clipboard]::Clear()
   $base = Select-Node '^Base URL \(optional\)$' 'Edit'
   Type-Into $base $url
   if ($base.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value -ne $url) { throw 'Custom loopback destination not verified; no request sent.' }
   Hit '^Continue$' 'Button'
   Type-Into (Select-Node '^Model$' 'Edit') 'fixture-model'
   Hit '^Continue$' 'Button'
   Hit '^Run test$' 'Button'
   $null = Select-Node '^CONNECTED$' 'Text'
   $null = Select-Node '^fixture-model$' 'Text'
   if (@(Get-Content $events).Count -ne 1) { throw 'Expected exactly one authenticated local ping.' }
   Hit '^Continue$' 'Button'
   Hit '^Enter studio$' 'Button'
   Look 'Your applications'
   for ($i=0; $i -lt 20 -and !(Credential-Present); $i++) { Start-Sleep -Milliseconds 250 }
   $present = Credential-Present
   Write-Host "Native Intro credential exists after normal save: $present"
   Stop-Intro
   Start-Intro
   Open-SavedApplication
   Hit '^(Change connection|Re-enter key)$' 'Hyperlink'
   if (!$present) {
     Look 'Session key needed'
     throw 'Verified native store, normal local provider setup succeeded, but no Intro OS credential and restart requires re-entry.'
   }
   Look 'Already connected'
   Look 'fixture-model'
   Hit '^Continue to studio$' 'Hyperlink'
   Open-SavedApplication
   # Deliberately rejected authenticated generation proves restoration without
   # re-entering a key; provider errors must keep both saved drafts intact.
   Hit '^Regenerate CV$' 'Button'
   Hit '^Replace draft$' 'Button'
   for ($i=0; $i -lt 80 -and @(Get-Content $events).Count -lt 2; $i++) { Start-Sleep -Milliseconds 250 }
   if (@(Get-Content $events).Count -lt 2) { throw 'Restored provider never sent authenticated local request.' }
   Look 'Experience reviewed.'
   Write-Host 'Restored credential authenticated normal provider request after full restart.'
   Hit '^Change connection$' 'Hyperlink'
   Hit '^Change connection$' 'Button'
   Hit '^Manual only( |$)' 'Button'
   $enter = Select-Node '^Enter studio$' 'Button'
   Click-Node $enter -mouse
   Start-Sleep -Milliseconds 250
   if (!(@(Nodes | Where-Object { $_.Current.Name -eq 'Your applications' }).Count)) {
     $keys.SendKeys('{ENTER}')
   }
   Look 'Your applications'
   for ($i=0; $i -lt 20 -and (Credential-Present); $i++) { Start-Sleep -Milliseconds 250 }
   if (Credential-Present) { throw 'Native Intro credential not removed after Manual switch.' }
   Open-SavedApplication
   $letterChooser = @(Nodes | Where-Object { $_.Current.Name -eq 'Cover letter' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
   if ($letterChooser) { Click-Node $letterChooser }
   Look 'Application reviewed.'
   Write-Host 'Native credential removed; prior saved draft survives Manual switch.'
 } finally {
   [System.Windows.Forms.Clipboard]::Clear()
   if (!$stub.HasExited) { Stop-Process -Id $stub.Id }
   # The account is disposable; clean only the fixture-specific Intro target.
   if (Credential-Present) { $null = & "$env:SystemRoot\System32\cmdkey.exe" /delete:api-key.intro.ai }
 }
}
function Window {
 $script:gui.Refresh()
 if ($script:gui.MainWindowHandle -eq 0) { return $null }
 return [System.Windows.Automation.AutomationElement]::FromHandle($script:gui.MainWindowHandle)
}
function Nodes {
 $root=Window
 if ($root) { return $root.FindAll($treeScope,$always) }
}
function Select-Node([string]$text,[string]$type='', [int]$index=0) {
 for($i=0;$i -lt 55;$i++){
   $found = @(Nodes | Where-Object { $_.Current.Name -match $text -and (!$type -or $_.Current.ControlType.ProgrammaticName -eq "ControlType.$type") })
   if ($found.Count -gt $index) { return $found[$index] }
   Start-Sleep -Milliseconds 300
 }
 throw "Native control did not appear: $text ($type)"
}
function Focus-Intro {
 $script:gui.Refresh()
 $null = $keys.AppActivate($script:gui.Id)
 $null = [NativeClick]::SetForegroundWindow($script:gui.MainWindowHandle)
}
function Click-Node($node, [switch]$mouse) {
 if (!$node.Current.IsEnabled) { throw "Disabled: $($node.Current.Name)" }
 if (!$mouse) {
   try { $node.GetCurrentPattern($invoke).Invoke(); Start-Sleep -Milliseconds 220; return } catch {}
 }
 try { $node.GetCurrentPattern($scroll).ScrollIntoView() } catch {}
 Focus-Intro
 try {
   $point=$node.GetClickablePoint()
 } catch {
   $b=$node.Current.BoundingRectangle
   if ($b.IsEmpty) { throw "No clickable rectangle for $($node.Current.Name)" }
   $point = @{X=$b.X+$b.Width/2;Y=$b.Y+$b.Height/2}
 }
 $null = [NativeClick]::SetCursorPos([int]$point.X,[int]$point.Y)
 [NativeClick]::mouse_event(2,0,0,0,[UIntPtr]::Zero)
 [NativeClick]::mouse_event(4,0,0,0,[UIntPtr]::Zero)
 Start-Sleep -Milliseconds 250
}
function Hit([string]$text,[string]$type='', [int]$index=0) {
 Click-Node (Select-Node $text $type $index)
}
function Type-Into($node,[string]$value) {
 Click-Node $node -mouse
 [System.Windows.Forms.Clipboard]::SetText($value)
 $keys.SendKeys('^a')
 Start-Sleep -Milliseconds 150
 $keys.SendKeys('^v')
 Start-Sleep -Milliseconds 250
}
function Look([string]$needle) {
 for ($i=0;$i -lt 30;$i++) {
   foreach ($n in (Nodes)) {
     if ($n.Current.Name -like "*$needle*") { return }
     $p = $null
     if ($n.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$p) -and $p.Current.Value -like "*$needle*") { return }
   }
   Start-Sleep -Milliseconds 280
 }
 throw "Native UI did not show: $needle"
}
function Dump {
 try { Nodes | Select-Object -First 170 | ForEach-Object { Write-Host ("{0} {1} {2}" -f $_.Current.ControlType.ProgrammaticName,$_.Current.AutomationId,$_.Current.Name) } } catch {}
}
function Save-Native([string]$kind,[string]$fmt) {
 $known=@(Get-ChildItem $downloads -File -ErrorAction SilentlyContinue | ForEach-Object FullName)
 $all = @(Nodes | Where-Object { $_.Current.Name -eq $fmt -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' -and !$_.Current.IsOffscreen })
 if (!$all.Count) { $all = @((Select-Node "^$fmt$" 'Button')) }
 $index = 0
 if ($kind -eq 'letter' -and $all.Count -gt 1) { $index = $all.Count - 1 }
 $control = $all[$index]
 try { $control.GetCurrentPattern($scroll).ScrollIntoView() } catch {}
 Focus-Intro
 $control.SetFocus()
 $keys.SendKeys('{ENTER}')
 for($i=0;$i -lt 55;$i++){
   $new=@(Get-ChildItem $downloads -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -eq ('.'+$fmt.ToLower()) -and $_.FullName -notin $known })
   if($new.Count -eq 1){
      Copy-Item $new[0].FullName (Join-Path $verified ($kind+'.'+$fmt.ToLower()))
      Write-Host ("Native download {0}: {1} bytes" -f $new[0].Name,$new[0].Length)
      return
   }
   Start-Sleep -Milliseconds 450
 }
 throw "No actual native file was saved for $kind $fmt"
}
function Edit-Draft([string]$label, [string]$marker) {
 $ed = Select-Node $label 'Edit'
 Click-Node $ed -mouse
 [System.Windows.Forms.Clipboard]::SetText($marker)
 $keys.SendKeys('^{END}{ENTER}^v')
 Look $marker
 Look 'Saved on this device'
 Write-Host "Saved edit: $marker"
}
try {
 Start-Intro
 Hit '^Manual comparison$' 'Hyperlink'
 Hit '^Enter studio$' 'Button'
 Hit '^Profile$' 'Hyperlink'
 $picker = Select-Node '^Choose file:' 'Button'
 $open = $null
 $windows = [System.Windows.Automation.TreeScope]::Children
 function Find-FileDialog {
   $root = Window
   $candidate = @($desktop.FindAll($windows,$always) | Where-Object { $_.Current.Name -match '^(Open|Choose File to Upload|Open file)$' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Window' }) | Select-Object -First 1
   if (!$candidate -and $root) {
     $candidate = @($root.FindAll($treeScope,$always) | Where-Object { $_.Current.Name -match '^(Open|Choose File to Upload|Open file)$' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Window' }) | Select-Object -First 1
   }
   return $candidate
 }
 Focus-Intro
 try { $picker.SetFocus(); $keys.SendKeys(' ') } catch { Write-Host "Picker keyboard activation failed: $_" }
 for ($i=0;$i -lt 20 -and !$open;$i++) { $open = Find-FileDialog; Start-Sleep -Milliseconds 200 }
 if (!$open) {
   try { $picker.GetCurrentPattern($invoke).Invoke() } catch { Write-Host "Picker accessibility activation failed: $_" }
   for ($i=0;$i -lt 22 -and !$open;$i++) { $open = Find-FileDialog; Start-Sleep -Milliseconds 200 }
 }
 if ($open) {
   Write-Host "Native file-picker window: $($open.Current.Name); class $($open.Current.ClassName); PID $($open.Current.ProcessId)"
   $edits = @($open.FindAll($treeScope,$always) | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Edit' })
   $fileName = $edits | Where-Object { $_.Current.Name -match 'File name' -or $_.Current.AutomationId -in @('1148','1001') } | Select-Object -First 1
   $openButton = @($open.FindAll($treeScope,$always) | Where-Object { $_.Current.Name -match '^&?Open$' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
   $sent = $false
   if ($fileName -and $openButton) {
     try {
       $fileName.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($Fixture)
       $openButton.GetCurrentPattern($invoke).Invoke()
       $sent = $true
     } catch { Write-Host "Picker Value/Invoke not available: $_" }
   }
   if (!$sent) {
     $null = $keys.AppActivate($open.Current.ProcessId)
     $null = [NativeClick]::SetForegroundWindow([IntPtr]$open.Current.NativeWindowHandle)
     if ($edits.Count -eq 1) { try { $edits[0].SetFocus() } catch {} }
     [System.Windows.Forms.Clipboard]::SetText($Fixture)
     $keys.SendKeys('%n')
     Start-Sleep -Milliseconds 250
     $keys.SendKeys('^a^v')
     Start-Sleep -Milliseconds 250
     $keys.SendKeys('{ENTER}')
   }
   $lane = 'PDF'
 } else {
   throw 'No inspectable native file dialog; PDF import not verified.'
 }
 Look 'Ana Example'
 Look 'Blue Workshop'
 Look '12 to 4 minutes'
 Write-Host "Native $lane import and owning role verified."
 Hit '^(Work: )?Applications$' 'Hyperlink'
 Hit '^New application$|^Start an application$|^Create application$'
 $posting = @'
Job title: Platform Engineer
Company: Sample Data Cooperative
Requirements
TypeScript
Kubernetes
'@
 Type-Into (Select-Node 'Job description \(paste fallback\)' 'Edit') $posting
 Hit '^Next$' 'Button'
 Hit '^CV$' 'CheckBox'
 Hit '^Cover letter$|^Letter$' 'CheckBox'
 Hit '^Continue$' 'Button'
 Hit '^English$' 'Button'
 Hit '^Create application$' 'Button'
 $review = @(Nodes | Where-Object { $_.Current.Name -eq 'Review Fit' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
 if ($review) { Click-Node $review }
 Look 'TypeScript: Supported'
 Look 'Kubernetes: Not found in profile'
 Look 'Complete the Fit review before opening Draft.'
 $generate = @(Nodes | Where-Object { $_.Current.Name -eq 'Generate CV' -and $_.Current.IsEnabled })
 if ($generate.Count) { throw 'Draft not gated.' }
 $combos = @(Nodes | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.ComboBox' -and $_.Current.Name -match '^Review decision: ' } | ForEach-Object { $_.Current.Name })
 if ($combos.Count -lt 2) { throw 'Expected at least two Fit decisions.' }
 foreach($label in $combos) {
   $item = $label.Substring('Review decision: '.Length)
   $supported = @(Nodes | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.ListItem' -and $_.Current.Name -eq ($item+': Supported') }).Count -gt 0
   $choice = Select-Node ("^"+[Regex]::Escape($label)+"$") 'ComboBox'
   try { $choice.GetCurrentPattern([System.Windows.Automation.ScrollItemPattern]::Pattern).ScrollIntoView() } catch {}
   Focus-Intro
   $choice.SetFocus()
   if ($supported) { $keys.SendKeys('{HOME}{DOWN}') }
   else { $keys.SendKeys('{END}') }
   Start-Sleep -Milliseconds 160
   $keys.SendKeys('{TAB}')
   Start-Sleep -Milliseconds 350
   $confirm = @(Nodes | Where-Object { $_.Current.Name -eq 'Confirm decision' -and $_.Current.IsEnabled }) | Select-Object -First 1
   if (!$confirm) { throw "Could not select a decision for $item (supported=$supported)" }
   Click-Node $confirm
   Write-Host "Reviewed $item (supported=$supported)"
 }
 if (@(Nodes | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.ComboBox' -and $_.Current.Name -match '^Review decision: ' }).Count) {
   throw 'Unexpected pending Fit decisions after confirmation.'
 }
 Hit '^Complete Fit review$' 'Button'
 Write-Host 'Native Fit gate and reviewed decisions verified.'
 Hit '^Generate CV$' 'Button'
 Look '12 to 4 minutes'
 Edit-Draft '^CV draft$' 'Experience reviewed.'
 Hit '^Generate letter$' 'Button'
 Edit-Draft '^Letter draft$' 'Application reviewed.'
 Stop-Intro
 Start-Intro
 # Do not trust an invocation against a half-hydrated landing page.
 # Use the actual native landing link and wait until the saved application
 # appears. If the landing page is still present, retry only that navigation.
 $null = Select-Node '^(Open studio|Your applications)$'
 $saved = $null
 for ($attempt=0; $attempt -lt 3 -and !$saved; $attempt++) {
   $open = @(Nodes | Where-Object { $_.Current.Name -eq 'Open studio' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Hyperlink' }) | Select-Object -First 1
   if ($open) { Click-Node $open -mouse }
   for ($i=0; $i -lt 25 -and !$saved; $i++) {
     $saved = @(Nodes | Where-Object { $_.Current.Name -match 'Platform Engineer' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Hyperlink' }) | Select-Object -First 1
     if (!$saved) { Start-Sleep -Milliseconds 300 }
   }
 }
 if (!$saved) { throw 'Saved application did not appear after reopening Studio.' }
 Click-Node $saved
 $draft = @(Nodes | Where-Object { $_.Current.Name -eq 'Draft' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
 if ($draft) { Click-Node $draft }
 Look 'Experience reviewed.'
 Write-Host 'CV edit restored after full Windows restart.'
 Save-Native 'cv' 'PDF'
 Save-Native 'cv' 'DOCX'
 $letterChooser = @(Nodes | Where-Object { $_.Current.Name -eq 'Cover letter' -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' }) | Select-Object -First 1
 if ($letterChooser) { Click-Node $letterChooser }
 Look 'Application reviewed.'
 Write-Host 'Letter edit restored after full Windows restart.'
 Save-Native 'letter' 'PDF'
 Save-Native 'letter' 'DOCX'
 if ($MockProvider -and $NodeExe) { Test-NativeCredential }
} catch {
 Dump
 throw
} finally {
 Stop-Intro
}
