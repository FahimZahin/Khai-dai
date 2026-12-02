$ErrorActionPreference = "Stop"
$base = "http://localhost:8090"
$ids = @()
$passed = $false

$secure = Read-Host "Enter Admin API Key" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)

try {
    $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}

$headers = @{"X-Admin-Key"=$key}

try {
    Write-Host "`n===== PHASE 5.5 INTEGRATION TEST =====" -ForegroundColor Cyan

    # CLEAN UP PREVIOUS INCOMPLETE TEST RUNS
    Write-Host "`n1. CLEAN PREVIOUS TEST DATA" -ForegroundColor Cyan

    $adminResponse = Invoke-WebRequest "$base/api/admin/reservations" -Headers $headers -UseBasicParsing
    $existing = ConvertFrom-Json -InputObject $adminResponse.Content

    foreach ($item in $existing) {
        if (
            $item.customerName -like "Phase55 Final Test *" -and
            $item.status -in @("PENDING","CONFIRMED")
        ) {
            $null = Invoke-RestMethod "$base/api/admin/reservations/$($item.id)/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"CANCELLED"}'
            Write-Host "Previous test reservation $($item.id) cancelled."
        }
    }

    # CHECK AVAILABILITY
    Write-Host "`n2. CHECK AVAILABILITY" -ForegroundColor Cyan

    $start = (Get-Date).Date.AddDays(7).AddHours(18).ToString("yyyy-MM-ddTHH:mm:ss")
    $duration = 90

    $availabilityResponse = Invoke-WebRequest "$base/api/reservations/availability?start=$([uri]::EscapeDataString($start))&durationMinutes=$duration" -UseBasicParsing

    $availabilityData = ConvertFrom-Json -InputObject $availabilityResponse.Content

    $tables = @()

    foreach ($value in $availabilityData) {
        if ($value -is [System.Array]) {
            foreach ($nestedValue in $value) {
                $tables += [int]$nestedValue
            }
        }
        else {
            $tables += [int]$value
        }
    }

    Write-Host "Available tables: $($tables -join ', ')"

    if ($tables.Count -lt 3) {
        throw "At least three available tables are required."
    }

    $t1 = $tables[0]
    $t2 = $tables[1]
    $t3 = $tables[2]

    # CREATE RESERVATION ONE
    Write-Host "`n3. CREATE RESERVATION ONE" -ForegroundColor Cyan

    $booking1 = @{
        customerName = "Phase55 Final Test One"
        customerPhone = "01700000561"
        customerEmail = "phase55-final1@example.com"
        partySize = 2
        tableNumber = $t1
        reservationStart = $start
        durationMinutes = 90
        specialRequest = "PHASE55 TEST"
    }

    $r1 = Invoke-RestMethod "$base/api/reservations" -Method POST -ContentType "application/json" -Body ($booking1 | ConvertTo-Json -Compress)

    $ids += [long]$r1.id

    Write-Host "Reservation 1: $($r1.id)" -ForegroundColor Green

    # CREATE RESERVATION TWO
    Write-Host "`n4. CREATE RESERVATION TWO" -ForegroundColor Cyan

    $booking2 = @{
        customerName = "Phase55 Final Test Two"
        customerPhone = "01700000562"
        customerEmail = "phase55-final2@example.com"
        partySize = 3
        tableNumber = $t2
        reservationStart = $start
        durationMinutes = 90
        specialRequest = "PHASE55 TEST"
    }

    $r2 = Invoke-RestMethod "$base/api/reservations" -Method POST -ContentType "application/json" -Body ($booking2 | ConvertTo-Json -Compress)

    $ids += [long]$r2.id

    Write-Host "Reservation 2: $($r2.id)" -ForegroundColor Green

    # ADMIN API VERIFICATION
    Write-Host "`n5. ADMIN API VERIFICATION" -ForegroundColor Cyan

    $adminResponse = Invoke-WebRequest "$base/api/admin/reservations" -Headers $headers -UseBasicParsing
    $adminData = ConvertFrom-Json -InputObject $adminResponse.Content

    $found = $false

    foreach ($item in $adminData) {
        if ([string]$item.id -eq [string]$r2.id) {
            $found = $true
            break
        }
    }

    if (!$found) {
        throw "New reservation missing from admin API."
    }

    Write-Host "ADMIN API PASSED" -ForegroundColor Green

    # OVERLAPPING RESCHEDULE
    Write-Host "`n6. TEST OVERLAPPING RESCHEDULE" -ForegroundColor Cyan

    $conflictBody = @{
        tableNumber = $t1
        reservationStart = $start
        durationMinutes = 90
    } | ConvertTo-Json -Compress

    $conflictPassed = $false

    try {
        $null = Invoke-RestMethod "$base/api/admin/reservations/$($r2.id)/reschedule" -Method PATCH -Headers $headers -ContentType "application/json" -Body $conflictBody
    }
    catch {
        if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 409) {
            $conflictPassed = $true
        }
        else {
            throw
        }
    }

    if (!$conflictPassed) {
        throw "Expected HTTP 409 conflict was not received."
    }

    Write-Host "OVERLAP PROTECTION PASSED" -ForegroundColor Green

    # SUCCESSFUL RESCHEDULE
    Write-Host "`n7. TEST SUCCESSFUL RESCHEDULE" -ForegroundColor Cyan

    $rescheduleBody = @{
        tableNumber = $t3
        reservationStart = $start
        durationMinutes = 120
    } | ConvertTo-Json -Compress

    $updated = Invoke-RestMethod "$base/api/admin/reservations/$($r2.id)/reschedule" -Method PATCH -Headers $headers -ContentType "application/json" -Body $rescheduleBody

    if (
        [string]$updated.tableNumber -ne [string]$t3 -or
        [string]$updated.durationMinutes -ne "120"
    ) {
        throw "Reschedule response values do not match."
    }

    Write-Host "RESCHEDULE PASSED" -ForegroundColor Green

    # FINAL ADMIN VERIFICATION
    Write-Host "`n8. FINAL ADMIN VERIFICATION" -ForegroundColor Cyan

    $finalResponse = Invoke-WebRequest "$base/api/admin/reservations" -Headers $headers -UseBasicParsing
    $finalData = ConvertFrom-Json -InputObject $finalResponse.Content

    $verified = $false

    foreach ($item in $finalData) {
        if ([string]$item.id -eq [string]$r2.id) {
            if (
                [string]$item.tableNumber -eq [string]$t3 -and
                [string]$item.durationMinutes -eq "120"
            ) {
                $verified = $true
            }
            break
        }
    }

    if (!$verified) {
        throw "Final admin verification failed."
    }

    Write-Host "FINAL ADMIN VERIFICATION PASSED" -ForegroundColor Green

    $passed = $true

    Write-Host "`nALL PHASE 5.5 TESTS PASSED" -ForegroundColor Green
}
catch {
    Write-Host "`nTEST FAILED: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    Write-Host "`n9. AUTOMATIC CLEANUP" -ForegroundColor Cyan

    foreach ($id in $ids) {
        try {
            $result = Invoke-RestMethod "$base/api/admin/reservations/$id/status" -Method PATCH -Headers $headers -ContentType "application/json" -Body '{"status":"CANCELLED"}'

            Write-Host "Reservation ${id}: $($result.status)" -ForegroundColor Green
        }
        catch {
            Write-Host "Cleanup warning ${id}: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }

    Remove-Variable key,secure,ptr,headers -ErrorAction SilentlyContinue
}

if (!$passed) {
    throw "Phase 5.5 integration test failed."
}

Write-Host "`nPHASE 5.5 COMPLETE" -ForegroundColor Green
