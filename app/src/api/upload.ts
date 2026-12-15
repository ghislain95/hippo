// The native upload of a captured image (app-capture design D4): with `download.ts`, the only HTTP
// outside `client.ts`, for a body of 20 MB that never goes through JavaScript memory. Nothing is
// logged: the URL, the token, the file's path and the answer stay here.
import { File, UploadType } from 'expo-file-system';

import { readConfig } from '@/config';

import type { components, paths } from './schema.gen';

type CaptureImageRequest = components['schemas']['CaptureImageRequest'];

/** The text fields of `POST /api/items` in multipart, as the contract types them. */
export type CaptureFields = Omit<CaptureImageRequest, 'image'>;

export type ImageToUpload = {
  /** The file sent whole, under its own name. */
  uri: string;
  /** The type declared for it (`image/heic`); the server checks the content (RG-02). */
  type: string;
  fields: CaptureFields;
  signal: AbortSignal;
};

/** Any answer of the server, whatever its status; `body` is null when it is not JSON. */
export type UploadAnswer = { status: number; body: unknown };

/** Rejects without an answer: no network, a file that cannot be read, or `signal` aborted. */
export type ImageUpload = (image: ImageToUpload) => Promise<UploadAnswer>;

const PATH: keyof paths = '/api/items';
const IMAGE_PART: keyof CaptureImageRequest = 'image';

/** Creates the upload to a server, as `createApiClient` does its client. */
export function createImageUpload({
  baseUrl,
  token,
}: {
  baseUrl: string;
  token: string;
}): ImageUpload {
  return async ({ uri, type, fields, signal }) => {
    const { status, body } = await new File(uri).upload(`${baseUrl}${PATH}`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: IMAGE_PART,
      mimeType: type,
      parameters: textPartsOf(fields),
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      // The default, a background session, waits for the network instead of failing (D4).
      sessionType: 'foreground',
      signal,
    });
    return { status, body: parsed(body) };
  };
}

/** Every field of the contract as text: a field added to it breaks the build here. */
function textPartsOf(fields: CaptureFields): Record<string, string> {
  const texts: Record<keyof CaptureFields, string | undefined> = {
    user_note: fields.user_note,
    is_private: fields.is_private ? 'true' : 'false',
    client_id: fields.client_id,
    source: fields.source,
  };
  const parts: Record<string, string> = {};
  for (const [name, text] of Object.entries(texts)) {
    if (text !== undefined) {
      parts[name] = text;
    }
  }
  return parts;
}

function parsed(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

const config = readConfig();

/** The upload of the running app, configured at build time. */
export const uploadImage = createImageUpload({ baseUrl: config.apiUrl, token: config.apiToken });
