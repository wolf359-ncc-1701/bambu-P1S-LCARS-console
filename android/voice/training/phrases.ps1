param([Parameter(Mandatory)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $OutputDirectory
New-Item -ItemType Directory -Force -Path 'phrase'|Out-Null
Add-Type -AssemblyName System.Speech
Add-Type -TypeDefinition @'
using System;
using System.Speech.Synthesis;
using System.Speech.AudioFormat;
using System.Collections.Generic;
public class TimedPhrase {
  public static string make(SpeechSynthesizer tts, string text, string path) {
    List<string> timing = new List<string>();
    EventHandler<SpeakProgressEventArgs> f=(s,e)=>timing.Add(e.CharacterPosition+"/"+(int)e.AudioPosition.TotalMilliseconds);
    tts.SpeakProgress += f;
    try{
      tts.SetOutputToWaveFile(path,new SpeechAudioFormatInfo(16000,AudioBitsPerSample.Sixteen,AudioChannel.Mono));
      tts.Speak(text);
      tts.SetOutputToNull();
      return String.Join(",",timing);
    } finally {tts.SpeakProgress -= f;}
  }
}
'@ -ReferencedAssemblies @([System.Speech.Synthesis.SpeechSynthesizer].Assembly.Location,'System.ComponentModel.Primitives','System.Collections')
$tts=[System.Speech.Synthesis.SpeechSynthesizer]::new()
$zh=@('显示温度','开灯','关灯','显示历史','打开设备信息','我的打印机怎么样了','现在几点了','切换到控制界面','请问还剩多少层','能不能帮我看下进度','电量多少','返回上一页','查询温度','给我看看今天的图表','播放录像','打开这个文件','重新加载','把音量降低一点','上一个','调低亮度','进入主页','报一下进度','切换界面','音量三成')
$en=@('check the temperature','how much is left','open settings','show me the alerts','change the volume','tell me the time','turn on the lamp','dim the lights','brighter','lower the volume','read the temperature','can you hear me','show progress','what is the power level','please help me','go to the next page','turn off the light','open the files','open the camera','show me a graph','check history','play video','turn it down','stop listening')
$rows=[System.Collections.Generic.List[object]]::new()
try{
foreach($voice in @('Microsoft Huihui','Microsoft Yaoyao','Microsoft Kangkang','Microsoft Zira Desktop')){
 $tts.SelectVoice($voice)
 $v=$voice.Split(' ')[1]
 $phrases=if($v -eq 'Zira'){$en}else{$zh}
 $prefix=if($v -eq 'Zira'){'computer '}else{'电脑'}
 foreach($rate in @(1,3,4,5,6,7)){
 $tts.Rate=$rate
 for($i=0;$i -lt $phrases.Length;$i++){
  $p='phrase/'+$v+'-'+$rate+'-'+$i+'.wav'
  $times=[TimedPhrase]::make($tts,$prefix+$phrases[$i],(Join-Path (Get-Location) $p))
  $rows.Add([pscustomobject]@{file=$p;v=$v;r=$rate;times=$times})
  if($rows.Count -le 2){"times $times"}
 }
 $rows|ConvertTo-Json -Depth 3|Set-Content -LiteralPath phrase.json -Encoding utf8
 }
 "Wrote $($rows.Count) phrases"
}
}finally{$tts.Dispose()}
