import JSZip from 'jszip';

export interface ValidatedUpload {
  ok: boolean;
  fileType?: 'pdf' | 'docx';
  errorCode?:
    | 'EMPTY_FILE'
    | 'FILE_TOO_LARGE'
    | 'UNSUPPORTED_EXTENSION'
    | 'MIME_MISMATCH'
    | 'CORRUPT_FILE'
    | 'ENCRYPTED_FILE';
  errorMessage?: string;
}

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function getMaxUploadBytes(): number {
  const configured = Number(process.env.MAX_UPLOAD_BYTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_BYTES;
}

export async function validateUploadedFile(
  buffer: Uint8Array,
  fileName: string,
  mimeType?: string
): Promise<ValidatedUpload> {
  const maxBytes = getMaxUploadBytes();
  if (!buffer || buffer.byteLength === 0) {
    return {
      ok: false,
      errorCode: 'EMPTY_FILE',
      errorMessage: 'The uploaded file is empty (0 bytes). Upload a valid PDF or DOCX resume.',
    };
  }

  if (buffer.byteLength > maxBytes) {
    return {
      ok: false,
      errorCode: 'FILE_TOO_LARGE',
      errorMessage: `File exceeds the ${(maxBytes / (1024 * 1024)).toFixed(1)} MB upload limit.`,
    };
  }

  const lowerName = fileName.toLowerCase().trim();
  const isPdfExt = lowerName.endsWith('.pdf');
  const isDocxExt = lowerName.endsWith('.docx');

  if (!isPdfExt && !isDocxExt) {
    return {
      ok: false,
      errorCode: 'UNSUPPORTED_EXTENSION',
      errorMessage:
        'Unsupported file type. ClearMatch ATS accepts text-based PDF (.pdf) and Microsoft Word (.docx) files.',
    };
  }

  // Validate MIME if provided
  if (mimeType && mimeType !== 'application/octet-stream') {
    const validPdfMime = mimeType === 'application/pdf';
    const validDocxMime =
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimeType === 'application/msword';
    if (isPdfExt && !validPdfMime) {
      return {
        ok: false,
        errorCode: 'MIME_MISMATCH',
        errorMessage: `File extension is .pdf, but MIME type is "${mimeType}".`,
      };
    }
    if (isDocxExt && !validDocxMime) {
      return {
        ok: false,
        errorCode: 'MIME_MISMATCH',
        errorMessage: `File extension is .docx, but MIME type is "${mimeType}".`,
      };
    }
  }

  // Check magic bytes
  if (isPdfExt) {
    const headerAscii = Buffer.from(buffer.subarray(0, 16)).toString('ascii').trimStart();
    if (!headerAscii.startsWith('%PDF-')) {
      return {
        ok: false,
        errorCode: 'CORRUPT_FILE',
        errorMessage: 'File does not contain a valid %PDF- binary signature and appears corrupted or misnamed.',
      };
    }

    const tailAscii = Buffer.from(buffer.subarray(Math.max(0, buffer.length - 4096))).toString('latin1');
    const fullSnippet = Buffer.from(buffer.subarray(0, Math.min(buffer.length, 65536))).toString('latin1');
    if (/\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(fullSnippet) || /\/Encrypt\s+\d+\s+\d+\s+R|\/Encrypt\s*<</.test(tailAscii)) {
      return {
        ok: false,
        errorCode: 'ENCRYPTED_FILE',
        errorMessage:
          'This PDF appears to be password-protected or encrypted. Export an unencrypted PDF and try again.',
      };
    }

    return { ok: true, fileType: 'pdf' };
  }

  // DOCX magic bytes: PK\x03\x04
  if (buffer.byteLength < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
    // Check OLE2 encrypted compound file signature (D0 CF 11 E0)
    if (buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0) {
      return {
        ok: false,
        errorCode: 'ENCRYPTED_FILE',
        errorMessage:
          'This file is either an encrypted Office container or legacy .doc binary format. Save as an unencrypted .docx file.',
      };
    }
    return {
      ok: false,
      errorCode: 'CORRUPT_FILE',
      errorMessage: 'File does not contain a valid DOCX ZIP container signature and appears corrupted.',
    };
  }

  try {
    const zip = await JSZip.loadAsync(buffer);
    if (!zip.file('word/document.xml')) {
      if (zip.file('EncryptedPackage')) {
        return {
          ok: false,
          errorCode: 'ENCRYPTED_FILE',
          errorMessage: 'This DOCX file is password-encrypted. Remove encryption and re-upload.',
        };
      }
      return {
        ok: false,
        errorCode: 'CORRUPT_FILE',
        errorMessage: 'Archive is missing word/document.xml and is not a valid DOCX document.',
      };
    }
    return { ok: true, fileType: 'docx' };
  } catch {
    return {
      ok: false,
      errorCode: 'CORRUPT_FILE',
      errorMessage: 'Unable to open DOCX ZIP archive; the file may be truncated or corrupt.',
    };
  }
}
