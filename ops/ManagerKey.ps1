param(
    [Parameter(Mandatory=$true)]
    [string]$Name,

    [ValidateSet("manager","cashier","accountant","inventory","host")]
    [string]$Role="manager",

    [switch]$Revoke
)

$ErrorActionPreference="Stop"

if(
    $Name -cnotmatch '^[a-z][a-z0-9_-]{1,31}$' -or
    $Name -eq "owner"
){
    throw "Choose a lowercase manager ID, 2-32 characters."
}

$list=@(
    (
        [Environment]::GetEnvironmentVariable(
            "KHAIDAI_MANAGERS",
            "User"
        ) -split ","
    ) | Where-Object {$_}
)

$rest=@(
    $list | Where-Object {
        !$_.StartsWith("$Name=") -and !$_.StartsWith("${Name}:")
    }
)

if($Revoke){

    if($rest.Count -eq $list.Count){
        throw "Unknown manager."
    }

}else{

    if($rest.Count -ne $list.Count){
        throw "Manager already exists. Revoke before replacing."
    }

    $rng=[Security.Cryptography.RandomNumberGenerator]::Create()
    $sha=[Security.Cryptography.SHA256]::Create()

    try{

        $bytes=New-Object byte[] 32

        $rng.GetBytes($bytes)

        $secret=[BitConverter]::ToString(
            $bytes
        ).Replace("-","").ToLowerInvariant()

        $hash=$sha.ComputeHash(
            [Text.Encoding]::UTF8.GetBytes($secret)
        )

        $rest+=(
            "${Name}:$($Role.ToLowerInvariant())="+
            [BitConverter]::ToString(
                $hash
            ).Replace("-","").ToLowerInvariant()
        )

    }finally{

        $rng.Dispose()
        $sha.Dispose()
    }
}

$value=$rest -join ","

[Environment]::SetEnvironmentVariable(
    "KHAIDAI_MANAGERS",
    $value,
    "User"
)

$env:KHAIDAI_MANAGERS=$value

if(!$Revoke){

    Write-Host "Manager created: $Name" -ForegroundColor Green

    Write-Host "Save this key privately now:" -ForegroundColor Yellow

    Write-Host $secret -ForegroundColor Cyan

}else{

    Write-Host "Manager revoked: $Name" -ForegroundColor Green
}

Write-Host "Reload manager configuration and restart Spring Boot."
