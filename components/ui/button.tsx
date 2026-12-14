import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-field font-medium",
    "transition-[background-color,box-shadow,color,transform] duration-200 active:scale-[0.98]",
    "disabled:pointer-events-none disabled:opacity-50",
    // Cible tactile confortable même pour les boutons compacts.
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        primary: "bg-brand text-brand-fg shadow-xs hover:bg-brand-700 active:bg-brand-800",
        secondary:
          "border border-border bg-card text-fg shadow-xs hover:bg-muted hover:border-border-strong",
        ghost: "text-muted-fg hover:bg-muted hover:text-fg",
        soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
        danger: "bg-danger text-white shadow-xs hover:opacity-90",
        dangerGhost: "text-danger hover:bg-danger-soft",
      },
      size: {
        sm: "h-8 px-2.5 text-sm",
        md: "h-control px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "size-8 p-0",
        iconMd: "size-control p-0",
        block: "h-control w-full px-4 text-sm",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
