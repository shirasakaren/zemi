import DOMPurify from 'dompurify';
export default function sanitize(html, options) {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: options.allowedTags,
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'width', 'height'],
  });
}
