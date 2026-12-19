import {
  SHELL_CAPTURE_JS,
  SHELL_CHUNK_CHARS,
  SHELL_TYPE,
  SHELL_WARM_JS,
  createShellAssembler,
  isKizunaDocument,
  parseShellChunk,
  shellPathOf,
} from "./shell-document";
import { clearShellDocuments, readShellDocument, saveShellDocument } from "./shell-store";
import { clearWebLinked } from "./web-session-state";

jest.mock("react-native-mmkv", () => ({
  createMMKV: () => {
    const m = new Map<string, string>();
    return { getString: (k: string) => m.get(k), set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => m.delete(k) };
  },
}));

const O = "https://kizuna.example";
const DOC = `<!DOCTYPE html><html lang="es" data-theme="light"><body>Hoy</body></html>`;

const piece = (html: string, index: number, total: number, url = `${O}/`) =>
  JSON.stringify({ t: SHELL_TYPE, i: index, n: total, u: url, c: html });

describe("shell document", () => {
  afterEach(() => {
    clearShellDocuments();
    clearWebLinked();
  });

  it("keeps only a same-origin shell path", () => {
    expect(shellPathOf(`${O}/retos?x=1#y`, O)).toBe("/retos");
    expect(shellPathOf(`${O}/habitos/abc`, O)).toBe("/habitos/abc");
    expect(shellPathOf(`${O}/auth/native-handoff?token_hash=a`, O)).toBeNull();
    expect(shellPathOf(`${O}/login`, O)).toBeNull();
    expect(shellPathOf("https://evil.com/", O)).toBeNull();
    expect(shellPathOf(`${O.replace("https", "http")}/`, O)).toBeNull();
  });

  it("accepts a Kizuna document and refuses the WebView error page", () => {
    expect(isKizunaDocument(DOC)).toBe(true);
    expect(isKizunaDocument("<html><body>net::ERR_INTERNET_DISCONNECTED</body></html>")).toBe(false);
    expect(isKizunaDocument("<html><body>sin tema</body></html>")).toBe(false);
    expect(isKizunaDocument("")).toBe(false);
  });

  it("parses one exact chunk from our origin and drops anything else", () => {
    expect(parseShellChunk(piece("ab", 0, 1), `${O}/`, O)).toEqual({ url: `${O}/`, index: 0, total: 1, chunk: "ab" });
    expect(parseShellChunk(piece("ab", 0, 1, `${O}/perfil`), `${O}/`, O)).toEqual({ url: `${O}/perfil`, index: 0, total: 1, chunk: "ab" });
    expect(parseShellChunk(piece("ab", 0, 1), `${O}/login`, O)).toBeNull();
    expect(parseShellChunk(piece("ab", 0, 1, "https://evil.com/"), "https://evil.com/", O)).toBeNull();
    expect(parseShellChunk(JSON.stringify({ t: SHELL_TYPE, i: 0, n: 1, u: `${O}/`, c: "ab", x: 1 }), `${O}/`, O)).toBeNull();
    expect(parseShellChunk(JSON.stringify({ t: "kizuna.back", id: 1, handled: true }), `${O}/`, O)).toBeNull();
    expect(parseShellChunk("nope", `${O}/`, O)).toBeNull();
  });

  it("joins chunks in any order and refuses a document that is not Kizuna", () => {
    const join = createShellAssembler();
    const html = `${DOC}${"x".repeat(SHELL_CHUNK_CHARS)}`;
    const a = html.slice(0, SHELL_CHUNK_CHARS);
    const b = html.slice(SHELL_CHUNK_CHARS);
    expect(join({ url: `${O}/`, index: 1, total: 2, chunk: b })).toBeNull();
    expect(join({ url: `${O}/`, index: 0, total: 2, chunk: a })).toBe(html);
    const bad = createShellAssembler();
    expect(bad({ url: `${O}/`, index: 0, total: 1, chunk: "<html><body>net::ERR_INTERNET_DISCONNECTED</body></html>" })).toBeNull();
  });

  it("saves and reads a shell document, and logout drops it", () => {
    saveShellDocument(`${O}/mapa?x=1`, O, DOC);
    expect(readShellDocument(`${O}/mapa`, O)).toBe(DOC);
    expect(readShellDocument(`${O}/retos`, O)).toBeNull();
    saveShellDocument(`${O}/login`, O, DOC);
    expect(readShellDocument(`${O}/login`, O)).toBeNull();
    saveShellDocument("https://evil.com/mapa", O, DOC);
    clearWebLinked();
    expect(readShellDocument(`${O}/mapa`, O)).toBeNull();
  });

  it("the capture script posts kizuna.shell chunks and refuses the error page", () => {
    expect(SHELL_CAPTURE_JS).toContain(SHELL_TYPE);
    expect(SHELL_CAPTURE_JS).toContain("data-theme=");
    expect(SHELL_CAPTURE_JS).toContain("net::ERR_");
    expect(SHELL_CAPTURE_JS.endsWith("true;")).toBe(true);
    expect(SHELL_WARM_JS).toContain("/perfil");
    expect(SHELL_WARM_JS).toContain("/retos");
    expect(SHELL_WARM_JS).toContain("/resumen");
    expect(SHELL_WARM_JS.endsWith("true;")).toBe(true);
  });
});
