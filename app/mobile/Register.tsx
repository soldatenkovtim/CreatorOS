"use client";
import { useEffect } from "react";
export default function Register() {
  useEffect(() => {
    if ("serviceWorker" in navigator && isSecureContext)
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {});
  }, []);
  return null;
}
