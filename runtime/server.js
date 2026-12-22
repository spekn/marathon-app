// Runtime for the server-backed Worker, which serves the app and its API from one origin.
// The build copies this file to ui/runtime.js.
export const offline = false;

export function createRuntime() {
  return {
    async request(path, body, method) {
      const response = await fetch(path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: {'Content-Type': 'application/json'},
        ...(body ? {body: JSON.stringify(body)} : {}),
      });
      let data;
      try { data = await response.json(); } catch { throw Error('The server could not complete that request.'); }
      if (!response.ok) throw Error(data.error || 'Request failed');
      return data;
    },
  };
}
