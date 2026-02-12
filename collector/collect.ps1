<#
Net Atlas PowerShell collector (MVP)

Goals:
- Emit JSON to stdout
- Enumerate live TCP and UDP endpoints with OwningProcess PID
- Enrich with process metadata via CIM

Notes:
- Some properties may require elevation; failures must be handled gracefully.
- This script is invoked by the Electron main process.

Outputs:
{
  collectedAt: ISO8601,
  host: {...},
  processes: [...],
  connections: [...]
}
#>

$ErrorActionPreference = "Stop"

function Safe-GetCimProcess {
  param([int]$ProcessId)

  try {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$ProcessId" -ErrorAction Stop
    return [pscustomobject]@{
      pid = $ProcessId
      ppid = $p.ParentProcessId
      name = $p.Name
      path = $p.ExecutablePath
      commandLine = $p.CommandLine
      startTime = $null
      user = $null
    }
  } catch {
    return [pscustomobject]@{
      pid = $ProcessId
      ppid = $null
      name = $null
      path = $null
      commandLine = $null
      startTime = $null
      user = $null
      error = $_.Exception.Message
    }
  }
}

function Main {
  $collectedAt = (Get-Date).ToUniversalTime().ToString("o")

  $hostObj = [pscustomobject]@{
    computerName = $env:COMPUTERNAME
    os = (Get-CimInstance Win32_OperatingSystem | Select-Object -ExpandProperty Caption)
    timeZone = (Get-TimeZone).Id
  }

  $tcp = @()
  try {
    $tcp = Get-NetTCPConnection | Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,State,OwningProcess
  } catch {
    $tcp = @()
  }

  $udp = @()
  try {
    $udp = Get-NetUDPEndpoint | Select-Object LocalAddress,LocalPort,RemoteAddress,RemotePort,OwningProcess
  } catch {
    $udp = @()
  }

  $connections = @()

  foreach ($c in $tcp) {
    $connections += [pscustomobject]@{
      protocol = "tcp"
      pid = [int]$c.OwningProcess
      localAddress = [string]$c.LocalAddress
      localPort = [int]$c.LocalPort
      remoteAddress = [string]$c.RemoteAddress
      remotePort = [int]$c.RemotePort
      state = [string]$c.State
      createdAt = $null
    }
  }

  foreach ($c in $udp) {
    $ra = $null
    $rp = $null
    if ($c.PSObject.Properties.Name -contains "RemoteAddress") { $ra = [string]$c.RemoteAddress }
    if ($c.PSObject.Properties.Name -contains "RemotePort") { $rp = [int]$c.RemotePort }

    $connections += [pscustomobject]@{
      protocol = "udp"
      pid = [int]$c.OwningProcess
      localAddress = [string]$c.LocalAddress
      localPort = [int]$c.LocalPort
      remoteAddress = $ra
      remotePort = $rp
      state = $null
      createdAt = $null
    }
  }

  $pids = $connections | Select-Object -ExpandProperty pid -Unique
  $processes = @()
  foreach ($processId in $pids) {
    $processes += Safe-GetCimProcess -ProcessId $processId
  }

  $out = [pscustomobject]@{
    collectedAt = $collectedAt
    host = $hostObj
    processes = $processes
    connections = $connections
  }

  $out | ConvertTo-Json -Depth 6 -Compress
}

Main
