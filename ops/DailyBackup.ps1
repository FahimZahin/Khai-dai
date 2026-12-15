param(
    [ValidateSet(
        "Install",
        "Run",
        "Status",
        "Disable"
    )]
    [string]$Mode="Status"
)

$ErrorActionPreference="Stop"

$base=Join-Path $env:LOCALAPPDATA "KhaiDai"

$store=Join-Path $base "Recovery"

$secret=Join-Path $base "scheduled-db.xml"

$log=Join-Path $base "daily.log"

$job="KhaiDai-Daily-Backup"

$scriptPath=Join-Path $PSScriptRoot "Recovery.ps1"

[void][IO.Directory]::CreateDirectory($store)

function Get-LastArchive {

    Get-ChildItem `
        -LiteralPath $store `
        -Filter "kd-*.dump" `
        -File |
        Sort-Object LastWriteTimeUtc -Descending |
        Select-Object -First 1
}

function Test-RecentArchive {

    $file=Get-LastArchive

    if(!$file){
        throw "No archive found."
    }

    & $scriptPath -Mode Check -Archive $file.FullName

    $age=(
        [datetime]::UtcNow-$file.LastWriteTimeUtc
    ).TotalHours

    Write-Host (
        "Last archive age: {0:N1} hours" -f $age
    )

    if($age -gt 26 -or $age -lt 0){
        throw "Backup overdue or system clock incorrect."
    }
}

function Invoke-BackupJob {

    param($cred)

    $old=$env:PGPASSWORD

    try{

        $prev=Get-LastArchive

        $env:PGPASSWORD=$cred.GetNetworkCredential().Password

        & $scriptPath -Mode Backup

        $env:PGPASSWORD=$old

        $new=Get-LastArchive

        if(
            !$new -or
            !$new.Length -or
            $prev.Name -eq $new.Name
        ){
            throw "No new archive created."
        }

        Test-RecentArchive

        Add-Content `
            -LiteralPath $log `
            -Value "$(Get-Date -Format s) PASS $($new.Name)"

        Write-Host "Automatic backup completed." -ForegroundColor Green

    }catch{

        Add-Content `
            -LiteralPath $log `
            -Value "$(Get-Date -Format s) FAILED"

        throw

    }finally{

        $env:PGPASSWORD=$old
    }
}

if($Mode -eq "Status"){

    Write-Host "`n===== BACKUP HEALTH =====" -ForegroundColor Cyan

    if(Test-Path $log){

        Write-Host "`nRecent backup history:" -ForegroundColor Yellow

        Get-Content $log -Tail 5
    }

    $task=Get-ScheduledTask `
        -TaskName $job `
        -ErrorAction SilentlyContinue

    if($task){

        $task |
            Get-ScheduledTaskInfo |
            Format-List LastRunTime,NextRunTime,LastTaskResult

        Write-Host "Task state: $($task.State)"
    }

    Test-RecentArchive

    if(!$task -or $task.State -eq "Disabled"){
        throw "Daily task not active."
    }

    if(
        !(Test-Path $log) -or
        (Get-Content $log -Tail 1) -notmatch " PASS "
    ){
        throw "Last backup job did not succeed."
    }

    Write-Host "Backup health check passed." -ForegroundColor Green

    return
}

if($Mode -eq "Disable"){

    Disable-ScheduledTask `
        -TaskName $job |
        Out-Null

    if(Test-Path $secret){

        Remove-Item -LiteralPath $secret
    }

    Write-Host "Automatic backups disabled." -ForegroundColor Yellow

    return
}

if($Mode -eq "Run"){

    if(!(Test-Path $secret)){
        throw "Stored backup credential missing. Run Install."
    }

    Invoke-BackupJob (
        Import-Clixml -LiteralPath $secret
    )

    return
}

if($env:OS -ne "Windows_NT"){
    throw "Install on Windows only."
}

$who=[Security.Principal.WindowsIdentity]::GetCurrent().Name

Write-Host "Windows account: $who" -ForegroundColor Cyan

$pw=Read-Host "PostgreSQL password for postgres" -AsSecureString

if(!$pw.Length){
    throw "Empty password."
}

$cred=[pscredential]::new(
    "postgres",
    $pw
)

Write-Host "`nTesting first backup..." -ForegroundColor Cyan

Invoke-BackupJob $cred

$cred | Export-Clixml -LiteralPath $secret

Copy-Item `
    -LiteralPath $scriptPath `
    -Destination $base `
    -Force

Copy-Item `
    -LiteralPath $PSCommandPath `
    -Destination $base `
    -Force

$runner=Join-Path $base "DailyBackup.ps1"

$action=New-ScheduledTaskAction `
    -Execute "$PSHOME\powershell.exe" `
    -Argument ('-NoProfile -NonInteractive -File "'+$runner+'" -Mode Run')

$trigger=New-ScheduledTaskTrigger `
    -Daily `
    -At "02:00"

$user=New-ScheduledTaskPrincipal `
    -UserId $who `
    -LogonType Interactive `
    -RunLevel Limited

$settings=New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 15) `
    -ExecutionTimeLimit (New-TimeSpan -Hours 2) `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries

Register-ScheduledTask `
    -TaskName $job `
    -Action $action `
    -Trigger $trigger `
    -Principal $user `
    -Settings $settings `
    -Force |
    Out-Null

Enable-ScheduledTask `
    -TaskName $job |
    Out-Null

Write-Host "Daily backup installed at 02:00 local time." -ForegroundColor Green
