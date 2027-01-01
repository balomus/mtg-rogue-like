// A panel over a phone's screen, and the ☰ button that opens one with what is not needed at a glance.
import { useState, type ReactNode } from "react";
import { askToReport } from "./Report";

export function Sheet({ label, onClose, children }: { label: string; onClose(): void; children: ReactNode }) {
  return (
    <div className="sheet-back" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-label={label}>
        {children}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

/** The report buttons in the corner would cover a phone's screen, so they are in here. */
export function PhoneMenu({ children }: { children(close: () => void): ReactNode }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="menu-button" aria-label="Menu" onClick={() => setOpen(true)}>
        ☰
      </button>
      {open && (
        <Sheet label="Menu" onClose={close}>
          {children(close)}
          <button type="button" onClick={() => (close(), askToReport("bug"))}>
            Report a bug
          </button>
          <button type="button" onClick={() => (close(), askToReport("feature"))}>
            Request a feature
          </button>
        </Sheet>
      )}
    </>
  );
}
