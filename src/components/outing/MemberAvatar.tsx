import { memberInitials, avatarStyleForIndex } from "@/lib/avatars";
import { cn } from "@/lib/utils";

export function MemberAvatar({
  name,
  index,
  size = "md",
  className,
}: {
  name: string;
  index: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const style = avatarStyleForIndex(index);
  const dims =
    size === "sm" ? "w-6 h-6 text-label-sm" : size === "lg" ? "w-7 h-7 text-label-md" : "w-6 h-6 text-label-md";
  return (
    <span
      className={cn(
        "rounded-full inline-flex items-center justify-center font-label font-semibold shrink-0",
        dims,
        style.bg,
        style.text,
        className
      )}
      aria-hidden="true"
    >
      {memberInitials(name)}
    </span>
  );
}
