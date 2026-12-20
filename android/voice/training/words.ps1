param([Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
$dst=(New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
Set-Location -LiteralPath $dst
Add-Type -AssemblyName System.Speech
$tts=[System.Speech.Synthesis.SpeechSynthesizer]::new()
$format=[System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(16000,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)
New-Item -ItemType Directory -Force -Path "samples" |Out-Null
$items=[System.Collections.Generic.List[object]]::new()
try{
foreach($voice in @('Microsoft Huihui','Microsoft Zira Desktop','Microsoft Yaoyao','Microsoft Kangkang')){
 $tts.SelectVoice($voice)
 $v=$voice.Split(' ')[1]
 $i=0
 foreach($line in (Get-Content -LiteralPath "$PSScriptRoot/acoustic.txt" -Encoding utf8)){
  $i++
  $locale,$id,$sentence=$line -split '\|',3
  if(!$sentence -or ($sentence -match '[\u3400-\u9fff]') -eq ($v -eq 'Zira')){continue}
  foreach($rate in @(0,3,6)){
  if ($rate -eq 6 -and $id -notin @('wake','none') -and ($sentence -notmatch '^(电脑|computer)')) {continue}
  $tts.Rate=$rate
  $name='samples/'+$v+'-'+$i+'-r'+$rate+'.wav'
  $file=Join-Path $dst $name
  if(!(Test-Path -LiteralPath $file)){
    $tts.SetOutputToWaveFile($file,$format)
    $tts.Speak($sentence)
    $tts.SetOutputToNull()
  }
  $items.Add([pscustomobject]@{n=$i;voice=$v;rate=$rate;file=$name;text=$sentence;expected=$id})
  }
 }
 $items|ConvertTo-Json -Depth 3|Set-Content -Encoding utf8 'spoken.json'
 "Generated $($items.Count)"
}
}finally{$tts.Dispose()}
