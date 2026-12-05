import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";

const salt = Buffer.from("ai-org-q001-signing-salt/v1", "utf8");
const info = Buffer.from("appsworld2027/parent-plus-ai-org/q001-controller/v1", "utf8");

function parityChallenge(binding) {
  if (!binding || !/^[1-9][0-9]{0,19}$/.test(binding.runId ?? "") ||
      !/^[a-f0-9]{40}$/.test(binding.sourceSha ?? "") || binding.attempt !== 1) {
    throw Error("Q-001 signing parity context is invalid");
  }
  return Buffer.from(["ai-org-q001-environment-parity/v1", binding.runId, binding.sourceSha,
    String(binding.attempt)].join("\0"), "utf8");
}

export function deriveQ001ControllerKey(rootKey) {
  if (typeof rootKey !== "string" || Buffer.byteLength(rootKey, "utf8") < 32) {
    throw Error("Q-001 signing root must be at least 32 bytes");
  }
  return Buffer.from(hkdfSync("sha256", Buffer.from(rootKey, "utf8"), salt, info, 32));
}

export function createQ001SigningProof(rootKey, binding) {
  return createHmac("sha256", deriveQ001ControllerKey(rootKey)).update(parityChallenge(binding)).digest("hex");
}

export function verifyQ001SigningProof(rootKey, proof, binding) {
  if (typeof proof !== "string" || !/^[a-f0-9]{64}$/.test(proof)) return false;
  const actual = Buffer.from(createQ001SigningProof(rootKey, binding), "hex");
  const expected = Buffer.from(proof, "hex");
  return timingSafeEqual(actual, expected);
}
