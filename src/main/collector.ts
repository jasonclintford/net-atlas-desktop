import { spawn } from "node:child_process";

function parseJsonOutput(raw: string): unknown {
  const cleaned = raw.trim();
  if (!cleaned) {
    throw new Error("collector returned empty output");
  }

  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`collector output is not valid JSON: ${message}`);
  }
}

export async function runCollector(scriptPath: string, timeoutMs = 10000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
      {
        windowsHide: true
      }
    );

    let stdout = "";
    let stderr = "";

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`collector timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(new Error(`failed to launch collector: ${error.message}`));
    });

    child.on("close", (code) => {
      clearTimeout(timeout);

      if (code !== 0) {
        const details = stderr.trim() || stdout.trim() || `exit code ${String(code)}`;
        reject(new Error(`collector failed: ${details}`));
        return;
      }

      try {
        resolve(parseJsonOutput(stdout));
      } catch (error) {
        reject(error);
      }
    });
  });
}
