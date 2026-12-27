import { useEffect, useRef } from 'react';

const MARK = 'remnant-open';

/**
 * Makes the phone's back button, or a back swipe, leave what is open instead of leaving the site.
 * While something is open there is one extra step in the browser's history for "back" to use up.
 */
export function useBackButton(isOpen: boolean, goBack: () => void) {
  const latest = useRef({ isOpen, goBack });
  const isTidying = useRef(false);
  useEffect(() => { latest.current = { isOpen, goBack }; });

  useEffect(() => {
    const onPop = () => {
      if (isTidying.current) {
        // The step was taken away because everything had closed, unless something opened in the meantime.
        isTidying.current = false;
        if (latest.current.isOpen) history.pushState(MARK, '');
        return;
      }
      if (!latest.current.isOpen || history.state === MARK) return;
      // Put the step back first, because closing one thing can leave another open under it.
      history.pushState(MARK, '');
      latest.current.goBack();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (isOpen && history.state !== MARK) history.pushState(MARK, '');
    else if (!isOpen && history.state === MARK) {
      isTidying.current = true;
      history.back();
    }
  }, [isOpen]);
}
