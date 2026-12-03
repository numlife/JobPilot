/** FNV-1a 32 位；只用于生成一次扫描内的稳定字段 ID，不用于安全用途。 */
export function hashString(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

export function domPath(element: HTMLElement, maxDepth = 12): string {
  const parts: string[] = [];
  let current: HTMLElement | null = element;

  while (current !== null && parts.length < maxDepth) {
    const parent: HTMLElement | null = current.parentElement;
    if (parent === null) {
      break;
    }
    const index = Array.from(parent.children).indexOf(current);
    parts.push(`${current.tagName.toLowerCase()}:${index}`);
    current = parent;
  }

  return parts.reverse().join('/');
}

export function makeFieldId(framePath: string, element: HTMLElement, extra = ''): string {
  const signature = [
    framePath,
    domPath(element),
    element.getAttribute('name') ?? '',
    element.id,
    element.getAttribute('type') ?? '',
    extra,
  ].join('|');
  return `f_${hashString(signature)}`;
}
