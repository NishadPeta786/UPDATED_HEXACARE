export async function parseApiResponse<T = Record<string, unknown>>(
  res: Response
): Promise<{ ok: boolean; status: number; data: T | null; errorMessage: string | null }> {
  const text = await res.text();
  let data: T | null = null;

  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const serverError =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : null;
    return {
      ok: false,
      status: res.status,
      data,
      errorMessage:
        serverError ||
        (res.status >= 500
          ? 'The hospital server is starting up. Please try again in a moment.'
          : 'Request could not be completed. Please try again.'),
    };
  }

  if (data === null) {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorMessage: 'The server returned an unexpected response. Please try again.',
    };
  }

  return { ok: true, status: res.status, data, errorMessage: null };
}
