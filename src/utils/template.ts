import * as fs from 'fs';
import * as path from 'path';

const templateCache: Map<string, string> = new Map();

export function renderTemplate(name: string, data: Record<string, unknown>): string {
  let template = templateCache.get(name);
  if (!template) {
    const filePath = path.join(__dirname, '..', '..', 'views', `${name}.html`);
    template = fs.readFileSync(filePath, 'utf-8');
    templateCache.set(name, template);
  }

  let result = template;
  for (const [key, value] of Object.entries(data)) {
    const placeholder = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    const safeValue = escapeHtml(String(value ?? ''));
    result = result.replace(placeholder, safeValue);
  }

  result = result.replace(/\{\{#each\s+(\w+)\}\}([\s\S]*?)\{\{\/each\}\}/g,
    (_, listName, block) => {
      const list = data[listName];
      if (!Array.isArray(list)) return '';
      return list.map(item => {
        let rendered = block;
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
          const ph = new RegExp(`\\{\\{\\s*${k}\\s*\\}\\}`, 'g');
          rendered = rendered.replace(ph, escapeHtml(String(v ?? '')));
        }
        return rendered;
      }).join('');
    }
  );

  return result;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

export function renderJson(data: unknown): string {
  return JSON.stringify(data, null, 2);
}
