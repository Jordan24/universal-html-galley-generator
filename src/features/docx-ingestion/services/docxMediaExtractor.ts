import JSZip from 'jszip';
import { DocxRelationship, DocxMedia } from '../types/docxTypes';

/**
 * Parses word/_rels/document.xml.rels to extract relationship mappings.
 */
export function parseDocxRelationshipsXml(relsXmlText: string): Map<string, DocxRelationship> {
  const relsMap = new Map<string, DocxRelationship>();
  if (!relsXmlText) return relsMap;

  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(relsXmlText, 'application/xml');
  const relNodes = xmlDoc.getElementsByTagName('Relationship');

  for (let i = 0; i < relNodes.length; i++) {
    const node = relNodes[i];
    const id = node.getAttribute('Id') || '';
    const type = node.getAttribute('Type') || '';
    const target = node.getAttribute('Target') || '';

    if (id) {
      relsMap.set(id, { id, type, target });
    }
  }

  return relsMap;
}

/**
 * Extracts all embedded image assets from word/media/ within the DOCX zip archive,
 * mapping relationship IDs (rId...) to Base64 data URIs.
 */
export async function extractDocxMedia(
  zip: JSZip,
  relsMap: Map<string, DocxRelationship>
): Promise<Map<string, DocxMedia>> {
  const mediaMap = new Map<string, DocxMedia>();

  for (const [rId, rel] of relsMap.entries()) {
    if (rel.type.endsWith('/image')) {
      // Normalize target path (e.g. "media/image1.png" -> "word/media/image1.png")
      let targetPath = rel.target.replace(/\\/g, '/');
      if (!targetPath.startsWith('word/')) {
        targetPath = targetPath.startsWith('/') ? targetPath.slice(1) : `word/${targetPath}`;
      }

      const fileInZip = zip.file(targetPath);
      if (fileInZip) {
        try {
          const buffer = await fileInZip.async('arraybuffer');
          const ext = getExtension(targetPath);
          const contentType = getMimeType(ext);
          const base64 = arrayBufferToBase64(buffer);
          const dataUrl = `data:${contentType};base64,${base64}`;

          mediaMap.set(rId, {
            rId,
            fileName: targetPath.split('/').pop() || `image.${ext}`,
            dataUrl,
            contentType,
          });
        } catch (err) {
          console.warn(`Failed to extract image media for ${rId} (${targetPath}):`, err);
        }
      }
    }
  }

  return mediaMap;
}

function getExtension(path: string): string {
  const match = path.match(/\.([a-zA-Z0-9]+)$/);
  return match ? match[1].toLowerCase() : 'png';
}

function getMimeType(ext: string): string {
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'webp':
      return 'image/webp';
    default:
      return 'image/png';
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
