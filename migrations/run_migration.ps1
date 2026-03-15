# Run SmartLead Hub migration via Supabase Management API
$token = "sbp_5181cad2d5a4469945a235638ec07a5473801383"
$projectId = "sxopvknkzruwvdzwtewc"
$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

# Read SQL file
$sqlFile = Join-Path $PSScriptRoot "001_create_core_tables.sql"
$sql = Get-Content $sqlFile -Raw

# Escape for JSON
$escapedSql = $sql -replace '\\', '\\\\' -replace '"', '\"' -replace "`r`n", '\n' -replace "`n", '\n' -replace "`t", '\t'

$body = "{`"query`": `"$escapedSql`"}"

Write-Host "Running migration..." -ForegroundColor Cyan
try {
    $response = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$projectId/database/query" -Method POST -Headers $headers -Body $body
    Write-Host "Migration completed successfully!" -ForegroundColor Green
    $response | ConvertTo-Json -Depth 5
} catch {
    Write-Host "Migration failed:" -ForegroundColor Red
    $_.Exception.Message
}
