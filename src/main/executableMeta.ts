import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import type { ExecutableMetadata, SignatureStatus } from "../shared/types";

interface SignatureInfo {
  status: SignatureStatus;
  publisher: string | null;
}

function parsePublisher(subject: string | null | undefined): string | null {
  if (!subject) {
    return null;
  }

  const cnMatch = /CN=([^,]+)/i.exec(subject);
  if (cnMatch && cnMatch[1]) {
    return cnMatch[1].trim();
  }

  return subject;
}

function mapSignatureStatus(rawStatus: string | null | undefined): SignatureStatus {
  if (!rawStatus) {
    return "unknown";
  }

  if (rawStatus === "Valid") {
    return "signed";
  }

  if (rawStatus === "NotSigned") {
    return "unsigned";
  }

  return "unknown";
}

async function sha256ForPath(filePath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const hash = createHash("sha256");
    const stream = createReadStream(filePath);

    stream.on("data", (chunk) => {
      hash.update(chunk);
    });

    stream.on("error", () => {
      resolve(null);
    });

    stream.on("end", () => {
      resolve(hash.digest("hex"));
    });
  });
}

async function getSignatureInfo(filePath: string): Promise<SignatureInfo> {
  return new Promise((resolve) => {
    const escapedPath = filePath.replace(/'/g, "''");
    const command = [
      "$ErrorActionPreference='Stop'",
      `$sig = Get-AuthenticodeSignature -LiteralPath '${escapedPath}'`,
      "[pscustomobject]@{ status = $sig.Status.ToString(); subject = if ($sig.SignerCertificate) { $sig.SignerCertificate.Subject } else { $null } } | ConvertTo-Json -Compress"
    ].join("; ");

    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", command],
      {
        windowsHide: true
      }
    );

    let stdout = "";

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.on("error", () => {
      resolve({ status: "unknown", publisher: null });
    });

    child.on("close", () => {
      const raw = stdout.trim();
      if (!raw) {
        resolve({ status: "unknown", publisher: null });
        return;
      }

      try {
        const parsed = JSON.parse(raw) as { status?: string; subject?: string | null };
        resolve({
          status: mapSignatureStatus(parsed.status),
          publisher: parsePublisher(parsed.subject)
        });
      } catch {
        resolve({ status: "unknown", publisher: null });
      }
    });
  });
}

export class ExecutableMetadataResolver {
  private readonly cache = new Map<string, Promise<ExecutableMetadata>>();

  public async resolve(executablePath: string | null): Promise<ExecutableMetadata> {
    if (!executablePath) {
      return {
        hashSha256: null,
        signatureStatus: "unknown",
        publisher: null
      };
    }

    const cacheKey = executablePath.toLowerCase();
    const existing = this.cache.get(cacheKey);
    if (existing) {
      return existing;
    }

    const pending = this.resolveFresh(executablePath);
    this.cache.set(cacheKey, pending);
    return pending;
  }

  private async resolveFresh(executablePath: string): Promise<ExecutableMetadata> {
    const [hashSha256, signature] = await Promise.all([sha256ForPath(executablePath), getSignatureInfo(executablePath)]);

    return {
      hashSha256,
      signatureStatus: signature.status,
      publisher: signature.publisher
    };
  }
}
