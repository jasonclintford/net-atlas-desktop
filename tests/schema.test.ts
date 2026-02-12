import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CollectorSchemaValidator } from "../src/main/schema";

const testDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(testDir, "..");

describe("collector schema validation", () => {
  it("validates sample collector output", () => {
    const schemaPath = path.join(projectRoot, "schemas", "collector-output.schema.json");
    const samplePath = path.join(projectRoot, "samples", "sample-collector-output.json");

    const validator = new CollectorSchemaValidator(schemaPath);
    const sample = JSON.parse(fs.readFileSync(samplePath, "utf8"));

    expect(() => validator.validate(sample)).not.toThrow();
  });
});
