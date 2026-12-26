param(
  [string]$WavePath = ""
)

# DayCue Windows local dictation helper.
# Protocol: stdout carries only UTF-8 JSON lines:
#   {"type":"ready","locale":"zh-CN"}
#   {"type":"hypothesis","text":"..."}
#   {"type":"result","text":"...","confidence":0.86}
#   {"type":"error","code":"no-audio|no-permission|unavailable|network|unknown"}
# Diagnostics must never be written to stdout.

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = [Console]::OutputEncoding

function Emit {
  param([hashtable]$Payload)
  $json = $Payload | ConvertTo-Json -Compress -Depth 4
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

try {
  Add-Type -AssemblyName System.Speech

  $recognizers = [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()
  if (-not $recognizers -or $recognizers.Count -eq 0) {
    Emit @{ type = 'error'; code = 'unavailable' }
    exit 0
  }

  $uiCulture = [System.Globalization.CultureInfo]::CurrentUICulture.Name
  $recognizer = $recognizers | Where-Object { $_.Culture.Name -like 'zh-*' } | Select-Object -First 1
  if (-not $recognizer) {
    $recognizer = $recognizers | Where-Object { $_.Culture.Name -eq $uiCulture } | Select-Object -First 1
  }
  if (-not $recognizer) {
    $recognizer = $recognizers | Select-Object -First 1
  }

  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($recognizer)
  $engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))

  try {
    if ($WavePath -and (Test-Path -LiteralPath $WavePath)) {
      $resolved = (Resolve-Path -LiteralPath $WavePath).Path
      $engine.SetInputToWaveFile($resolved)
    }
    else {
      $engine.SetInputToDefaultAudioDevice()
    }
  }
  catch {
    $message = [string]$_.Exception.Message
    if ($message -match '(?i)denied|permission|disabled|not allowed|access') {
      Emit @{ type = 'error'; code = 'no-permission' }
    }
    else {
      Emit @{ type = 'error'; code = 'no-audio' }
    }
    exit 0
  }

  $null = Register-ObjectEvent -InputObject $engine -EventName SpeechHypothesized -SourceIdentifier 'daycue.hyp'
  $null = Register-ObjectEvent -InputObject $engine -EventName SpeechRecognized -SourceIdentifier 'daycue.rec'
  $null = Register-ObjectEvent -InputObject $engine -EventName RecognizeCompleted -SourceIdentifier 'daycue.done'

  $engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
  Emit @{ type = 'ready'; locale = [string]$recognizer.Culture.Name }

  while ($true) {
    $ev = Wait-Event -Timeout 0.1
    if ($null -eq $ev) { continue }

    $source = [string]$ev.SourceIdentifier
    $args = $ev.SourceEventArgs
    Remove-Event -EventIdentifier $ev.EventIdentifier

    if ($source -eq 'daycue.hyp') {
      $text = [string]$args.Result.Text
      if ($text -and $text.Trim().Length -gt 0) {
        Emit @{ type = 'hypothesis'; text = $text.Trim() }
      }
    }
    elseif ($source -eq 'daycue.rec') {
      $text = [string]$args.Result.Text
      if ($text -and $text.Trim().Length -gt 0) {
        Emit @{ type = 'result'; text = $text.Trim(); confidence = [double]$args.Result.Confidence }
      }
    }
    elseif ($source -eq 'daycue.done') {
      if ($args.Error) {
        Emit @{ type = 'error'; code = 'unknown' }
      }
      else {
        Emit @{ type = 'end' }
      }
      break
    }
  }
}
catch {
  Emit @{ type = 'error'; code = 'unknown' }
}
