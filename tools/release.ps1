#Requires -Version 7.0
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
$root=[IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$out=[IO.Path]::GetFullPath($OutputDirectory,$PWD.Path)
if($out -eq $root -or $out.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){
    throw 'Choose a release directory outside the repository.'
}
$manifest=& node (Join-Path $PSScriptRoot 'preflight.cjs') --manifest
if($LASTEXITCODE -ne 0){throw 'Manifest review failed.'}
$m=$manifest | ConvertFrom-Json
& node --test --test-reporter=spec (Join-Path $root 'tests/core.test.cjs') | Select-Object -Last 8 | Out-Host
if($LASTEXITCODE -ne 0){throw 'Test failed.'}
$null=[IO.Directory]::CreateDirectory($out)
if((Get-Item -LiteralPath $out -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Choose a plain output directory.'}
$prefix='FamilyGate-'+$m.version
$names=@($prefix,($prefix+'-source'))
$checks=Join-Path $out 'SHA256SUMS.txt'
foreach($n in $names){
    if(Test-Path -LiteralPath (Join-Path $out ($n+'.zip'))){throw 'A previous package exists. Choose another directory.'}
}
if(Test-Path -LiteralPath $checks){throw 'A checksum file already exists. Choose another directory.'}
function New-FamilyGateArchive([string]$Name,[string[]]$Files){
    $dest=Join-Path $out ($Name+'.zip')
    $z=[IO.Compression.ZipFile]::Open($dest,[IO.Compression.ZipArchiveMode]::Create)
    try{
        foreach($rel in ($Files|Sort-Object)){
            $full=[IO.Path]::GetFullPath((Join-Path $root $rel))
            if(!$full.StartsWith($root+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid path.'}
            $entry=$z.CreateEntry($Name+'/'+$rel,[IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime=[DateTimeOffset]::new(2026,12,29,0,0,0,[TimeSpan]::Zero)
            $source=[IO.File]::OpenRead($full)
            try{
                $target=$entry.Open()
                try{$source.CopyTo($target)}finally{$target.Dispose()}
            }finally{$source.Dispose()}
        }
    }finally{$z.Dispose()}
    $verify=[IO.Compression.ZipFile]::OpenRead($dest)
    try{
        if($verify.Entries.Count -ne $Files.Count){throw 'Missing archive member.'}
        foreach($entry in $verify.Entries){
            $rel=$entry.FullName.Substring($Name.Length+1)
            if($rel -cnotin $Files){throw 'Unexpected archive member.'}
            $s=$entry.Open()
            try{$got=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($s))}finally{$s.Dispose()}
            $want=(Get-FileHash -LiteralPath (Join-Path $root $rel) -Algorithm SHA256).Hash
            if($got -ne $want){throw 'File verification failed.'}
        }
    }finally{$verify.Dispose()}
    $hash=(Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash.ToLowerInvariant()
    return $hash+'  '+[IO.Path]::GetFileName($dest)
}
$rows=@((New-FamilyGateArchive $names[0] $m.userFiles),(New-FamilyGateArchive $names[1] $m.source))
[IO.File]::WriteAllLines($checks,[string[]]$rows,[Text.UTF8Encoding]::new($false))
$rows
