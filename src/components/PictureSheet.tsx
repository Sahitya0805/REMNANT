import React, { useEffect, useState } from 'react';
import type { DishName } from '../stage/dishFor';
import { download } from '../utils/download';
import { drawPicture, type PictureWords } from '../utils/picture';

export interface PictureRequest extends PictureWords {
  dish: DishName;
  photo?: string;
  side?: string;
}

/** Shows the picture first, so nobody shares something they haven't seen. */
export const PictureSheet: React.FC<{ picture: PictureRequest; onClose: () => void }> = ({ picture, onClose }) => {
  const [made, setMade] = useState<{ file: File; url: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let url: string | undefined;
    let isCurrent = true;
    drawPicture(picture.dish, picture, picture)
      .then(blob => {
        if (!isCurrent) return;
        url = URL.createObjectURL(blob);
        setMade({ url, file: new File([blob], 'remnant.jpg', { type: 'image/jpeg' }) });
      })
      .catch(error => {
        console.error('Making a picture failed:', error);
        if (isCurrent) setProblem("The picture couldn't be made. Close this and try again.");
      });
    return () => {
      isCurrent = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [picture]);

  useEffect(() => {
    // Caught early, so Escape closes only this and not the memory under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setProblem("Sharing didn't work here. Save the picture instead.");
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Share a picture" className="cover">
      <div className="bar">
        <span className="font-semibold">Remnant</span>
        <span className="bar-end"><button onClick={onClose} autoFocus>Close</button></span>
      </div>
      <div className="page picture">
        {made ? <img src={made.url} alt={[picture.title, ...picture.lines].join('. ')} /> : <p role="status" className={problem ? '' : 'animate-pulse'}>{problem ? '' : 'Making your picture…'}</p>}
        <div className="picture-actions">
          {made && navigator.canShare?.({ files: [made.file] }) && <button onClick={() => void share(made.file)} className="line-action is-inline">Share it</button>}
          {made && <button onClick={() => download(made.file, 'remnant.jpg')} className="link">Save the picture</button>}
          {problem && <p role="alert" className="text-[var(--problem)]">{problem}</p>}
        </div>
      </div>
    </div>
  );
};
