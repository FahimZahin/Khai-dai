$ErrorActionPreference = "Stop"
$base = "http://localhost:8090"
$id1 = $null
$id2 = $null
$headers = $null

function Get-HttpStatus($e) {
    if ($e.Exception.Response) { return [int]$e.Exception.Response.StatusCode }
    return 0
}

function Add-FlatRecords($value,$list) {
    if ($null -eq $value) { return }
    if ($value -is [System.Array]) {
        foreach ($entry in $value) { Add-FlatRecords $entry $list }
    } else {
        $list.Add($value)
    }
}

function Get-AdminReservations {
    $response = Invoke-WebRequest "$base/api/admin/reservations" -Headers $headers -UseBasicParsing
    $parsed = ConvertFrom-Json -InputObject $response.Content
    $records = New-Object 'System.Collections.Generic.List[object]'
    Add-FlatRecords $parsed $records
    return ,$records
}

$secure = Read-Host "Enter Admin API Key" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
$headers = @{"X-Admin-Key"=$key}

try {
    Write-Host "`n===== PHASE 5.6 INTEGRATION TEST =====" -ForegroundColor Cyan
    $start = (Get-Date).Date.AddDays(10).AddHours(18).ToString("yyyy-MM-ddTHH:mm:ss")
    $uri = "$base/api/reservations/availability?start=$([uri]::EscapeDataString($start))&durationMinutes=90"
    $availabilityResponse = Invoke-WebRequest $uri -UseBasicParsing
    if ([int]$availabilityResponse.StatusCode -ne 200) { throw "Availability API failed." }
    $available = ConvertFrom-Json -InputObject $availabilityResponse.Content
    $tables = @()
    foreach ($entry in $available) {
        if ($entry -is [System.Array]) {
            foreach ($nested in $entry) { $tables += [int]$nested }
        } elseif ($null -ne $entry) {
            $tables += [int]$entry
        }
    }
    if ($tables.Count -lt 2) { throw "At least two available tables are required." }
    $t1 = [int]$tables[0]
    $t2 = [int]$tables[1]
    Write-Host "Availability PASSED. Tables: $t1, $t2" -ForegroundColor Green

    Write-Host "`n1. CREATE TEST RESERVATIONS" -ForegroundColor Cyan
    $email1 = "phase56-completed@example.com"
    $email2 = "phase56-noshow@example.com"
    $b1 = @{customerName="Phase56 Completed Test";customerPhone="01700000561";customerEmail=$email1;partySize=2;tableNumber=$t1;reservationStart=$start;durationMinutes=90;specialRequest="PHASE56 AUTOMATED TEST"}
    $r1 = Invoke-RestMethod "$base/api/reservations" -Method POST -ContentType "application/json" -Body ($b1 | ConvertTo-Json -Compress)
    $id1 = [string]$r1.id
    if ([string]::IsNullOrWhiteSpace($id1)) { throw "First reservation ID was not returned." }

    $b2 = @{customerName="Phase56 NoShow Test";customerPhone="01700000562";customerEmail=$email2;partySize=2;tableNumber=$t2;reservationStart=$start;durationMinutes=90;specialRequest="PHASE56 AUTOMATED TEST"}
    $r2 = Invoke-RestMethod "$base/api/reservations" -Method POST -ContentType "application/json" -Body ($b2 | ConvertTo-Json -Compress)
    $id2 = [string]$r2.id
    if ([string]::IsNullOrWhiteSpace($id2)) { throw "Second reservation ID was not returned." }
    Write-Host "Created reservations: $id1, $id2" -ForegroundColor Green

    Write-Host "`n2. CONFIRM BOTH RESERVATIONS" -ForegroundColor Cyan
    $c1 = Invoke-RestMethod "$base/api/admin/reservations/$id1/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"CONFIRMED"}'
    $c2 = Invoke-RestMethod "$base/api/admin/reservations/$id2/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"CONFIRMED"}'
    if ($c1.status -ne "CONFIRMED" -or $c2.status -ne "CONFIRMED") { throw "Confirmation failed." }
    Write-Host "Both confirmations PASSED" -ForegroundColor Green

    Write-Host "`n3. TEST COMPLETED TRANSITION" -ForegroundColor Cyan
    $completed = Invoke-RestMethod "$base/api/admin/reservations/$id1/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"COMPLETED"}'
    if ($completed.status -ne "COMPLETED") { throw "COMPLETED transition failed." }
    Write-Host "COMPLETED transition PASSED" -ForegroundColor Green

    Write-Host "`n4. TEST NO_SHOW TRANSITION" -ForegroundColor Cyan
    $noShow = Invoke-RestMethod "$base/api/admin/reservations/$id2/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"NO_SHOW"}'
    if ($noShow.status -ne "NO_SHOW") { throw "NO_SHOW transition failed." }
    Write-Host "NO_SHOW transition PASSED" -ForegroundColor Green

    Write-Host "`n5. TEST INVALID TERMINAL TRANSITION" -ForegroundColor Cyan
    $invalidPassed = $false
    try {
        $null = Invoke-RestMethod "$base/api/admin/reservations/$id1/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"NO_SHOW"}'
    } catch {
        if ((Get-HttpStatus $_) -eq 409) { $invalidPassed = $true } else { throw }
    }
    if (!$invalidPassed) { throw "Expected HTTP 409 was not returned." }
    Write-Host "Invalid transition protection PASSED (409)" -ForegroundColor Green

    Write-Host "`n6. VERIFY ADMIN API" -ForegroundColor Cyan
    $all = Get-AdminReservations
    $v1 = $null
    $v2 = $null
    foreach ($item in $all) {
        if ([string]$item.customerEmail -eq $email1) { $v1 = $item }
        if ([string]$item.customerEmail -eq $email2) { $v2 = $item }
    }
    if ($null -eq $v1) { throw "Completed reservation missing from Admin API. ID=$id1" }
    if ($null -eq $v2) { throw "No-show reservation missing from Admin API. ID=$id2" }
    if ([string]$v1.status -ne "COMPLETED") { throw "Expected COMPLETED, got $($v1.status)." }
    if ([string]$v2.status -ne "NO_SHOW") { throw "Expected NO_SHOW, got $($v2.status)." }
    Write-Host "Admin reservation $id1 : $($v1.status)" -ForegroundColor Green
    Write-Host "Admin reservation $id2 : $($v2.status)" -ForegroundColor Green
    Write-Host "`nALL PHASE 5.6 TESTS PASSED" -ForegroundColor Green
}
catch {
    Write-Host "`nPHASE 5.6 FAILED: $($_.Exception.Message)" -ForegroundColor Red
    throw
}
finally {
    Write-Host "`nCLEANUP CHECK" -ForegroundColor Cyan
    foreach ($testId in @($id1,$id2)) {
        if ([string]::IsNullOrWhiteSpace([string]$testId)) { continue }
        try {
            $records = Get-AdminReservations
            $record = $null
            foreach ($entry in $records) {
                if ([string]$entry.id -eq [string]$testId) { $record = $entry; break }
            }
            if ($null -ne $record -and @("PENDING","CONFIRMED") -contains [string]$record.status) {
                $cancelled = Invoke-RestMethod "$base/api/admin/reservations/$testId/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"CANCELLED"}'
                Write-Host "Test reservation ${testId}: $($cancelled.status)" -ForegroundColor Green
            } else {
                Write-Host "Test reservation ${testId}: terminal status retained." -ForegroundColor Gray
            }
        } catch {
            Write-Host "Cleanup warning ${testId}: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    Remove-Variable key,secure,ptr,headers -ErrorAction SilentlyContinue
}