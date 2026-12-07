import { isBrowser } from '@shared/lib/storage';
import { useCallback, useEffect, useRef } from 'react';

type SectionRefMap = Map<string, HTMLElement>;

type UseScrollSyncParams = {
  activeSections: string[];
};

const getNodeRelativeTop = (node: HTMLElement, container: HTMLElement): number => {
  const containerRect = container.getBoundingClientRect();
  const nodeRect = node.getBoundingClientRect();
  return nodeRect.top - containerRect.top + container.scrollTop;
};

const getNodeHeight = (node: HTMLElement): number =>
  node.getBoundingClientRect().height || node.offsetHeight;

const scrollContainerTo = (container: HTMLElement, top: number, behavior: ScrollBehavior): void => {
  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top, behavior });
    return;
  }
  container.scrollTop = top;
};

const isContainerScrollable = (container: HTMLElement | null): container is HTMLElement => {
  if (!container) return false;
  if (container.scrollHeight <= container.clientHeight) {
    return false;
  }
  if (typeof globalThis.getComputedStyle === 'function') {
    const { overflowY } = globalThis.getComputedStyle(container);
    if (overflowY === 'visible' || overflowY === 'hidden') {
      return false;
    }
  }
  return true;
};

export const useScrollSync = ({ activeSections }: UseScrollSyncParams) => {
  const editorScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const previewScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const previewRefs = useRef<SectionRefMap>(new Map());
  const editorSectionRefs = useRef<SectionRefMap>(new Map());
  const focusFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const editorEl = editorScrollContainerRef.current;
    const previewEl = previewScrollContainerRef.current;
    if (!editorEl || !previewEl) return;

    let pendingFrame: number | null = null;

    const syncScroll = () => {
      const editor = editorScrollContainerRef.current;
      const preview = previewScrollContainerRef.current;
      if (!editor || !preview) {
        return;
      }

      const editorMaxScroll = Math.max(editor.scrollHeight - editor.clientHeight, 0);
      const previewMaxScroll = Math.max(preview.scrollHeight - preview.clientHeight, 0);

      if (editorMaxScroll === 0) {
        if (preview.scrollTop !== 0) {
          scrollContainerTo(preview, 0, 'auto');
        }
        return;
      }

      const isEditorAtBottom = editor.scrollTop >= editorMaxScroll - 4;
      if (isEditorAtBottom) {
        scrollContainerTo(preview, previewMaxScroll, 'auto');
        return;
      }

      const orderedKeys = ['personal', ...activeSections];
      const sectionKeys = orderedKeys.filter(
        (key) =>
          editorSectionRefs.current.has(key) && previewRefs.current.has(`${key}:__section__`),
      );

      if (sectionKeys.length === 0) {
        const ratio = editorMaxScroll > 0 ? editor.scrollTop / editorMaxScroll : 0;
        const target = previewMaxScroll > 0 ? ratio * previewMaxScroll : 0;
        scrollContainerTo(preview, target, 'auto');
        return;
      }

      const editorStarts: number[] = [];
      const previewStarts: number[] = [];
      const editorHeights: number[] = [];
      const previewHeights: number[] = [];

      for (const key of sectionKeys) {
        const editorNode = editorSectionRefs.current.get(key);
        const previewNode = previewRefs.current.get(`${key}:__section__`);
        editorStarts.push(editorNode ? getNodeRelativeTop(editorNode, editor) : 0);
        previewStarts.push(previewNode ? getNodeRelativeTop(previewNode, preview) : 0);
        editorHeights.push(editorNode ? getNodeHeight(editorNode) : 0);
        previewHeights.push(previewNode ? getNodeHeight(previewNode) : 0);
      }

      const editorScrollTop = editor.scrollTop;
      let targetTop = 0;

      for (let index = 0; index < sectionKeys.length; index += 1) {
        const sectionStart = editorStarts[index];
        const editorHeight = editorHeights[index];
        const previewStart = previewStarts[index];
        const previewHeight = previewHeights[index];

        if (
          sectionStart === undefined ||
          editorHeight === undefined ||
          previewStart === undefined ||
          previewHeight === undefined
        ) {
          continue;
        }

        const sectionEnd = sectionStart + editorHeight;

        if (editorScrollTop < sectionEnd || index === sectionKeys.length - 1) {
          const sectionProgress =
            editorHeight > 0 ? (editorScrollTop - sectionStart) / editorHeight : 0;
          targetTop = previewStart + sectionProgress * previewHeight;
          break;
        }
      }

      scrollContainerTo(preview, Math.min(Math.max(targetTop, 0), previewMaxScroll), 'auto');
    };

    const handleScroll = () => {
      if (pendingFrame === null) {
        pendingFrame = globalThis.requestAnimationFrame(() => {
          pendingFrame = null;
          syncScroll();
        });
      }
    };

    editorEl.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      editorEl.removeEventListener('scroll', handleScroll);
      if (pendingFrame !== null) {
        globalThis.cancelAnimationFrame(pendingFrame);
        pendingFrame = null;
      }
    };
  }, [activeSections]);

  useEffect(
    () => () => {
      if (focusFrameRef.current !== null) {
        globalThis.cancelAnimationFrame(focusFrameRef.current);
        focusFrameRef.current = null;
      }
    },
    [],
  );

  const registerPreviewRef = useCallback(
    (sectionKey: string, itemKey: string, node: HTMLElement | null) => {
      const key = `${sectionKey}:${itemKey}`;
      if (node) {
        previewRefs.current.set(key, node);
      } else {
        previewRefs.current.delete(key);
      }
    },
    [],
  );

  const registerEditorSectionRef = useCallback((sectionKey: string, node: HTMLElement | null) => {
    if (node) {
      editorSectionRefs.current.set(sectionKey, node);
    } else {
      editorSectionRefs.current.delete(sectionKey);
    }
  }, []);

  const handleFieldFocus = useCallback((sectionKey: string, itemKey: string) => {
    if (!isBrowser) return;
    const keysToTry = [];
    if (itemKey) {
      keysToTry.push(`${sectionKey}:${itemKey}`);
    }
    keysToTry.push(`${sectionKey}:__section__`);
    const targetNode = keysToTry.map((key) => previewRefs.current.get(key)).find(Boolean);
    if (!targetNode) return;

    if (focusFrameRef.current !== null) {
      globalThis.cancelAnimationFrame(focusFrameRef.current);
      focusFrameRef.current = null;
    }

    focusFrameRef.current = globalThis.requestAnimationFrame(() => {
      focusFrameRef.current = null;
      const previewContainer = previewScrollContainerRef.current;
      if (isContainerScrollable(previewContainer)) {
        const targetTop = getNodeRelativeTop(targetNode, previewContainer);
        const targetHeight = getNodeHeight(targetNode);
        const centeredTop =
          targetTop - Math.max((previewContainer.clientHeight - targetHeight) / 2, 0);
        const maxScroll = Math.max(
          previewContainer.scrollHeight - previewContainer.clientHeight,
          0,
        );
        scrollContainerTo(
          previewContainer,
          Math.min(Math.max(centeredTop, 0), maxScroll),
          'smooth',
        );
        return;
      }
      if (typeof targetNode.scrollIntoView === 'function') {
        targetNode.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
          inline: 'nearest',
        });
      }
    });
  }, []);

  return {
    editorScrollContainerRef,
    previewScrollContainerRef,
    registerPreviewRef,
    registerEditorSectionRef,
    handleFieldFocus,
  };
};
