"use client";

import { Toaster as SonnerToaster } from "sonner";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export function AppToaster() {
  return (
    <SonnerToaster
      position="top-center"
      closeButton
      visibleToasts={3}
      gap={8}
      offset={16}
      mobileOffset={{ top: 12, left: 12, right: 12 }}
      className="pointer-events-none"
      icons={{
        success: <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />,
        error: <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />,
        warning: <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />,
        info: <Info className="w-4 h-4 shrink-0" aria-hidden="true" />,
        close: <X className="w-3.5 h-3.5" aria-hidden="true" />,
      }}
      toastOptions={{
        closeButtonAriaLabel: "Dismiss notification",
        classNames: {
          toast: "poolnote-toast",
          title: "poolnote-toast-title",
          description: "poolnote-toast-description",
          icon: "poolnote-toast-icon",
          content: "poolnote-toast-content",
          actionButton: "poolnote-toast-action",
          cancelButton: "poolnote-toast-cancel",
          closeButton:
            "order-last ml-auto shrink-0 static transform-none w-6 h-6 rounded-md inline-flex items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        },
      }}
    />
  );
}
