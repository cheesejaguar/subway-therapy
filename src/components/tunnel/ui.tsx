import type { ButtonHTMLAttributes } from "react";

const base = "touch-target inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[15px] font-semibold transition-[background-color,opacity,transform] active:scale-[.97] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
const looks = { main: "bg-[#f4dc4c] text-[#17171a] hover:bg-[#fbe768]", quiet: "bg-black/65 text-white hover:bg-black/80" };

export function Button({ look = "quiet", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof looks }) {
  return <button type="button" className={`${base} ${looks[look]} ${className}`} {...rest} />;
}
