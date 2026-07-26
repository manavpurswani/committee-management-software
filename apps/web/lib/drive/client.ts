import { randomUUID } from "crypto";
import { decryptToken } from "./encryption";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

export class DriveReauthRequiredError extends Error {
  constructor() {
    super("Google Drive token was rejected — the chair needs to reconnect Drive.");
    this.name = "DriveReauthRequiredError";
  }
}

// Access tokens expire in ~1 hour, so every server-side Drive call mints a
// fresh one from the stored (encrypted) refresh token rather than caching
// one. A rejected refresh token (revoked/expired) surfaces as a distinct
// error so the caller can show "reconnect Google Drive" instead of a
// generic failure (Section 10.7) rather than failing silently.
export async function getAccessToken(encryptedRefreshToken: string): Promise<string> {
  const refreshToken = decryptToken(encryptedRefreshToken);

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!,
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    throw new DriveReauthRequiredError();
  }

  const data = (await response.json()) as { access_token: string };
  return data.access_token;
}

export async function createDriveFolder(accessToken: string, name: string): Promise<string> {
  const response = await fetch(DRIVE_FILES_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder" }),
  });

  if (!response.ok) {
    throw new Error(`Failed to create Drive folder: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as { id: string };
  return data.id;
}

export async function uploadFileToDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  mimeType: string,
  fileBuffer: Buffer
): Promise<{ id: string; webViewLink: string }> {
  const boundary = `dais-${randomUUID()}`;
  const metadata = JSON.stringify({ name: fileName, parents: [folderId] });

  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`
    ),
    Buffer.from(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);

  const response = await fetch(`${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,webViewLink`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`Failed to upload file to Drive: ${response.status} ${await response.text()}`);
  }

  return (await response.json()) as { id: string; webViewLink: string };
}
