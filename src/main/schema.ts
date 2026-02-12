import fs from "node:fs";
import { type ErrorObject, type ValidateFunction } from "ajv";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import type { CollectorOutput } from "../shared/types";

function formatErrors(errors: ErrorObject[] | null | undefined): string {
  if (!errors || errors.length === 0) {
    return "unknown schema validation error";
  }

  return errors
    .map((err) => {
      const at = err.instancePath || "/";
      return `${at} ${err.message ?? "invalid value"}`.trim();
    })
    .join("; ");
}

export class CollectorSchemaValidator {
  private readonly validateFn: ValidateFunction<CollectorOutput>;

  public constructor(schemaPath: string) {
    const schemaRaw = fs.readFileSync(schemaPath, "utf8");
    const schema = JSON.parse(schemaRaw);

    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);

    this.validateFn = ajv.compile<CollectorOutput>(schema);
  }

  public validate(input: unknown): CollectorOutput {
    if (!this.validateFn(input)) {
      throw new Error(`collector output failed schema validation: ${formatErrors(this.validateFn.errors)}`);
    }

    return input as CollectorOutput;
  }
}
