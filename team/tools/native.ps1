param(
    [Parameter(Mandatory=$true)][string]$Ndk,
    [Parameter(Mandatory=$true)][string]$Out,
    [string[]]$Targets=@('arm64-v8a','armeabi-v7a','x86_64','x86')
)
$ErrorActionPreference = 'Stop'
$abi = @{
    'arm64-v8a'=@('arm64','aarch64-linux-android26')
    'armeabi-v7a'=@('arm','armv7a-linux-androideabi26')
    'x86_64'=@('amd64','x86_64-linux-android26')
    'x86'=@('386','i686-linux-android26')
}
$env:GOOS='android'
$env:CGO_ENABLED='1'
$env:GOARM='7'
$bin=Join-Path $Ndk 'toolchains\llvm\prebuilt\windows-x86_64\bin'
Push-Location "$PSScriptRoot\..\native"
try {
    foreach ($target in $Targets) {
        if (!$abi.ContainsKey($target)) { throw 'Unknown ABI' }
        $env:GOARCH=$abi[$target][0]
        $env:CC='"'+$bin+'\clang.exe" --target='+$abi[$target][1]
        $env:CXX='"'+$bin+'\clang++.exe" --target='+$abi[$target][1]
        $dest=Join-Path $Out $target
        New-Item -ItemType Directory -Force -Path $dest | Out-Null
        go build -mod=readonly -tags ts_omit_logtail -buildmode=c-shared -trimpath -buildvcs=false -ldflags '-s -w -buildid= -extldflags=-Wl,-z,max-page-size=16384' -o "$dest\liblcarslink.so" .
        if ($LASTEXITCODE -ne 0) { throw "Cannot build $target" }
        Write-Output "Built $target"
    }
} finally { Pop-Location }
