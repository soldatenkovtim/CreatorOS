"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, LoaderCircle, Upload } from "lucide-react";

type Payload = Record<string, string | number | boolean>;
export function ActionForm({
  action,
  values = {},
  children,
  label,
  to,
  confirmText,
  secondary = false,
  demo = false,
  reveal = false,
  className = "",
}: {
  action: string;
  values?: Payload;
  children?: ReactNode;
  label: string;
  to?: string;
  confirmText?: string;
  secondary?: boolean;
  demo?: boolean;
  reveal?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (demo) {
      router.push("/auth/register");
      return;
    }
    if (confirmText && !window.confirm(confirmText)) return;
    setPending(true);
    setFeedback("");
    setFailed(false);
    try {
      const form = event.currentTarget;
      const payload = { ...values };
      for (const [key, value] of new FormData(form))
        if (typeof value === "string") payload[key] = value;
      for (const input of Array.from(form.querySelectorAll("input"))) {
        if (input.type === "checkbox") payload[input.name] = input.checked;
        if (input.type === "number") payload[input.name] = Number(input.value);
        if (input.type === "datetime-local" && input.value)
          payload[input.name] = new Date(input.value).toISOString();
      }
      const response = await fetch("/api/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok)
        throw new Error(result.error || "Действие не выполнено.");
      if (reveal) setCode(result.code);
      else if (to) router.push(to);
      else setFeedback("Готово");
      router.refresh();
    } catch (error) {
      setFailed(true);
      setFeedback(
        error instanceof Error
          ? error.message
          : "Проверьте соединение и попробуйте ещё раз.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form
      method="post"
      action="/api/action"
      className={"bs-form " + className}
      onSubmit={submit}
    >
      {demo && children ? (
        <fieldset disabled className="bs-demo-fields">
          {children}
        </fieldset>
      ) : (
        children
      )}
      {code ? (
        <output className="bs-code" aria-label="Ваш код">
          {code}
        </output>
      ) : (
        <button
          type="submit"
          className={"bs-btn " + (secondary ? "bs-btn-alt" : "")}
          disabled={pending}
        >
          {pending ? (
            <LoaderCircle size={16} className="bs-spin" />
          ) : reveal ? (
            <Eye size={16} />
          ) : null}
          {pending ? "Подождите…" : demo ? label + " · создать аккаунт" : label}
        </button>
      )}
      {feedback && (
        <span
          role={failed ? "alert" : "status"}
          className={failed ? "bs-error" : "bs-success"}
        >
          {!failed && <Check size={14} />} {feedback}
        </span>
      )}
    </form>
  );
}
export function CodesInput() {
  const [codes, setCodes] = useState("");
  const [error, setError] = useState("");
  return (
    <div>
      <label className="bs-field">
        <span>Коды наград</span>
        <textarea
          rows={5}
          name="codes"
          value={codes}
          onChange={(event) => setCodes(event.target.value)}
          required
          placeholder="Один уникальный код на строку"
        />
      </label>
      <label className="bs-upload">
        <Upload size={15} /> Загрузить из .txt
        <input
          type="file"
          accept=".txt,text/plain"
          aria-label="Загрузить коды из текстового файла"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            if (file.size > 128000) {
              setError("Файл должен быть меньше 128 КБ.");
              return;
            }
            try {
              setCodes(await file.text());
              setError("");
            } catch {
              setError("Не удалось прочитать файл.");
            }
          }}
        />
      </label>
      {error && (
        <span role="alert" className="bs-error">
          {error}
        </span>
      )}
    </div>
  );
}
export function DateFields() {
  const local = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  return (
    <div className="bs-fields">
      <label className="bs-field">
        <span>Начало</span>
        <input
          type="datetime-local"
          name="starts"
          aria-label="Начало"
          required
          onFocus={(e) => {
            if (!e.target.value) e.target.value = local(new Date());
          }}
        />
      </label>
      <label className="bs-field">
        <span>Окончание</span>
        <input
          type="datetime-local"
          name="ends"
          aria-label="Окончание"
          required
          onFocus={(e) => {
            if (!e.target.value)
              e.target.value = local(new Date(Date.now() + 86400000));
          }}
        />
      </label>
    </div>
  );
}
