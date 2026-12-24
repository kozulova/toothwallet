import { useQuery } from '@tanstack/react-query';
import type { AttachmentDto } from '@toothwallet/shared';
import { type RefObject, useEffect, useState } from 'react';

import { api } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

const load = ({ id }: AttachmentDto, signal?: AbortSignal): Promise<Blob> =>
  api.download(`/attachments/${id}/content`, {}, signal);

const TAB_LOAD_TIME_MS = 60_000;

/** Opens a file in a new tab. Rejects if it could not be loaded. */
export async function openFile(file: AttachmentDto): Promise<void> {
  // Before loading, because browsers allow a new tab only directly after a click.
  const tab = window.open('', '_blank');
  if (!tab) {
    await downloadFile(file);
    return;
  }
  tab.opener = null;
  try {
    const url = URL.createObjectURL(await load(file));
    tab.location.replace(url);
    setTimeout(() => URL.revokeObjectURL(url), TAB_LOAD_TIME_MS);
  } catch (error) {
    tab.close();
    throw error;
  }
}

export async function downloadFile(file: AttachmentDto): Promise<void> {
  saveFile(await load(file), file.fileName);
}

/** The picture, loaded once `element` comes close to the visible part of the page. */
export function usePreview(
  file: AttachmentDto,
  element: RefObject<Element | null>,
): Blob | undefined {
  const isNear = useIsNear(element);
  const { data } = useQuery({
    queryKey: ['file-content', file.id],
    queryFn: ({ signal }) => load(file, signal),
    enabled: isNear,
    // Stored files never change.
    staleTime: 'static',
  });
  return data;
}

function useIsNear(element: RefObject<Element | null>): boolean {
  const [isNear, setIsNear] = useState(false);

  useEffect(() => {
    if (!element.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        setIsNear(true);
        observer.disconnect();
      },
      { rootMargin: '300px' },
    );
    observer.observe(element.current);
    return () => observer.disconnect();
  }, [element]);

  return isNear;
}
