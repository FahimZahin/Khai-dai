param(

    [ValidateSet(
        "Backup",
        "Check",
        "RestoreCopy"
    )]

    [string]$Mode="Backup",

    [string]$Archive
)

$ErrorActionPreference="Stop"

$dir=Join-Path $env:LOCALAPPDATA "KhaiDai\Recovery"

[void][IO.Directory]::CreateDirectory($dir)

# Khai-Dai PostgreSQL 19 tools

$dirs=@(
    $env:KHAIDAI_PG_BIN

    "$env:ProgramFiles\PostgreSQL\19\bin"

    Get-ChildItem "$env:ProgramFiles\PostgreSQL\*\bin\pg_dump.exe" `
        -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty DirectoryName

    Get-Command pg_dump.exe -All `
        -ErrorAction SilentlyContinue |
        ForEach-Object {
            Split-Path $_.Source
        }
)

$bin=$null

foreach($d in (
    $dirs |
    Where-Object {$_} |
    Select-Object -Unique
)){

    $ok=$true

    foreach($tool in @(
        "pg_dump",
        "pg_restore",
        "psql",
        "createdb"
    )){

        $exe=Join-Path $d "$tool.exe"

        if(!(Test-Path -LiteralPath $exe -PathType Leaf)){
            $ok=$false
            break
        }

        $v=& $exe --version

        if(
            $LASTEXITCODE -ne 0 -or
            "$v" -notmatch '\(PostgreSQL\)\s+19(?:\.|\s|$)'
        ){
            $ok=$false
            break
        }
    }

    if($ok){
        $bin=$d
        break
    }
}

if(!$bin){
    throw "PostgreSQL 19 command-line tools unavailable."
}

Write-Host "Using PostgreSQL 19 tools in $bin" -ForegroundColor Green

function Invoke-DbTool {

    param(
        [string]$Tool,
        [string[]]$Options
    )

    & (Join-Path $bin "$Tool.exe") @Options

    if($LASTEXITCODE -ne 0){
        throw "$Tool failed ($LASTEXITCODE)"
    }
}

$conn=@(
    "-h","127.0.0.1",
    "-p","5432",
    "-U","postgres"
)

if($Mode -eq "Backup"){

    $Archive=Join-Path $dir (
        "kd-"+
        (Get-Date -Format yyyyMMdd-HHmmss)+
        "-"+
        [guid]::NewGuid().ToString("N")+
        ".dump"
    )

    $tmp="$Archive.partial"

    try{

        Write-Host "Creating PostgreSQL backup..." -ForegroundColor Cyan

        Invoke-DbTool pg_dump (
            $conn+@(
                "-Fc",
                "-f",$tmp,
                "khaidai_db"
            )
        )

        Invoke-DbTool pg_restore @(
            "--list",$tmp
        ) | Out-Null

        $hash=(
            Get-FileHash `
                -LiteralPath $tmp `
                -Algorithm SHA256
        ).Hash

        [IO.File]::WriteAllText(
            "$Archive.sha256",
            $hash
        )

        [IO.File]::Move(
            $tmp,
            $Archive
        )

    }finally{

        if(Test-Path -LiteralPath $tmp){

            Remove-Item -LiteralPath $tmp
        }
    }
}

if(!$Archive){

    $Archive=Get-ChildItem `
        $dir `
        -Filter "kd-*.dump" `
        -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1 -ExpandProperty FullName
}

if(!$Archive){
    throw "No backup found."
}

$Archive=(
    Resolve-Path -LiteralPath $Archive
).Path

$actual=(
    Get-FileHash `
        -LiteralPath $Archive `
        -Algorithm SHA256
).Hash

$expected=[IO.File]::ReadAllText(
    "$Archive.sha256"
).Trim()

if($actual -ne $expected){

    throw "Checksum mismatch. Archive verification failed."
}

Invoke-DbTool pg_restore @(
    "--list",$Archive
) | Out-Null

Write-Host "Archive and checksum verified." -ForegroundColor Green
Write-Host $Archive -ForegroundColor Cyan

if($Mode -eq "RestoreCopy"){

    $db="kd_restore_"+[guid]::NewGuid().ToString("N")

    Write-Host "Recovery database: $db" -ForegroundColor Yellow

    Invoke-DbTool createdb (
        $conn+@(
            "-T","template0",
            $db
        )
    )

    Invoke-DbTool pg_restore (
        $conn+@(
            "--single-transaction",
            "--no-owner",
            "--no-privileges",
            "-d",$db,
            $Archive
        )
    )

    Invoke-DbTool psql (
        $conn+@(
            "-X",
            "-v","ON_ERROR_STOP=1",
            "-d",$db,
            "-c",
            "select (select count(*) from restaurant_orders) as orders,(select count(*) from reservations) as bookings;"
        )
    )

    Write-Host "Recovered isolated copy: $db" -ForegroundColor Green
}
