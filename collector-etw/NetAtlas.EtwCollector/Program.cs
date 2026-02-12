using System.Text.Json;
using System.Text.Json.Serialization;

// TraceEvent APIs
using Microsoft.Diagnostics.Tracing;
using Microsoft.Diagnostics.Tracing.Parsers;
using Microsoft.Diagnostics.Tracing.Session;

namespace NetAtlas.EtwCollector;

public sealed class EtwEvent
{
    [JsonPropertyName("type")] public string Type { get; set; } = "";
    [JsonPropertyName("ts")] public string Ts { get; set; } = "";
    [JsonPropertyName("pid")] public int? Pid { get; set; }
    [JsonPropertyName("processName")] public string? ProcessName { get; set; }

    [JsonPropertyName("localAddress")] public string? LocalAddress { get; set; }
    [JsonPropertyName("localPort")] public int? LocalPort { get; set; }
    [JsonPropertyName("remoteAddress")] public string? RemoteAddress { get; set; }
    [JsonPropertyName("remotePort")] public int? RemotePort { get; set; }
    [JsonPropertyName("protocol")] public string? Protocol { get; set; }
    [JsonPropertyName("direction")] public string? Direction { get; set; }

    [JsonPropertyName("queryName")] public string? QueryName { get; set; }
    [JsonPropertyName("queryType")] public string? QueryType { get; set; }
    [JsonPropertyName("answers")] public List<Dictionary<string, object?>>? Answers { get; set; }
    [JsonPropertyName("status")] public string? Status { get; set; }

    [JsonPropertyName("error")] public string? Error { get; set; }
    [JsonPropertyName("raw")] public Dictionary<string, object?>? Raw { get; set; }
}

public static class Program
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        WriteIndented = false,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public static int Main(string[] args)
    {
        // Mode: best-effort ETW, fail fast with a single JSON error line.
        // The Electron main process should treat non-zero exit as "ETW not available" and fall back to polling.
        try
        {
            Run();
            return 0;
        }
        catch (Exception ex)
        {
            Emit(new EtwEvent
            {
                Type = "error",
                Ts = DateTime.UtcNow.ToString("o"),
                Error = ex.GetType().Name + ": " + ex.Message
            });
            return 2;
        }
    }

    private static void Run()
    {
        // Session name must be unique per user session.
        var sessionName = "NetAtlas-Etw-" + Environment.ProcessId;

        using var session = new TraceEventSession(sessionName);

        // Enabling kernel providers for network and process events often requires elevation.
        // If not elevated, this call can throw.
        session.EnableKernelProvider(
            KernelTraceEventParser.Keywords.Process |
            KernelTraceEventParser.Keywords.NetworkTCPIP
        );

        var kernelParser = new KernelTraceEventParser(session.Source);

        // Process start events help map PID to image name over time.
        kernelParser.ProcessStart += data =>
        {
            Emit(new EtwEvent
            {
                Type = "process_start",
                Ts = data.TimeStamp.ToUniversalTime().ToString("o"),
                Pid = data.ProcessID,
                ProcessName = data.ProcessName,
                Raw = new Dictionary<string, object?>
                {
                    ["commandLine"] = data.CommandLine,
                    ["parentPid"] = data.ParentID
                }
            });
        };

        // TCP connect style events
        kernelParser.TcpIpConnect += data =>
        {
            Emit(new EtwEvent
            {
                Type = "tcp_connect",
                Ts = data.TimeStamp.ToUniversalTime().ToString("o"),
                Pid = data.ProcessID,
                ProcessName = data.ProcessName,
                LocalAddress = data.saddr.ToString(),
                LocalPort = data.sport,
                RemoteAddress = data.daddr.ToString(),
                RemotePort = data.dport,
                Protocol = "tcp",
                Direction = "outbound"
            });
        };

        // Optional: accept events
        kernelParser.TcpIpAccept += data =>
        {
            Emit(new EtwEvent
            {
                Type = "tcp_accept",
                Ts = data.TimeStamp.ToUniversalTime().ToString("o"),
                Pid = data.ProcessID,
                ProcessName = data.ProcessName,
                LocalAddress = data.saddr.ToString(),
                LocalPort = data.sport,
                RemoteAddress = data.daddr.ToString(),
                RemotePort = data.dport,
                Protocol = "tcp",
                Direction = "inbound"
            });
        };

        // DNS client provider:
        // There is not a single stable event id across versions. The Electron app should treat DNS as best-effort.
        // We enable the provider and emit "raw" payload so the Node layer can evolve parsing.
        var dnsProviderName = "Microsoft-Windows-DNS-Client";
        session.EnableProvider(dnsProviderName, TraceEventLevel.Informational);

        session.Source.Dynamic.All += traceEvent =>
        {
            if (!string.Equals(traceEvent.ProviderName, dnsProviderName, StringComparison.OrdinalIgnoreCase))
                return;

            // Best-effort extraction by payload field names if present.
            // Field names can vary. We emit raw fields for future parsing improvements.
            var raw = new Dictionary<string, object?>();
            foreach (var name in traceEvent.PayloadNames ?? Array.Empty<string>())
            {
                try { raw[name] = traceEvent.PayloadByName(name); }
                catch { /* ignore */ }
            }

            var ev = new EtwEvent
            {
                Type = "dns_event",
                Ts = traceEvent.TimeStamp.ToUniversalTime().ToString("o"),
                Pid = traceEvent.ProcessID > 0 ? traceEvent.ProcessID : null,
                ProcessName = traceEvent.ProcessName,
                Raw = raw
            };

            Emit(ev);
        };

        // Start processing, blocks until the session is disposed or stopped.
        session.Source.Process();
    }

    private static void Emit(EtwEvent ev)
    {
        var line = JsonSerializer.Serialize(ev, JsonOpts);
        Console.Out.WriteLine(line);
        Console.Out.Flush();
    }
}
