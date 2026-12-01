import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { localDir } from "./database";
const stretch = promisify(scrypt);
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export async function encryptPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return (
    salt + "." + ((await stretch(password, salt, 64)) as Buffer).toString("hex")
  );
}
export async function matches(password: string, stored: string) {
  const [salt, digest] = stored.split(".");
  return timingSafeEqual(
    (await stretch(password, salt, 64)) as Buffer,
    Buffer.from(digest, "hex"),
  );
}
let cached: Promise<Buffer> | undefined;
async function getKey() {
  if (process.env.REWARD_ENCRYPTION_KEY) {
    const key = Buffer.from(process.env.REWARD_ENCRYPTION_KEY, "hex");
    if (
      key.length !== 32 ||
      !/^[0-9a-f]{64}$/i.test(process.env.REWARD_ENCRYPTION_KEY)
    )
      throw new Error("Invalid REWARD_ENCRYPTION_KEY");
    return key;
  }
  if (process.env.DATABASE_URL || process.env.VERCEL)
    throw new Error("REWARD_ENCRYPTION_KEY is required");
  await mkdir(localDir(), { recursive: true, mode: 0o700 });
  const file = path.join(localDir(), "encryption.key");
  try {
    await writeFile(file, randomBytes(32), { mode: 0o600, flag: "wx" });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  return readFile(file);
}
const key = () => (cached ??= getKey());
export async function seal(value: string) {
  const secret = await key(),
    nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", secret, nonce);
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return {
    ciphertext: Buffer.concat([nonce, cipher.getAuthTag(), data]).toString(
      "base64",
    ),
    fingerprint: createHmac("sha256", secret).update(value).digest("hex"),
  };
}
export async function unseal(value: string) {
  const bytes = Buffer.from(value, "base64");
  const cipher = createDecipheriv(
    "aes-256-gcm",
    await key(),
    bytes.subarray(0, 12),
  );
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([
    cipher.update(bytes.subarray(28)),
    cipher.final(),
  ]).toString("utf8");
}
