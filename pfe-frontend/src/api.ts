export const API_BASE_URL = "http://127.0.0.1:8000/api";

export async function fetchFromApi(endpoint: string, options: RequestInit = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  const token = localStorage.getItem("pfe_token");
  if (token) {
    headers["Authorization"] = `Token ${token}`;
  }

  const response = await fetch(url, { ...options, headers });
  
  if (!response.ok) {
    let msg = `API error: ${response.status} ${response.statusText}`;
    try {
      const errJson = await response.json();
      if (errJson.error) msg = errJson.error;
    } catch {}
    throw new Error(msg);
  }
  
  // If it's a 204 No Content (like for DELETE), don't parse JSON
  if (response.status === 204) return null;
  
  return response.json();
}

/** Multipart upload (no JSON Content-Type). */
export async function fetchFromApiFormData(endpoint: string, formData: FormData, method = "POST") {
  const url = `${API_BASE_URL}${endpoint}`;
  const headers: Record<string, string> = {};
  const token = localStorage.getItem("pfe_token");
  if (token) headers["Authorization"] = `Token ${token}`;

  const response = await fetch(url, { method, headers, body: formData });
  if (!response.ok) {
    let msg = `API error: ${response.status} ${response.statusText}`;
    try {
      const errJson = await response.json();
      if (errJson.error) msg = errJson.error;
    } catch {}
    throw new Error(msg);
  }
  if (response.status === 204) return null;
  return response.json();
}

/** Normalize API list responses (array or paginated). */
export function asApiList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  if (data && typeof data === "object" && Array.isArray((data as { results?: T[] }).results)) {
    return (data as { results: T[] }).results;
  }
  return [];
}
