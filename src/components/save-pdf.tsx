"use client";

import { useEffect, useRef, useState } from "react";
import { ActionIcon } from "./action-icon";
import { prepareForPrint } from "./markdown/enhance";

export function SavePdf({ containerId }: { containerId: string }) {
  const [preparing, setPreparing] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const label = preparing ? "Preparing PDF…" : "Save as PDF";
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-busy={preparing || undefined}
        aria-disabled={preparing || undefined}
        title={preparing ? label : "Save as PDF from the print window"}
        onClick={async () => {
          const container = document.getElementById(containerId);
          if (preparing || !container) return;
          setPreparing(true);
          try {
            await prepareForPrint(container);
          } finally {
            if (mounted.current) {
              setPreparing(false);
              window.print();
            }
          }
        }}
      >
        <ActionIcon name={preparing ? "loading" : "pdf"} />
      </button>
      <span className="sr-only" role="status">{preparing ? label : ""}</span>
    </>
  );
}
