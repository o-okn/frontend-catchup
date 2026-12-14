export type ParsedCookie = {
  name: string;
  value: string;
  maxAge?: number;
  expires?: Date;
  path?: string;
  domain?: string;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
};

// API の `Set-Cookie` を、`cookies().set()` に渡せる形にする
export function parseSetCookie(header: string): ParsedCookie {
  const [pair, ...attributes] = header.split(";");
  const eq = pair.indexOf("=");
  const cookie: ParsedCookie = {
    name: pair.slice(0, eq).trim(),
    // `cookies().set()` が値を encodeURIComponent し直すので、ここで戻しておく
    value: decodeURIComponent(pair.slice(eq + 1).trim()),
  };
  for (const attribute of attributes) {
    const [rawKey, ...rest] = attribute.split("=");
    const key = rawKey.trim().toLowerCase();
    const value = rest.join("=").trim();
    if (key === "max-age") cookie.maxAge = Number(value);
    else if (key === "expires") cookie.expires = new Date(value);
    else if (key === "path") cookie.path = value;
    else if (key === "domain") cookie.domain = value;
    else if (key === "httponly") cookie.httpOnly = true;
    else if (key === "secure") cookie.secure = true;
    else if (key === "samesite") {
      const sameSite = value.toLowerCase();
      if (sameSite === "lax" || sameSite === "strict" || sameSite === "none") {
        cookie.sameSite = sameSite;
      }
    }
  }
  return cookie;
}
