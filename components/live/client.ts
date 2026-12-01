export async function liveRequest<T = { id: string }>(
  action: string,
  payload: Record<string, unknown>,
) {
  const response = await fetch("/api/live", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Не удалось выполнить действие");
  return data as T;
}
export function flashError(error: unknown) {
  return error instanceof Error ? error.message : "Запрос не выполнен";
}
