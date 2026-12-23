"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

export function PasswordInput({
  id,
  name,
  autoComplete,
  placeholder,
  className,
  toggleLabel = "password",
}: {
  id: string;
  name: string;
  autoComplete: string;
  placeholder?: string;
  className?: string;
  toggleLabel?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={cn(
          "w-full h-11 pl-md pr-11 bg-surface border border-input-border rounded-md font-body text-body-md text-on-surface placeholder:text-placeholder focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent",
          className
        )}
      />
      <button
        type="button"
        aria-label={visible ? `Hide ${toggleLabel}` : `Show ${toggleLabel}`}
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-0 top-0 w-11 h-11 flex items-center justify-center text-on-surface-muted hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
      >
        {visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      </button>
    </div>
  );
}
