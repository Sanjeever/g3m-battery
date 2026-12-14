import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

export function TitleBar({
  children,
  onError,
}: {
  children: ReactNode;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const [maximized, setMaximized] = useState(false);
  const runtime = window.runtime;
  useEffect(() => {
    let frame = 0;
    let revision = 0;
    const sync = () => {
      const id = ++revision;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        runtime
          .WindowIsMaximised()
          .then((value) => {
            if (id === revision) setMaximized(value);
          })
          .catch((e) => {
            if (id === revision) onError(String(e));
          });
      });
    };
    sync();
    window.addEventListener('resize', sync);
    return () => {
      revision++;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', sync);
    };
  }, [runtime, onError]);
  const maximizeLabel = maximized ? t('restore') : t('maximize');
  return (
    <header
      onDoubleClick={(e) => {
        if (e.target instanceof Element && !e.target.closest('.nav,.tools,.window-controls'))
          runtime.WindowToggleMaximise();
      }}
    >
      {children}
      <div className="window-controls" role="group" aria-label={t('windowControls')}>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('minimize')}
          title={t('minimize')}
          onClick={() => runtime.WindowMinimise()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M1 6.5h10" />
          </svg>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={maximizeLabel}
          title={maximizeLabel}
          onClick={() => runtime.WindowToggleMaximise()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d={maximized ? 'M1.5 3.5h7v7h-7z M3.5 3.5v-2h7v7h-2' : 'M1.5 1.5h9v9h-9z'} />
          </svg>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="window-close"
          aria-label={t('closeWindow')}
          title={t('closeWindow')}
          onClick={() => runtime.Quit()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="m1.5 1.5 9 9m0-9-9 9" />
          </svg>
        </Button>
      </div>
    </header>
  );
}
