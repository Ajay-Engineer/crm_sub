/**
 * Image upload, straight from the browser to Cloudinary.
 *
 * The file never passes through our server, which keeps a 10 MB photo off the
 * Render instance and out of the 512 MB Atlas tier. Only the resulting URL is
 * stored against the contact.
 *
 * The upload preset is unsigned and therefore public. That is how Cloudinary
 * intends it to work: the restrictions on what may be uploaded live in the
 * preset settings at the Cloudinary end, not in this file. Set a maximum file
 * size and an allowed format list there.
 */
const CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

export const cloudinaryConfigured = () => !!(CLOUD && PRESET);

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];

export async function uploadFile(file, { folder = 'crm' } = {}) {
  if (!cloudinaryConfigured()) {
    const e = new Error('Image upload is not configured. Set the Cloudinary values in the environment file.');
    e.code = 'not_configured';
    throw e;
  }
  if (!ALLOWED.includes(file.type)) {
    const e = new Error(`That file type is not accepted. Use a JPEG, PNG, WEBP, GIF or PDF.`);
    e.code = 'bad_type';
    throw e;
  }
  if (file.size > MAX_BYTES) {
    const e = new Error(`That file is ${Math.round(file.size / 1048576)} MB. The limit is 10 MB.`);
    e.code = 'too_large';
    throw e;
  }

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', PRESET);
  form.append('folder', folder);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/auto/upload`, {
    method: 'POST', body: form
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const e = new Error((body && body.error && body.error.message) || 'The upload failed.');
    e.code = 'upload_failed';
    throw e;
  }
  const data = await res.json();
  return {
    url: data.secure_url,
    publicId: data.public_id,
    bytes: data.bytes,
    format: data.format,
    name: file.name
  };
}

/** A resized copy, so a list of thumbnails does not pull full size images. */
export const thumb = (url, w = 200) =>
  url && url.includes('/upload/') ? url.replace('/upload/', `/upload/w_${w},c_fill,q_auto,f_auto/`) : url;
