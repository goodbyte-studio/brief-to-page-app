/**
 * Safe markdown parser and HTML escaper for Editorial article generator.
 */

export function escapeHtml(str: string = ''): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(str: string = ''): string {
  return String(str ?? '')
    .toLowerCase()
    .trim()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function calculateReadTime(text: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

export function formatRichText(text: string = ''): string {
  if (!text) return '';

  // First safely escape HTML
  let content = escapeHtml(text);

  // Bold: **text**
  content = content.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

  // Italic: *text* or _text_
  content = content.replace(/\*([^\*]+?)\*/g, '<em>$1</em>');
  content = content.replace(/_([^_]+?)_/g, '<em>$1</em>');

  // Markdown links: [anchor](https://...)
  content = content.replace(/\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Split lines to detect blockquotes and lists
  const lines = content.split('\n');
  const result: string[] = [];
  let inList = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('- ') || line.startsWith('• ') || line.startsWith('* ')) {
      if (!inList) {
        result.push('<ul>');
        inList = true;
      }
      result.push(`<li>${line.substring(2)}</li>`);
    } else {
      if (inList) {
        result.push('</ul>');
        inList = false;
      }
      if (line.startsWith('&gt; ') || line.startsWith('> ')) {
        result.push(`<blockquote>${line.replace(/^(&gt;|>)\s*/, '')}</blockquote>`);
      } else if (line.length > 0) {
        result.push(`<p>${line}</p>`);
      }
    }
  }

  if (inList) {
    result.push('</ul>');
  }

  return result.join('\n');
}
