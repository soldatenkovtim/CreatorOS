import { headers } from "next/headers";
import { browserLanguage } from "./locale";
export async function requestLanguage() {
  return browserLanguage((await headers()).get("accept-language"));
}
