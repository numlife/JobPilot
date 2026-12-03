export interface Candidate {
  element: HTMLElement;
  framePath: string;
}

const MAX_IFRAMES = 5;
const MAX_NODES = 20_000;
const MAX_FRAME_DEPTH = 3;

function isCandidate(element: HTMLElement): boolean {
  return element.matches(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"]',
  );
}

export function collectCandidates(
  node: Node,
  framePath: string,
  depth: number,
  state: { count: number; frames: number },
  output: Candidate[],
): void {
  if (state.count >= MAX_NODES) {
    return;
  }
  state.count += 1;

  if (node instanceof HTMLElement) {
    if (node.matches('script, style, noscript, template, head')) {
      return;
    }
    if (isCandidate(node)) {
      output.push({ element: node, framePath });
    }

    if (node.shadowRoot !== null) {
      collectCandidates(node.shadowRoot, `${framePath}>shadow`, depth, state, output);
    }

    if (
      node instanceof HTMLIFrameElement &&
      depth < MAX_FRAME_DEPTH &&
      state.frames < MAX_IFRAMES
    ) {
      try {
        const document = node.contentDocument;
        if (document !== null) {
          state.frames += 1;
          collectCandidates(
            document.documentElement,
            `${framePath}>iframe${state.frames}`,
            depth + 1,
            state,
            output,
          );
        }
      } catch {
        // 跨域 iframe 无法访问，直接跳过。
      }
    }
  }

  for (const child of Array.from(node.childNodes)) {
    collectCandidates(child, framePath, depth, state, output);
  }
}

export async function waitForStableDom(
  document: Document,
  quietMs = 350,
  maxMs = 2500,
): Promise<void> {
  await new Promise<void>((resolve) => {
    let quietTimer = 0;
    let maxTimer = 0;
    let finished = false;

    const finish = () => {
      if (finished) {
        return;
      }
      finished = true;
      observer.disconnect();
      window.clearTimeout(quietTimer);
      window.clearTimeout(maxTimer);
      resolve();
    };

    const observer = new MutationObserver(() => {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(finish, quietMs);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      characterData: true,
    });

    quietTimer = window.setTimeout(finish, quietMs);
    maxTimer = window.setTimeout(finish, maxMs);
  });
}
