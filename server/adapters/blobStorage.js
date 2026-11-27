const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  BlobServiceClient,
  StorageSharedKeyCredential,
  BlobSASPermissions,
  generateBlobSASQueryParameters
} = require('@azure/storage-blob');

const DEFAULT_AZURITE_CONN =
  'DefaultEndpointsProtocol=http;' +
  'AccountName=devstoreaccount1;' +
  'AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;' +
  'BlobEndpoint=http://127.0.0.1:10000/devstoreaccount1;';

const UPLOAD_ROOT = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'storage', 'uploads'));
fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

const ensuredContainers = new Set();

/**
 * Determine active evidence storage backend ('azure' for Azurite/Azure Blob, else 'local').
 */
function isAzureEnabled() {
  const explicit = String(process.env.EVIDENCE_STORAGE || '').trim().toLowerCase();
  if (explicit === 'azure' || explicit === 'azurite') return true;
  if (explicit === 'local') return false;
  return Boolean(process.env.AZURE_STORAGE_CONNECTION_STRING);
}

/**
 * Resolve Azure/Azurite Blob connection string.
 */
function getConnectionString() {
  const raw = String(process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
  if (!raw || raw.toLowerCase() === 'usedevelopmentstorage=true') {
    return DEFAULT_AZURITE_CONN;
  }
  return raw;
}

/**
 * Target private container name for evidence uploads and generated PDFs.
 */
function getContainerName() {
  return String(process.env.AZURE_STORAGE_CONTAINER || 'evidence').trim() || 'evidence';
}

function getBlobServiceClient() {
  return BlobServiceClient.fromConnectionString(getConnectionString());
}

async function ensurePrivateContainer(containerName) {
  const key = `${getConnectionString()}::${containerName}`;
  if (ensuredContainers.has(key)) return;
  const service = getBlobServiceClient();
  const container = service.getContainerClient(containerName);
  // No public access level passed -> container stays strictly private
  await container.createIfNotExists();
  ensuredContainers.add(key);
}

function sanitizeSegment(val, fallback = 'file') {
  return String(val || fallback).replace(/[^a-zA-Z0-9._-]+/g, '_');
}

function parseAzureStoragePath(storagePath) {
  const m = /^azure:\/\/([^/]+)\/(.+)$/.exec(String(storagePath || ''));
  if (!m) return null;
  return { containerName: m[1], blobKey: m[2] };
}

function parseSharedKeyCredential(connStr) {
  const parts = {};
  for (const seg of String(connStr || '').split(';')) {
    const idx = seg.indexOf('=');
    if (idx > 0) {
      parts[seg.slice(0, idx).trim()] = seg.slice(idx + 1).trim();
    }
  }
  if (!parts.AccountName || !parts.AccountKey) return null;
  return new StorageSharedKeyCredential(parts.AccountName, parts.AccountKey);
}

/**
 * Store evidence buffer in private Azurite/Azure Blob or local disk, returning storagePath + sha256.
 */
async function uploadEvidenceBuffer({ orgId, staffId, versionId, filename, buffer, mimeType }) {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || '');
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const safeName = sanitizeSegment(filename, 'evidence.bin');
  const safeVer = sanitizeSegment(versionId || Date.now(), 'v');

  if (isAzureEnabled()) {
    const containerName = getContainerName();
    await ensurePrivateContainer(containerName);
    const orgSeg = sanitizeSegment(orgId || 'org', 'org');
    const staffSeg = sanitizeSegment(staffId || 'general', 'general');
    const blobKey = `${orgSeg}/${staffSeg}/${safeVer}-${safeName}`;
    const service = getBlobServiceClient();
    const blockBlob = service.getContainerClient(containerName).getBlockBlobClient(blobKey);
    await blockBlob.uploadData(bytes, {
      blobHTTPHeaders: { blobContentType: mimeType || 'application/octet-stream' }
    });
    return {
      backend: 'azure',
      storagePath: `azure://${containerName}/${blobKey}`,
      sha256,
      sizeBytes: bytes.length
    };
  }

  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  const localPath = path.join(UPLOAD_ROOT, `${Date.now()}-${safeVer}-${safeName}`);
  fs.writeFileSync(localPath, bytes);
  return {
    backend: 'local',
    storagePath: localPath,
    sha256,
    sizeBytes: bytes.length
  };
}

/**
 * Open a readable stream from either Azurite/Azure Blob ('azure://...') or legacy local path.
 */
async function openDownloadStream(storagePath) {
  const parsed = parseAzureStoragePath(storagePath);
  if (parsed) {
    const service = getBlobServiceClient();
    const blockBlob = service.getContainerClient(parsed.containerName).getBlockBlobClient(parsed.blobKey);
    const exists = await blockBlob.exists();
    if (!exists) return null;
    const dl = await blockBlob.download(0);
    return {
      backend: 'azure',
      stream: dl.readableStreamBody,
      contentType: dl.contentType,
      contentLength: dl.contentLength
    };
  }

  if (storagePath && fs.existsSync(storagePath)) {
    return {
      backend: 'local',
      stream: fs.createReadStream(storagePath)
    };
  }
  return null;
}

/**
 * Generate a short-lived read-only SAS URL (capped at <= 5 minutes per WF-02).
 */
async function createReadSasUrl(storagePath, ttlMinutes = 5) {
  const parsed = parseAzureStoragePath(storagePath);
  if (!parsed) return null;
  const connStr = getConnectionString();
  const credential = parseSharedKeyCredential(connStr);
  if (!credential) return null;

  const clampedMinutes = Math.min(5, Math.max(1, Number(ttlMinutes) || 5));
  const startsOn = new Date(Date.now() - 60 * 1000);
  const expiresOn = new Date(Date.now() + clampedMinutes * 60 * 1000);
  const service = getBlobServiceClient();
  const blockBlob = service.getContainerClient(parsed.containerName).getBlockBlobClient(parsed.blobKey);

  const sas = generateBlobSASQueryParameters(
    {
      containerName: parsed.containerName,
      blobName: parsed.blobKey,
      permissions: BlobSASPermissions.parse('r'),
      startsOn,
      expiresOn
    },
    credential
  ).toString();

  return {
    url: `${blockBlob.url}?${sas}`,
    expiresAt: expiresOn.toISOString(),
    ttlMinutes: clampedMinutes
  };
}

module.exports = {
  DEFAULT_AZURITE_CONN,
  UPLOAD_ROOT,
  isAzureEnabled,
  getConnectionString,
  getContainerName,
  parseAzureStoragePath,
  uploadEvidenceBuffer,
  openDownloadStream,
  createReadSasUrl
};
