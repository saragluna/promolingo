// Pluggable storage for generated posters.
//
// Two drivers are supported:
//   - "local": writes the image to disk and exposes it via the /images static
//     route so it can be downloaded.
//   - "azure": uploads the image to Azure Blob Storage and returns a read-only
//     SAS link so it can be downloaded directly from blob storage.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
  SASProtocol,
} from '@azure/storage-blob';
import { config } from '../config.js';
import { log } from './logger.js';

const EXTENSION_BY_TYPE = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

function buildFilename(contentType) {
  const ext = EXTENSION_BY_TYPE[contentType] || 'png';
  return `poster-${Date.now()}-${randomUUID()}.${ext}`;
}

// Absolute path to the directory used by the local storage driver.
export function getLocalStorageDir() {
  return path.resolve(process.cwd(), config.storage.localDir);
}

async function saveLocal(buffer, filename) {
  const dir = getLocalStorageDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, filename), buffer);

  const relativeUrl = `/images/${filename}`;
  const base = config.storage.publicBaseUrl.replace(/\/+$/, '');
  return {
    key: filename,
    // When PUBLIC_BASE_URL is set we return an absolute link; otherwise a
    // relative one that the route layer turns absolute using the request host.
    url: base ? `${base}${relativeUrl}` : relativeUrl,
  };
}

function createBlobServiceClient() {
  const { connectionString, accountName } = config.storage.azure;
  if (connectionString) {
    return BlobServiceClient.fromConnectionString(connectionString);
  }
  if (!accountName) {
    throw new Error(
      'Azure storage requires AZURE_STORAGE_CONNECTION_STRING or AZURE_STORAGE_ACCOUNT_NAME.'
    );
  }
  // Keyless access via Entra ID would require a user delegation SAS; to keep the
  // downloadable-link contract simple we require a connection string (which
  // contains the account key) for SAS generation.
  throw new Error(
    'Azure storage SAS links require AZURE_STORAGE_CONNECTION_STRING with an account key.'
  );
}

async function saveAzure(buffer, filename, contentType) {
  const { containerName, sasExpiryMinutes } = config.storage.azure;
  const serviceClient = createBlobServiceClient();
  const containerClient = serviceClient.getContainerClient(containerName);
  await containerClient.createIfNotExists();

  const blockBlobClient = containerClient.getBlockBlobClient(filename);
  await blockBlobClient.uploadData(buffer, {
    blobHTTPHeaders: { blobContentType: contentType },
  });

  const credential = serviceClient.credential;
  if (!(credential instanceof StorageSharedKeyCredential)) {
    // No account key available (e.g. token credential) - return the plain URL.
    return { key: filename, url: blockBlobClient.url };
  }

  const startsOn = new Date(Date.now() - 5 * 60 * 1000); // 5 min back for client/server clock skew
  const expiresOn = new Date(Date.now() + sasExpiryMinutes * 60 * 1000);
  const sas = generateBlobSASQueryParameters(
    {
      containerName,
      blobName: filename,
      permissions: BlobSASPermissions.parse('r'),
      protocol: SASProtocol.Https,
      startsOn,
      expiresOn,
    },
    credential
  ).toString();

  return { key: filename, url: `${blockBlobClient.url}?${sas}` };
}

/**
 * Persist a generated poster and return a downloadable link.
 *
 * @param {Buffer} buffer
 * @param {{contentType?: string}} [options]
 * @returns {Promise<{key: string, url: string}>}
 */
export async function saveImage(buffer, { contentType = 'image/png' } = {}) {
  const filename = buildFilename(contentType);
  const startedAt = process.hrtime.bigint();
  log(`Saving generated image: driver=${config.storage.driver}, contentType=${contentType}, bytes=${buffer.length}`);

  let result;
  if (config.storage.driver === 'azure') {
    result = await saveAzure(buffer, filename, contentType);
  } else {
    result = await saveLocal(buffer, filename);
  }

  const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  log(`Generated image saved: key=${result.key}, driver=${config.storage.driver}, duration=${durationMs.toFixed(1)}ms`);
  return result;
}

export default { saveImage, getLocalStorageDir };
